import "server-only";
import { QwenQuotaError } from "@/lib/media/tts-qwen";
import { agentSql, withTenant } from "@/lib/db/agent";
import { handlers } from "./handlers";
import { assertJobAllowed, CostCapError, NotHiredError } from "@/lib/workforce/hires";
import { loadPlatformConfig } from "@/lib/secrets";

type Claimed = { id: string; tenant_id: string; kind: string; payload: Record<string, unknown>; attempts: number };

/**
 * Claim due jobs (any tenant) and run each one inside a transaction scoped to
 * that job's tenant. Failures retry with backoff up to max_attempts.
 */
/** Job yang butuh binary ffmpeg: hanya diambil fungsi worker (/api/worker), bukan after() di server action. */
export const HEAVY_JOBS = ["compose_video", "ig_publish"];

async function claim(limit: number, heavy: boolean): Promise<Claimed[]> {
  const skip = heavy ? [] : HEAVY_JOBS;
  try {
    return (await agentSql()`select * from app.claim_jobs(${limit}, ${skip}::text[])`) as unknown as Claimed[];
  } catch {
    // Migrasi 000024 belum diterapkan: pakai versi lama (compose akan menunggu di fungsi worker).
    return (await agentSql()`select * from app.claim_jobs(${limit})`) as unknown as Claimed[];
  }
}

export async function runWorker(limit = 4, maxMs = 50_000, opts: { heavy?: boolean } = {}) {
  const started = Date.now();
  const results: { id: string; kind: string; ok: boolean; error?: string }[] = [];
  while (Date.now() - started < maxMs) {
    await loadPlatformConfig(); // keys and model defaults from Pusat Kendali, cached for a minute
    const jobs = await claim(limit, !!opts.heavy);
    if (!jobs.length) break;
    await Promise.all(jobs.map(async (job) => {
      const handler = handlers[job.kind];
      try {
        if (!handler) throw new Error(`unknown job kind ${job.kind}`);
        const result = await withTenant(job.tenant_id, async (tx) => {
          await assertJobAllowed(tx, job.kind);
          const r = await handler(tx, job);
          await tx`update public.jobs set status='done', result=${tx.json((r ?? {}) as never)}, last_error=null where id=${job.id}`;
          return r;
        });
        void result;
        results.push({ id: job.id, kind: job.kind, ok: true });
      } catch (e) {
        const msg = (e as Error).message.slice(0, 1000);
        // Not hired or over the monthly cost cap is a business state, not a glitch: fail now instead of retrying.
        // Kuota gratis Qwen habis juga keadaan akun, bukan gangguan sesaat: jangan dicoba ulang.
        const final = e instanceof NotHiredError || e instanceof CostCapError || e instanceof QwenQuotaError;
        await withTenant(job.tenant_id, (tx) => tx`
          update public.jobs set
            status = case when ${final} or attempts >= max_attempts then 'failed' else 'queued' end,
            run_after = now() + make_interval(secs => 60 * attempts * attempts),
            last_error = ${msg}
          where id = ${job.id}`);
        // Paket konten: tampilkan penyebabnya di layar, dan tandai gagal bila job tidak akan dicoba lagi.
        if (typeof job.payload?.package_id === "string") {
          await withTenant(job.tenant_id, (tx) => tx`
            update public.content_packages set error = ${msg},
              status = case when (select j.status from public.jobs j where j.id = ${job.id}) = 'failed' then 'gagal' else status end
            where id = ${job.payload.package_id as string} and status = 'antri'`).catch(() => undefined);
        }
        results.push({ id: job.id, kind: job.kind, ok: false, error: msg });
      }
    }));
  }
  return results;
}
