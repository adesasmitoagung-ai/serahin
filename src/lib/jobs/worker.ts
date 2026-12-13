import "server-only";
import { agentSql, withTenant } from "@/lib/db/agent";
import { handlers } from "./handlers";
import { assertJobAllowed, CostCapError, NotHiredError } from "@/lib/workforce/hires";
import { loadPlatformConfig } from "@/lib/secrets";

type Claimed = { id: string; tenant_id: string; kind: string; payload: Record<string, unknown>; attempts: number };

/**
 * Claim due jobs (any tenant) and run each one inside a transaction scoped to
 * that job's tenant. Failures retry with backoff up to max_attempts.
 */
export async function runWorker(limit = 4, maxMs = 50_000) {
  const started = Date.now();
  const results: { id: string; kind: string; ok: boolean; error?: string }[] = [];
  while (Date.now() - started < maxMs) {
    await loadPlatformConfig(); // keys and model defaults from Pusat Kendali, cached for a minute
    const jobs = (await agentSql()`select * from app.claim_jobs(${limit})`) as unknown as Claimed[];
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
        const final = e instanceof NotHiredError || e instanceof CostCapError;
        await withTenant(job.tenant_id, (tx) => tx`
          update public.jobs set
            status = case when ${final} or attempts >= max_attempts then 'failed' else 'queued' end,
            run_after = now() + make_interval(secs => 60 * attempts * attempts),
            last_error = ${msg}
          where id = ${job.id}`);
        results.push({ id: job.id, kind: job.kind, ok: false, error: msg });
      }
    }));
  }
  return results;
}
