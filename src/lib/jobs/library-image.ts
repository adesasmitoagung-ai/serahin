import "server-only";
import type { Tx } from "@/lib/db/agent";
import { IMAGE_USD, getTask, imageModel, submitImage, usdToIdr, type Aspect } from "@/lib/media/gateway";
import { putObject, signedObjectUrl } from "@/lib/media/store";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { enqueue } from "./queue";

/**
 * Gambar dari referensi dan Model AI (Dimas): foto Perpustakaan aset tenant ini → generator gambar → kembali ke Perpustakaan aset.
 * Satu job berjalan dua tahap: kirim (payload.tasks kosong), lalu periksa hasil tiap 15 detik (maks ±10 menit).
 * Referensi dibaca ulang lewat RLS worker (tenant job), jadi foto tenant lain tidak pernah terkirim.
 */
type Job = { id: string; tenant_id: string; payload: Record<string, unknown> };
type Task = { id: string; done?: boolean };
const ASPECTS: Aspect[] = ["1:1", "4:5", "9:16", "16:9"];
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export async function libraryImage(tx: Tx, job: Job) {
  const p = job.payload;
  const tasks = (Array.isArray(p.tasks) ? p.tasks : []) as Task[];
  if (!tasks.length) return submit(tx, job);
  return poll(tx, job, tasks);
}

async function submit(tx: Tx, job: Job) {
  const p = job.payload;
  const ids = (Array.isArray(p.refs) ? p.refs : []).map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 4);
  const rows = ids.length ? await tx`select id, storage_path from public.media_library where id = any(${ids}::uuid[])` : [];
  const paths = ids.map((id) => rows.find((r) => r.id === id)?.storage_path as string | undefined)
    .filter((x): x is string => !!x && x.startsWith(`${job.tenant_id}/library/`));
  // Model AI boleh tanpa acuan (wajah baru dari teks); Gambar dari referensi wajib punya acuan.
  const model = p.kind === "model";
  if (!paths.length && (!model || ids.length)) throw new Error("Foto referensi tidak ditemukan di Perpustakaan aset (mungkin sudah dihapus).");
  const refs = await Promise.all(paths.map((x) => signedObjectUrl(job.tenant_id, x, 3600)));
  const aspect = ASPECTS.includes(p.aspect as Aspect) ? (p.aspect as Aspect) : "4:5";
  const prompt = [
    String(p.prompt ?? "").slice(0, 1000),
    model
      ? [
          "Foto potret realistis seorang model buatan AI (bukan orang nyata atau tokoh terkenal) untuk konten media sosial Indonesia:",
          "kulit natural dengan pori dan tekstur asli, cahaya alami, latar rumah atau tempat sehari-hari, ekspresi ramah, tangan dan jari normal.",
          refs.length ? "Pertahankan wajah, rambut, dan identitas orang di gambar acuan persis sama; ubah hanya pose, sudut, atau aktivitas sesuai arahan." : "",
          "Tanpa tulisan, logo, atau watermark.",
        ].filter(Boolean).join(" ")
      : "Gunakan gambar referensi sebagai acuan utama produk, wajah, warna, dan gaya. Jangan menambah tulisan, logo lain, atau watermark.",
  ].join("\n");
  const count = Math.min(4, Math.max(1, Number(p.count ?? 1)));
  const out: Task[] = [];
  for (let i = 0; i < count; i++) out.push({ id: await submitImage(prompt, aspect, refs) });
  await enqueue(tx, "library_image", { ...p, tasks: out, n: 0 }, 20);
  return { submitted: out.length, refs: refs.length };
}

async function poll(tx: Tx, job: Job, tasks: Task[]) {
  const p = job.payload;
  const n = Number(p.n ?? 0);
  let saved = 0, failed = 0, pending = 0;
  const next: Task[] = [];
  for (const [i, t] of tasks.entries()) {
    if (t.done) { next.push(t); continue; }
    const r = await getTask(t.id);
    if (r.status === "pending") { pending++; next.push(t); continue; }
    next.push({ ...t, done: true });
    if (r.status === "failed" || !r.urls[0]) { failed++; continue; }
    const res = await fetch(r.urls[0], { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) { failed++; continue; }
    const type = (res.headers.get("content-type") ?? "image/png").split(";")[0];
    const ext = EXT[type] ?? "png";
    const buf = Buffer.from(await res.arrayBuffer());
    const path = await putObject(job.tenant_id, `library/ai-${job.id.slice(0, 8)}-${i}.${ext}`, buf, EXT[type] ? type : "image/png");
    const label = p.kind === "model" ? "Model AI" : "AI";
    const title = `${label}: ${String(p.prompt ?? "gambar").replace(/\s+/g, " ").slice(0, 80)}${tasks.length > 1 ? ` ${i + 1}` : ""}`;
    await tx`insert into public.media_library (tenant_id, kind, title, storage_path, mime, bytes, source, meta, created_by)
             values (app.current_tenant(), ${String(p.kind ?? "foto")}, ${title}, ${path}, ${EXT[type] ? type : "image/png"},
                     ${buf.length}, 'ai', ${tx.json({ prompt: p.prompt, refs: p.refs, aspect: p.aspect, job: job.id, character_id: p.character_id ?? null })},
                     ${typeof p.created_by === "string" ? p.created_by : null})`;
    const usd = r.costUsd ?? IMAGE_USD;
    await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
             values (app.current_tenant(), ${job.id}, 'image_render', ${employeeIdForRun("image_render")}, ${"apimart:" + imageModel()}, 0, 0, ${usd}, ${usdToIdr(usd)}, 0, true, null)`;
    saved++;
  }
  if (pending && n < 40) await enqueue(tx, "library_image", { ...p, tasks: next, n: n + 1 }, 15);
  else if (pending) failed += pending;
  return { saved, failed, pending: pending && n < 40 ? pending : 0 };
}
