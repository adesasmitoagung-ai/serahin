import "server-only";
import type { Tx } from "@/lib/db/agent";
import { embed } from "@/lib/ai/providers";
import { runAgent, loadTenantContext } from "@/lib/agents/run";
import { dailySlots } from "@/lib/agents/slots";
import { chunkText, normalizeForQuote } from "@/lib/kb/chunk";
import { createAvatarVideo, getVideo } from "@/lib/video/heygen";
import { IMAGE_USD, getTask, imageModel, submitImage, usdToIdr } from "@/lib/media/gateway";
import { persistFromUrl, putObject } from "@/lib/media/store";
import { defaultVoice, voiceNote } from "@/lib/media/tts";
import { loadPlatformConfig } from "@/lib/secrets";
import { VISUAL_FORMATS, aspectFor, videoAspect, visualPrompts, type VideoAspect } from "@/lib/media/prompts";
import { submitTextVideo, videoModel, VIDEO_USD } from "@/lib/video/apimart";
import { createTextVideo, getTextVideo, grokSeconds, isSnapgenModel, SNAPGEN_DEFAULT_MODEL, SNAPGEN_GROK_LITE, SNAPGEN_USD_PER_CREDIT, textVideoContentRequest } from "@/lib/video/snapgen";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { attributionCode, utmUrl, waLink, zonedToUtc } from "@/lib/publish/attribution";
import { enqueue } from "./queue";
import { composeStudioVideo, renderScenes } from "./studio-render";
import { libraryImage } from "./library-image";
import { igPublish, igTokenRefresh } from "./instagram";
import { contentDiscover, contentPackage } from "./content";
import { creditEstimate, loadRules, qcScore, ruleIssues, rulesText, sceneIssues, studioAngles, writeScenes } from "./studio";
import { harvestComments, harvestVideos } from "@/lib/research/harvest";
import { rankOutliers } from "@/lib/research/score";
import type { ResearchConfig } from "@/lib/research/types";

type Job = { id: string; tenant_id: string; kind: string; payload: Record<string, unknown>; attempts: number };
type Handler = (tx: Tx, job: Job) => Promise<unknown>;

const anonymize = (s: string) =>
  s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/(\+?\d[\d\s-]{7,}\d)/g, "[nomor]");

// ------------------------------------------------------------------ knowledge base
const kb_embed: Handler = async (tx, job) => {
  const docId = String(job.payload.document_id);
  const [doc] = await tx`select id, content_text from public.kb_documents where id = ${docId}`;
  if (!doc) throw new Error("document not found in tenant");
  await tx`update public.kb_documents set status = 'embedding' where id = ${docId}`;
  const chunks = chunkText(doc.content_text);
  for (let i = 0; i < chunks.length; i += 64) {
    const batch = chunks.slice(i, i + 64);
    const vectors = await embed(batch.map((c) => c.content));
    for (let j = 0; j < batch.length; j++) {
      await tx`
        insert into public.kb_chunks (tenant_id, document_id, idx, content, source_ref, embedding)
        values (app.current_tenant(), ${docId}, ${i + j}, ${batch[j].content}, ${batch[j].source_ref},
                ${JSON.stringify(vectors[j])}::extensions.vector)
        on conflict (document_id, idx) do update set content = excluded.content, embedding = excluded.embedding`;
    }
  }
  await tx`update public.kb_documents set status = 'ready', chunk_count = ${chunks.length} where id = ${docId}`;
  return { chunks: chunks.length };
};

// ------------------------------------------------------------------ research (3 sources)
const MIN_KB_CHARS = 2000;

const book_research: Handler = async (tx, job) => {
  const v = (await loadTenantContext(tx)).vocab;
  const chunks = await tx`
    select id, content, source_ref from public.kb_chunks
    order by used_count, random() limit ${Number(job.payload.chunks ?? 6)}`;
  if (!chunks.length) throw new Error(`Knowledge base kosong. Upload ${v.naskah} dulu.`);
  // Never invent topics from a stub: a tiny document (e.g. an upload test) yields hallucinated "book" topics.
  const [{ total }] = await tx`select coalesce(sum(length(content)), 0)::int as total from public.kb_chunks`;
  if (total < MIN_KB_CHARS) {
    throw new Error(`Isi pengetahuan baru ${total} karakter. Laras menunggu dokumen asli (minimal ${MIN_KB_CHARS} karakter) agar topik tidak dikarang.`);
  }
  const sample = chunks.reduce((n, c) => n + String(c.content).length, 0);
  const topics = Math.max(2, Math.min(10, Math.floor(sample / 700)));
  const prompt = chunks.map((c, i) => `[${i}] (${c.source_ref ?? "naskah"})\n${c.content}`).join("\n\n---\n\n");
  const out = await runAgent(tx, "book_researcher", `Potongan ${v.naskah}:\n\n${prompt}\n\nBuat paling banyak ${topics} topik, hanya yang benar-benar didukung isi potongan di atas.`, job.id);
  let saved = 0;
  for (const t of out.topics) {
    const chunk = chunks[t.chunk_ref];
    // Quotes must be verbatim: drop any quote not found in its source chunk.
    const quoteOk = !!t.quote && !!chunk && normalizeForQuote(chunk.content).includes(normalizeForQuote(t.quote));
    await tx`
      insert into public.signals (tenant_id, source_type, title, payload, score)
      values (app.current_tenant(), 'book', ${t.title},
        ${tx.json({ ...t, quote: quoteOk ? t.quote : "", chunk_id: chunk?.id ?? null, source_ref: chunk?.source_ref ?? null })}, 1)`;
    saved++;
  }
  await tx`update public.kb_chunks set used_count = used_count + 1 where id = any(${chunks.map((c) => c.id)}::uuid[])`;
  return { signals: saved };
};

const viral_scout: Handler = async (tx, job) => {
  const notes = String(job.payload.notes ?? "");
  const out = await runAgent(tx, "viral_scout", `Referensi video viral (catatan operator: link, hook, transkrip, angka views vs rata-rata akun):\n\n${notes}`, job.id);
  for (const p of out.patterns) {
    await tx`insert into public.signals (tenant_id, source_type, title, payload, score)
             values (app.current_tenant(), 'viral', ${p.title}, ${tx.json(p)}, 1)`;
  }
  return { signals: out.patterns.length };
};

const conversation_miner: Handler = async (tx, job) => {
  const transcript = anonymize(String(job.payload.transcript ?? ""));
  const out = await runAgent(tx, "conversation_miner", `Transkrip DM/WA (sudah dianonimkan sebagian):\n\n${transcript}`, job.id);
  for (const ins of out.insights) {
    await tx`insert into public.signals (tenant_id, source_type, title, payload, score)
             values (app.current_tenant(), 'conversation', ${ins.title},
                     ${tx.json({ ...ins, verbatim_example: anonymize(ins.verbatim_example) })}, ${ins.frequency_hint})`;
  }
  return { signals: out.insights.length };
};

// ------------------------------------------------------------------ planning & writing
const plan_day: Handler = async (tx, job) => {
  const date = String(job.payload.date);
  const ctx = await loadTenantContext(tx);
  const cfg = ctx.raw as { quotas: Record<string, unknown>; approval_policy: { max_pending?: number } };
  const [{ pending }] = await tx`select count(*)::int as pending from public.content_items where status = 'pending_approval'`;
  const max = cfg.approval_policy?.max_pending ?? 30;
  if (pending > max) throw new Error(`Produksi dijeda: ${pending} item menunggu approval (batas ${max}).`);
  const [{ existing }] = await tx`select count(*)::int as existing from public.content_items where plan_date = ${date}`;
  if (existing > 0) return { skipped: `rencana ${date} sudah ada (${existing} item)` };

  const slots = dailySlots(cfg.quotas);
  const signals = await tx`
    (select id, source_type, title, payload from public.signals where source_type='book' order by used_count, score desc, created_at desc limit 20)
    union all
    (select id, source_type, title, payload from public.signals where source_type='viral' order by used_count, created_at desc limit 10)
    union all
    (select id, source_type, title, payload from public.signals where source_type='conversation' order by used_count, score desc limit 10)`;
  if (!signals.length) throw new Error(`Belum ada sinyal. Jalankan riset ${(await loadTenantContext(tx)).vocab.sumber}/viral/percakapan dulu.`);
  const recent = await tx`select hook from public.content_items where hook is not null order by created_at desc limit 60`;

  const prompt = [
    `Tanggal: ${date}`,
    `SLOT (isi semuanya):\n${slots.map((s, i) => `[${i}] ${s.format} → ${s.platforms.join(", ")}`).join("\n")}`,
    `SINYAL:\n${signals.map((s, i) => `[${i}] (${s.source_type}) ${s.title} :: ${JSON.stringify(s.payload).slice(0, 300)}`).join("\n")}`,
    `HOOK YANG SUDAH DIPAKAI (jangan diulang):\n${recent.map((r) => `- ${r.hook}`).join("\n") || "-"}`,
    `Porsi sumber kira-kira: 40% ${(await loadTenantContext(tx)).vocab.sumber}, 30% viral, 30% percakapan (sesuaikan bila sinyal kurang).`,
  ].join("\n\n");
  const plan = await runAgent(tx, "strategist", prompt, job.id);

  const used = new Set<number>();
  let created = 0;
  for (const it of plan.items) {
    const slot = slots[it.slot_index];
    const sig = signals[it.signal_index];
    if (!slot || used.has(it.slot_index)) continue;
    used.add(it.slot_index);
    const [row] = await tx`
      insert into public.content_items (tenant_id, signal_id, plan_date, format, platforms, pillar, hook, angle, status)
      values (app.current_tenant(), ${sig?.id ?? null}, ${date}, ${slot.format}, ${slot.platforms}, ${it.pillar}, ${it.hook}, ${it.angle}, 'scripting')
      returning id`;
    if (sig) await tx`update public.signals set used_count = used_count + 1 where id = ${sig.id}`;
    await enqueue(tx, "write_script", { item_id: row.id });
    created++;
  }
  return { slots: slots.length, created };
};

async function contextChunks(tx: Tx, item: { hook: string; angle: string }, signal: { source_type: string; payload: Record<string, unknown> } | undefined) {
  if (signal?.source_type === "book" && signal.payload.chunk_id) {
    return tx`select content, source_ref from public.kb_chunks where id = ${String(signal.payload.chunk_id)}`;
  }
  try {
    const [v] = await embed([`${item.hook}\n${item.angle}`]);
    return tx`select content, source_ref from app.match_kb_chunks(${JSON.stringify(v)}::extensions.vector, 3)`;
  } catch {
    return [];
  }
}

const write_script: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const [item] = await tx`select * from public.content_items where id = ${id}`;
  if (!item) throw new Error("item not found in tenant");
  // Revisi video Studio (dari Persetujuan) ditulis ulang per scene oleh Sekar.
  if (item.format === "video_scenes") return writeScenes(tx, job);
  const [signal] = item.signal_id
    ? await tx`select source_type, title, payload from public.signals where id = ${item.signal_id}` : [];
  const kb = await contextChunks(tx, item as unknown as { hook: string; angle: string }, signal as never);
  const prompt = [
    `Format: ${item.format}. Platform: ${item.platforms.join(", ")}. Pilar: ${item.pillar}.`,
    `Hook awal: ${item.hook}\nSudut: ${item.angle}`,
    signal ? `Sinyal sumber (${signal.source_type}): ${signal.title}\n${JSON.stringify(signal.payload).slice(0, 1200)}` : "",
    kb.length ? `Potongan ${(await loadTenantContext(tx)).vocab.potongan} (satu-satunya sumber kutipan yang sah):\n${kb.map((c) => c.content).join("\n---\n")}` : "",
    item.reject_note ? `REVISI. Catatan dari reviewer/QC yang WAJIB diperbaiki:\n${item.reject_note}` : "",
  ].filter(Boolean).join("\n\n");
  const script = await runAgent(tx, "scriptwriter", prompt, job.id);
  await tx`update public.content_items set script = ${tx.json(script as never)}, hook = ${script.hook}, status = 'qc' where id = ${id}`;
  await enqueue(tx, "qc", { item_id: id });
  return { ok: true };
};

const qc: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const [item] = await tx`select * from public.content_items where id = ${id}`;
  if (!item) throw new Error("item not found in tenant");
  const ctx = await loadTenantContext(tx);
  const s = item.script as { spoken_script: string; quotes_used: string[]; captions: Record<string, string>; on_screen_text?: string[] } & Record<string, unknown>;
  const studio = item.format === "video_scenes";
  const issues: { severity: "block" | "warn"; rule: string; detail: string }[] = [];
  const { rules, whitelist, cap } = await loadRules(tx);

  // Deterministic checks first (cheap, cannot hallucinate). Semua aturan berasal dari pengaturan tenant.
  const all = normalizeForQuote(JSON.stringify(s));
  for (const f of ctx.voice.forbidden ?? []) {
    if (f && all.includes(normalizeForQuote(f))) issues.push({ severity: "block", rule: "forbidden", detail: `Mengandung "${f}"` });
  }
  const screen = item.format.startsWith("video") ? (s.on_screen_text ?? []).join("\n") : null;
  issues.push(...ruleIssues(rules, JSON.stringify(s), screen));
  for (const q of s.quotes_used ?? []) {
    const probe = normalizeForQuote(q).slice(0, 60).replace(/[\\%_]/g, (c) => `\\${c}`);
    const [hit] = await tx`select 1 from public.kb_chunks where lower(regexp_replace(content, '\\s+', ' ', 'g')) like ${"%" + probe + "%"} limit 1`;
    if (!hit) issues.push({ severity: "block", rule: "quote_not_in_book", detail: `Kutipan tidak ditemukan di knowledge base: "${q.slice(0, 80)}"` });
  }
  if (item.format === "video_avatar") {
    const words = s.spoken_script.split(/\s+/).length;
    if (words < 60 || words > 170) issues.push({ severity: "warn", rule: "length", detail: `${words} kata (target 90–130)` });
  }
  if (studio) {
    issues.push(...sceneIssues(s as never, Number(item.studio?.duration ?? 30)));
    try {
      const [dup] = await tx.savepoint((sp) => sp`select hook, score from app.similar_hook(${String(item.hook ?? s.hook ?? "")}, ${id})`);
      if (dup && Number(dup.score) >= 0.7) issues.push({ severity: "warn", rule: "duplicate", detail: `Hook mirip konten sebelumnya: "${String(dup.hook).slice(0, 80)}"` });
    } catch {
      // Fungsi kemiripan belum ada (migrasi belum diterapkan): lewati.
    }
  }
  const rulePrompt = rulesText(rules, whitelist);
  const llm = await runAgent(tx, "qc", [
    rulePrompt || "Tenant belum mengisi Aturan klaim: periksa data pribadi saja.",
    `Naskah untuk diperiksa:\n${JSON.stringify(s)}`,
  ].join("\n\n"), job.id);
  issues.push(...llm.issues);

  const blocked = issues.some((i) => i.severity === "block");
  const score = qcScore(issues);
  const verdict = { pass: !blocked, issues, suggested_fix: llm.suggested_fix ?? null, score };
  if (blocked && item.revision < 2) {
    await tx`update public.content_items set qc = ${tx.json(verdict as never)}, qc_score = ${score}, status = 'scripting', revision = revision + 1,
             reject_note = ${issues.filter((i) => i.severity === "block").map((i) => i.detail).join("\n")} where id = ${id}`;
    await enqueue(tx, studio ? "write_scenes" : "write_script", { item_id: id });
    return { revised: true };
  }
  if (studio) {
    // Estimasi kredit render; di atas batas per video menunggu izin owner/admin.
    const estimate = creditEstimate(item.source_mode, Number(item.studio?.duration ?? 30));
    const status = estimate > cap ? "butuh_izin" : "pending_approval";
    await tx`update public.content_items set qc = ${tx.json(verdict as never)}, qc_score = ${score}, credit_estimate = ${estimate}, status = ${status} where id = ${id}`;
    // Lolos otomatis: bila tenant menyalakan ambang skor dan video ini memenuhinya, langsung disetujui
    // (fungsi database mengecek ambang, status, dan tenant; worker tidak bisa menyetujui sendiri).
    let autoApproved = false;
    if (status === "pending_approval") {
      try {
        const [row] = await tx.savepoint((sp) => sp`select app.studio_auto_approve(${id}) as ok`);
        autoApproved = Boolean(row?.ok);
      } catch {
        // Migrasi lolos otomatis belum diterapkan: biarkan menunggu keputusan.
      }
    }
    return { ...verdict, estimate, status: autoApproved ? "approved" : status, auto_approved: autoApproved };
  }
  await tx`update public.content_items set qc = ${tx.json(verdict as never)}, qc_score = ${score}, status = 'pending_approval' where id = ${id}`;
  // Visual formats are rendered now, so the approver decides on the finished image, not only text.
  if (VISUAL_FORMATS.includes(item.format)) await enqueue(tx, "render_visuals", { item_id: id });
  return verdict;
};

// ------------------------------------------------------------------ production & publishing
const produce: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const [item] = await tx`select * from public.content_items where id = ${id} and status = 'approved'`;
  if (!item) return { skipped: "not approved" };
  const ctx = await loadTenantContext(tx);
  const avatar = (ctx.raw.avatar ?? {}) as { avatar_id?: string; voice_id?: string };
  const tenant = app_tenant(ctx);
  if (item.format === "video_avatar") {
    if (!avatar.avatar_id) throw new Error("Avatar HeyGen belum diisi di Pengaturan tenant.");
    const [asset] = await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, status)
                             values (app.current_tenant(), ${id}, 'video', 'heygen', 'rendering') returning id`;
    const { videoId } = await createAvatarVideo({
      avatarId: avatar.avatar_id, voiceId: avatar.voice_id, script: item.script.spoken_script,
      title: `${tenant} · ${item.hook}`, callbackId: `${job.tenant_id}:${asset.id}`,
    });
    await tx`update public.assets set provider_job_id = ${videoId} where id = ${asset.id}`;
    await tx`update public.content_items set status = 'producing' where id = ${id}`;
    await enqueue(tx, "video_poll", { asset_id: asset.id, n: 0 }, 300);
    return { videoId };
  }
  if (item.format === "video_scenes") {
    // Naskah Saja selesai saat disetujui; selain itu render hemat: gambar + suara per scene, lalu disusun.
    if (item.source_mode === "naskah") {
      await tx`update public.content_items set status = 'ready' where id = ${id}`;
      return { ready: "naskah" };
    }
    await tx`update public.content_items set status = 'producing' where id = ${id}`;
    await enqueue(tx, "render_scene", { item_id: id });
    return { render: "scenes" };
  }
  if (item.format === "video_ai") {
    const s = item.script as { visual_brief?: string; spoken_script?: string; hook?: string; aspect?: string };
    const aspect = videoAspect(s);
    const prompt = videoPrompt({ brief: s.visual_brief ?? item.angle ?? "", hook: s.hook ?? item.hook ?? "", voiceover: s.spoken_script ?? "", aspect });
    return startTextVideo(tx, ctx, id, prompt, aspect);
  }
  if (VISUAL_FORMATS.includes(item.format)) {
    await tx`update public.content_items set status = 'producing' where id = ${id}`;
    const [{ n }] = await tx`select count(*)::int as n from public.assets where content_item_id = ${id} and provider = 'apimart'
                             and status in ('rendering','ready') and coalesce((meta->>'revision')::int, 0) = ${item.revision}`;
    if (!n) {
      await enqueue(tx, "render_visuals", { item_id: id });
      return { render: true };
    }
    return finishVisuals(tx, id);
  }
  // Other non-avatar formats: operator produces from the brief (Canva/CapCut) and uploads.
  await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, status)
           values (app.current_tenant(), ${id}, ${item.format === "carousel" ? "carousel" : item.format === "image" || item.format === "story" ? "image" : "video"}, 'manual', 'queued')`;
  await tx`update public.content_items set status = 'producing' where id = ${id}`;
  return { manual: true };
};
const app_tenant = (ctx: { name: string }) => ctx.name;

type VideoCfg = { provider?: string; model?: string; resolution?: "480p" | "720p" | "1080p"; seconds?: number };

/**
 * Visual prompt for text-to-video: footage only, no fake on-screen text, Indonesian audio.
 * The hook is given as mood only: written as a quoted line, Grok burned it in as subtitles (19 Des).
 */
function videoPrompt(p: { brief: string; hook: string; voiceover: string; aspect?: VideoAspect }) {
  const frame = p.aspect === "16:9"
    ? "Horizontal 16:9 widescreen cinematic video for a large event screen, composed for landscape framing."
    : "Vertical 9:16 cinematic short video for Indonesian social media.";
  return [
    `${frame} ${p.brief}`.trim(),
    p.hook ? `Mood to convey through images only (never write it on screen): ${p.hook}` : "",
    p.voiceover ? `Optional calm Indonesian narration, max two short sentences: "${p.voiceover.slice(0, 220)}"` : "",
    "Natural light, shallow depth of field, smooth slow camera moves. No logos, no readable text, no subtitles or captions, no real person's face.",
  ].filter(Boolean).join("\n");
}

async function startTextVideo(tx: Tx, ctx: { raw: Record<string, unknown> }, itemId: string, prompt: string, aspect: VideoAspect = "9:16") {
  const v = (ctx.raw.video ?? {}) as VideoCfg;
  // SnapGen only when Pusat Kendali set this tenant's engine to it; APIMart is the default.
  if (v.provider === "snapgen") return startSnapgen(tx, v, itemId, prompt, aspect);
  const model = v.model || videoModel();
  const resolution = v.resolution === "1080p" ? "1080p" : "720p";
  const { taskId } = await submitTextVideo({ prompt, model, resolution, aspectRatio: aspect });
  const [asset] = await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, provider_job_id, status, meta)
                           values (app.current_tenant(), ${itemId}, 'video', 'apimart', ${taskId}, 'rendering', ${tx.json({ model, prompt, resolution, aspect })}) returning id`;
  await tx`update public.content_items set status = 'producing' where id = ${itemId}`;
  await enqueue(tx, "video_poll", { asset_id: asset.id, n: 0 }, 60);
  return { taskId, provider: "apimart", model };
}

async function startSnapgen(tx: Tx, v: VideoCfg, itemId: string, prompt: string, aspect: VideoAspect) {
  // Model dari mesin lain (mis. veo3.1-lite milik APIMart) tidak berlaku di SnapGen.
  const model = isSnapgenModel(v.model) ? v.model! : SNAPGEN_DEFAULT_MODEL;
  const seconds = model === SNAPGEN_GROK_LITE ? grokSeconds(v.seconds) : Math.max(4, Math.min(15, Math.round(v.seconds ?? 8)));
  const { videoId, estimatedCredit, resolution } = await createTextVideo({ prompt, model, seconds, resolution: v.resolution ?? "720p", aspectRatio: aspect });
  const [asset] = await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, provider_job_id, status, meta)
                           values (app.current_tenant(), ${itemId}, 'video', 'snapgen', ${videoId}, 'rendering',
                                   ${tx.json({ model, prompt, resolution, seconds, aspect, estimated_credit: estimatedCredit })}) returning id`;
  await tx`update public.content_items set status = 'producing' where id = ${itemId}`;
  await enqueue(tx, "video_poll", { asset_id: asset.id, n: 0 }, 60);
  return { videoId, provider: "snapgen", model };
}

// ------------------------------------------------------------------ visuals (feed image, carousel, Stories)
type Brand = { primary?: string; accent?: string; ground?: string };

const render_visuals: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const [item] = await tx`select id, format, script, revision, status from public.content_items where id = ${id}`;
  // "Buat ulang" untuk video Studio: render ulang semua scene.
  if (item?.format === "video_scenes") return renderScenes(tx, { ...job, payload: { item_id: id, force: true } });
  if (!item || !VISUAL_FORMATS.includes(item.format) || !item.script) return { skipped: "bukan format visual" };
  if (job.payload.force) {
    await tx`update public.assets set status = 'failed', meta = meta || ${tx.json({ superseded: true })}
             where content_item_id = ${id} and provider = 'apimart' and status <> 'rendering'`;
  }
  const [{ n }] = await tx`select count(*)::int as n from public.assets where content_item_id = ${id} and provider = 'apimart'
                           and status in ('rendering','ready') and coalesce((meta->>'revision')::int, 0) = ${item.revision}`;
  if (n) return { skipped: "visual revisi ini sudah ada" };
  // Visuals of an older revision are kept for history but no longer shown.
  await tx`update public.assets set status = 'failed', meta = meta || ${tx.json({ superseded: true })}
           where content_item_id = ${id} and provider = 'apimart' and coalesce((meta->>'revision')::int, 0) <> ${item.revision}`;
  const ctx = await loadTenantContext(tx);
  const brand = (ctx.raw.branding ?? {}) as Brand;
  const prompts = visualPrompts(item.format, item.script, { name: ctx.name, ...brand });
  const kind = item.format === "carousel" ? "carousel" : "image";
  for (let i = 0; i < prompts.length; i++) {
    const taskId = await submitImage(prompts[i], aspectFor(item.format));
    await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, provider_job_id, status, position, meta)
             values (app.current_tenant(), ${id}, ${kind}, 'apimart', ${taskId}, 'rendering', ${i},
                     ${tx.json({ prompt: prompts[i], model: imageModel(), revision: item.revision })})`;
  }
  await enqueue(tx, "media_poll", { item_id: id, n: 0 }, 20);
  return { images: prompts.length };
};

const media_poll: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const n = Number(job.payload.n ?? 0);
  const rows = await tx`select id, provider_job_id, position from public.assets
                        where content_item_id = ${id} and provider = 'apimart' and status = 'rendering' order by position`;
  let pending = 0, ready = 0, failed = 0;
  for (const a of rows) {
    const r = await getTask(a.provider_job_id);
    if (r.status === "pending") { pending++; continue; }
    if (r.status === "failed") {
      failed++;
      await tx`update public.assets set status = 'failed', meta = meta || ${tx.json({ error: r.error ?? "gagal" })} where id = ${a.id}`;
      continue;
    }
    let path: string | null = null, storeError: string | null = null;
    try {
      path = await persistFromUrl(job.tenant_id, `${id}-${a.position}-${String(a.id).slice(0, 8)}`, r.urls[0]);
    } catch (e) {
      storeError = (e as Error).message.slice(0, 200);
    }
    const expires = path ? null : new Date(r.expiresAt ? Date.parse(r.expiresAt) : Date.now() + 23 * 3600_000);
    await tx`update public.assets set status = 'ready', url = ${r.urls[0]}, storage_path = ${path}, expires_at = ${expires},
             meta = meta || ${tx.json(storeError ? { store_error: storeError } : {})} where id = ${a.id}`;
    const usd = r.costUsd ?? IMAGE_USD;
    await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
             values (app.current_tenant(), ${job.id}, 'image_render', ${employeeIdForRun("image_render")}, ${"apimart:" + imageModel()}, 0, 0, ${usd}, ${usdToIdr(usd)}, 0, true, null)`;
    ready++;
  }
  if (pending && n < 40) {
    await enqueue(tx, "media_poll", { item_id: id, n: n + 1 }, 15);
    return { pending, ready, failed };
  }
  if (pending) {
    await tx`update public.assets set status = 'failed', meta = meta || ${tx.json({ error: "render terlalu lama" })}
             where content_item_id = ${id} and provider = 'apimart' and status = 'rendering'`;
  }
  return { ready, failed, ...(await finishVisuals(tx, id)) };
};

/** Once every visual of an approved item is done, hand it to Nathan for scheduling. */
async function finishVisuals(tx: Tx, id: string) {
  const [item] = await tx`select status, format from public.content_items where id = ${id}`;
  const [c] = await tx`select count(*) filter (where status in ('queued','rendering'))::int as open,
                              count(*) filter (where status = 'ready')::int as ok,
                              count(*) filter (where status = 'failed')::int as bad
                       from public.assets where content_item_id = ${id} and provider = 'apimart'
                         and not coalesce((meta->>'superseded')::boolean, false)`;
  if (!item || c.open > 0 || !["approved", "producing"].includes(item.status)) return { waiting: true };
  // Video Studio: semua gambar scene wajib jadi sebelum disusun.
  if (item.format === "video_scenes") {
    if (c.bad || !c.ok) {
      await tx`update public.content_items set status = 'failed' where id = ${id}`;
      return { failed: true };
    }
    await enqueue(tx, "compose_video", { item_id: id });
    return { compose: true };
  }
  if (!c.ok) {
    await tx`update public.content_items set status = 'failed' where id = ${id}`;
    return { failed: true };
  }
  await tx`update public.content_items set status = 'ready' where id = ${id}`;
  await enqueue(tx, "build_publications", { item_id: id });
  return { handed_to_publisher: true };
}

const video_poll: Handler = async (tx, job) => {
  const assetId = String(job.payload.asset_id);
  const n = Number(job.payload.n ?? 0);
  const [asset] = await tx`select * from public.assets where id = ${assetId}`;
  if (!asset || asset.status === "ready") return { skipped: true };
  if (asset.provider === "snapgen") return snapgenPoll(tx, job, asset, n);
  const isText = asset.provider === "apimart";
  const st = isText
    ? await getTask(asset.provider_job_id).then((x) => ({ ...x, videoUrl: x.urls[0], subtitleUrl: undefined }))
    : await getVideo(asset.provider_job_id);
  if (st.status === "ready") {
    if (isText) {
      // APIMart links expire (~24 h): copy the file into tenant storage and log the render cost.
      if (!st.videoUrl) throw new Error("Video selesai tanpa URL.");
      const r = st as Awaited<ReturnType<typeof getTask>> & { videoUrl: string };
      let path: string | null = null, storeError: string | null = null;
      try {
        path = await persistFromUrl(job.tenant_id, `video-${assetId}`, r.videoUrl);
      } catch (e) {
        storeError = (e as Error).message.slice(0, 200);
      }
      const expires = path ? null : new Date(r.expiresAt ? Date.parse(r.expiresAt) : Date.now() + 23 * 3600_000);
      await tx`update public.assets set status = 'ready', url = ${r.videoUrl}, storage_path = ${path}, expires_at = ${expires},
               meta = meta || ${tx.json(storeError ? { store_error: storeError } : {})} where id = ${assetId}`;
      const usd = r.costUsd ?? VIDEO_USD;
      await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
               values (app.current_tenant(), ${job.id}, 'video_render', ${employeeIdForRun("video_render")}, ${"apimart:" + String(asset.meta?.model ?? videoModel())}, 0, 0, ${usd}, ${usdToIdr(usd)}, 0, true, null)`;
    } else {
      await tx`update public.assets set status='ready', url=${st.videoUrl ?? null}, subtitle_url=${st.subtitleUrl ?? null} where id=${assetId}`;
    }
    await tx`update public.content_items set status='ready' where id=${asset.content_item_id}`;
    const [ci] = await tx`select script from public.content_items where id=${asset.content_item_id}`;
    if (ci?.script?.sample) return { ready: true, sample: true };
    await enqueue(tx, "build_publications", { item_id: asset.content_item_id });
    return { ready: true };
  }
  if (st.status === "failed") {
    await tx`update public.assets set status='failed', meta = meta || ${tx.json({ error: st.error ?? "" })} where id=${assetId}`;
    await tx`update public.content_items set status='failed' where id=${asset.content_item_id}`;
    return { failed: st.error };
  }
  if (n < 36) await enqueue(tx, "video_poll", { asset_id: assetId, n: n + 1 }, isText ? 60 : 300);
  return { pending: true, n };
};

/** SnapGen: salin file jadi ke storage tenant (link CDN bisa kedaluwarsa), atau sajikan lewat /api/media. */
async function snapgenPoll(tx: Tx, job: Job, asset: Record<string, unknown> & { meta?: Record<string, unknown> }, n: number) {
  const assetId = String(asset.id);
  const model = String(asset.meta?.model ?? SNAPGEN_DEFAULT_MODEL);
  const st = await getTextVideo(String(asset.provider_job_id));
  if (st.status === "failed") {
    await tx`update public.assets set status='failed', meta = meta || ${tx.json({ error: st.error ?? "" })} where id=${assetId}`;
    await tx`update public.content_items set status='failed' where id=${String(asset.content_item_id)}`;
    return { failed: st.error };
  }
  if (st.status !== "ready") {
    if (n < 36) await enqueue(tx, "video_poll", { asset_id: assetId, n: n + 1 }, 60);
    return { pending: true, n };
  }
  let path: string | null = null, storeError: string | null = null;
  try {
    const req = await textVideoContentRequest(String(asset.provider_job_id));
    path = await persistFromUrl(job.tenant_id, `video-${assetId}`, req.url, req.headers);
  } catch (e) {
    storeError = (e as Error).message.slice(0, 200);
  }
  await tx`update public.assets set status = 'ready', url = ${`/api/media/${assetId}`}, storage_path = ${path},
           meta = meta || ${tx.json(storeError ? { store_error: storeError } : {})} where id = ${assetId}`;
  // Biaya = kredit yang benar-benar dipakai (atau perkiraan saat dibuat) × harga per kredit.
  const credits = st.usedCredit || Number(asset.meta?.estimated_credit ?? 0);
  const usd = credits * SNAPGEN_USD_PER_CREDIT;
  await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
           values (app.current_tenant(), ${job.id}, 'video_render', ${employeeIdForRun("video_render")}, ${"snapgen:" + model}, 0, 0, ${usd}, ${usdToIdr(usd)}, 0, true, null)`;
  await tx`update public.content_items set status='ready' where id=${String(asset.content_item_id)}`;
  const [ci] = await tx`select script from public.content_items where id=${String(asset.content_item_id)}`;
  if (ci?.script?.sample) return { ready: true, sample: true };
  await enqueue(tx, "build_publications", { item_id: asset.content_item_id });
  return { ready: true };
}

const build_publications: Handler = async (tx, job) => {
  const id = String(job.payload.item_id);
  const [item] = await tx`select * from public.content_items where id = ${id}`;
  const [tenant] = await tx`select slug, code_prefix from public.tenants where id = app.current_tenant()`;
  const ctx = await loadTenantContext(tx);
  const cfg = ctx.raw as { slots: Record<string, string[]>; timezone: string };
  const offer = ctx.offer as { buy_url?: string; wa_number?: string };
  const s = item.script as { captions: Record<string, string>; hashtags: string[]; cta: string };
  const made: string[] = [];
  for (const platform of item.platforms as string[]) {
    const [exists] = await tx`select 1 from public.publications where content_item_id=${id} and platform=${platform}`;
    if (exists) continue;
    const seq = (await tx`select app.next_counter(${"pub:" + platform}) as v`)[0].v as number;
    const code = attributionCode(tenant.code_prefix, platform, seq);
    const url = utmUrl(offer.buy_url, platform, tenant.slug, code);
    const wa = waLink(offer.wa_number, code);
    const base = platform === "youtube"
      ? `${s.captions.youtube_title}\n\n${s.captions.youtube_description}` : s.captions[platform] ?? s.captions.instagram;
    const caption = [base, url ? `Beli: ${url}` : "", wa ? `Tanya via WA: ${wa}` : "", (s.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
      .filter(Boolean).join("\n\n");
    // Next free slot for this platform on/after the plan date.
    const daySlots = cfg.slots?.[platform] ?? ["12:00"];
    const taken = await tx`select scheduled_at from public.publications where platform=${platform} and scheduled_at >= ${zonedToUtc(item.plan_date instanceof Date ? item.plan_date.toISOString().slice(0, 10) : String(item.plan_date), "00:00", cfg.timezone)}`;
    const takenSet = new Set(taken.map((t) => new Date(t.scheduled_at).getTime()));
    let when: Date | null = null;
    const startDate = item.plan_date instanceof Date ? item.plan_date.toISOString().slice(0, 10) : String(item.plan_date);
    for (let d = 0; d < 14 && !when; d++) {
      const day = new Date(Date.parse(startDate) + d * 86400000).toISOString().slice(0, 10);
      for (const hhmm of daySlots) {
        const t = zonedToUtc(day, hhmm, cfg.timezone);
        if (t.getTime() > Date.now() && !takenSet.has(t.getTime())) { when = t; break; }
      }
    }
    await tx`insert into public.publications (tenant_id, content_item_id, platform, scheduled_at, caption, attribution_code, utm_url)
             values (app.current_tenant(), ${id}, ${platform}, ${when}, ${caption}, ${code}, ${url})`;
    made.push(code);
  }
  return { publications: made };
};

// ------------------------------------------------------------------ automated research (Apify + YouTube API)
/**
 * Pull short videos for the tenant's hashtags/keywords, rank outliers (views vs own account),
 * let Viral Scout extract the FORMAT, then mine top posts' comments for audience language.
 * Only formats are reused; no reupload of anyone's video.
 */
const research_harvest: Handler = async (tx, job) => {
  const ctx = await loadTenantContext(tx);
  const cfg = ctx.raw.research as ResearchConfig;
  if (!cfg?.enabled) return { skipped: "riset otomatis belum diaktifkan di Pengaturan" };
  if (!cfg.hashtags.length && !cfg.keywords.length) throw new Error("Isi hashtags/keywords riset di Pengaturan.");
  const { items, skipped } = await harvestVideos(tx, job.id, cfg);
  const top = rankOutliers(items, 15);
  let viral = 0, conv = 0;
  if (top.length) {
    const notes = top.map((v, i) => `[${i}] ${v.platform} @${v.author} | ${v.views.toLocaleString("id-ID")} views (${v.vsMedian}x median, eng ${v.engagement}) | ${v.durationS ?? "?"} dtk | ${v.url}\n${v.caption.slice(0, 300)}`).join("\n\n");
    const out = await runAgent(tx, "viral_scout", `Video outlier hasil riset otomatis (data publik, hanya untuk referensi FORMAT):\n\n${notes}`, job.id);
    for (const p of out.patterns) {
      await tx`insert into public.signals (tenant_id, source_type, title, payload, score)
               values (app.current_tenant(), 'viral', ${p.title}, ${tx.json({ ...p, origin: "auto", refs: top.slice(0, 5).map((t) => t.url) })}, 2)`;
      viral++;
    }
    const comments = await harvestComments(tx, job.id, cfg, top);
    if (comments.length) {
      const text = anonymize(comments.sort((a, b) => b.likes - a.likes).slice(0, 300).map((c) => `- (${c.likes} like) ${c.text}`).join("\n"));
      const ins = await runAgent(tx, "conversation_miner", `Komentar publik di video viral niche ini (suara audiens, sudah dianonimkan):\n\n${text}`, job.id);
      for (const i of ins.insights) {
        await tx`insert into public.signals (tenant_id, source_type, title, payload, score)
                 values (app.current_tenant(), 'conversation', ${i.title},
                         ${tx.json({ ...i, verbatim_example: anonymize(i.verbatim_example), origin: "comments" })}, ${i.frequency_hint})`;
        conv++;
      }
    }
  }
  return { fetched: items.length, outliers: top.length, viral_signals: viral, conversation_signals: conv, skipped };
};

// ------------------------------------------------------------------ distribution kits (Hazna, Aiza, Citra, Wulan)
const KIT = {
  wa_kit: { agent: "closer", employee: "rani", title: "Kit balasan WhatsApp & DM" },
  follow_up_kit: { agent: "follow_up", employee: "fajar", title: "Urutan pesan follow-up" },
  outreach_kit: { agent: "outreach", employee: "citra", title: "Pitch media, podcast & creator" },
  community_kit: { agent: "community", employee: "wulan", title: "Program komunitas" },
} as const;

async function kitContext(tx: Tx, kind: keyof typeof KIT) {
  const answers = await tx`select question_key, answer from public.intake_answers where answer <> ''`;
  const a = Object.fromEntries(answers.map((r) => [r.question_key, r.answer]));
  const lines = [`Data dari tim klien (jawaban pertanyaan):\n${Object.entries(a).map(([k, v]) => `- ${k}: ${String(v).slice(0, 600)}`).join("\n") || "- (belum ada jawaban)"}`];
  if (kind === "wa_kit" || kind === "follow_up_kit") {
    const ins = await tx`select title, payload from public.signals where source_type = 'conversation' order by score desc, created_at desc limit 15`;
    if (ins.length) lines.push(`Pertanyaan & keberatan calon pembeli (dari riset percakapan):\n${ins.map((i) => `- ${i.title}: ${(i.payload as { verbatim_example?: string }).verbatim_example ?? ""}`).join("\n")}`);
  }
  if (kind === "outreach_kit") {
    const cs = await tx`select segment, name, note from public.contacts where segment in ('media','podcast','creator') and status in ('new','contacted') order by created_at limit 15`;
    lines.push(cs.length ? `Daftar kontak yang perlu di-pitch:\n${cs.map((c) => `- [${c.segment}] ${c.name}${c.note ? ` (${c.note})` : ""}`).join("\n")}` : "Belum ada daftar kontak: buat template per jenis (media, podcast, creator).");
  }
  if (kind === "community_kit" || kind === "outreach_kit") {
    const topics = await tx`select title, payload from public.signals where source_type = 'book' order by score desc, created_at desc limit 12`;
    if (topics.length) lines.push(`Tema dari ${(await loadTenantContext(tx)).vocab.isi}:\n${topics.map((t) => `- ${t.title}: ${(t.payload as { angle?: string }).angle ?? ""}`).join("\n")}`);
  }
  return lines.join("\n\n");
}

const kitHandler = (kind: keyof typeof KIT): Handler => async (tx, job) => {
  const k = KIT[kind];
  let ctx = await kitContext(tx, kind);
  const briefs = await tx`select body from public.briefs where agent = ${k.employee} and status = 'new' order by created_at desc limit 5`;
  if (briefs.length) ctx += `\n\nArahan langsung dari klien untuk kamu (WAJIB diikuti):\n${briefs.map((b) => `- ${b.body}`).join("\n")}`;
  const out = await runAgent(tx, k.agent, `${ctx}\n\nSusun ${k.title.toLowerCase()} untuk ${(await loadTenantContext(tx)).vocab.kind === "buku" ? "launch buku ini" : "bisnis ini"}.`, job.id);
  await tx`insert into public.agent_outputs (tenant_id, agent, kind, title, body, job_id)
           values (app.current_tenant(), ${k.employee}, ${kind}, ${k.title}, ${tx.json(out as never)}, ${job.id})`;
  return { sections: out.sections.length, needs: out.needs.length };
};

// ------------------------------------------------------------------ Leads & Closing (Hazna reads a chat, sets the stage)
const lead_classify: Handler = async (tx, job) => {
  const id = String((job.payload as { contact_id?: string }).contact_id ?? "");
  const [c] = await tx`select id, name, note, stage, stage_by from public.contacts where id = ${id} and segment = 'lead'`;
  if (!c) return { skipped: "lead tidak ditemukan" };
  const msgs = await tx`select direction, sender, body, sent_at from public.lead_messages where contact_id = ${id}
                        order by coalesce(sent_at, created_at) desc, created_at desc limit 60`;
  if (!msgs.length) return { skipped: "belum ada chat" };
  const transcript = msgs.reverse().map((m) => `${m.direction === "in" ? "CALON PEMBELI" : "TIM"}${m.sender ? ` (${m.sender})` : ""}: ${String(m.body).slice(0, 800)}`).join("\n");
  const answers = await tx`select question_key, answer from public.intake_answers
                           where answer <> '' and question_key in ('book_title','book_price','book_preorder_price','book_formats','sales_links','preorder_open','preorder_bonus','event_date','event_branch','wa_number')`;
  const facts = answers.map((r) => `- ${r.question_key}: ${String(r.answer).slice(0, 300)}`).join("\n") || "- (belum ada)";
  const out = await runAgent(tx, "lead_scorer",
    `Data produk dari tim klien:\n${facts}\n\nCalon pembeli: ${c.name}${c.note ? ` (${c.note})` : ""}. Tahap sebelumnya: ${c.stage ?? "belum ada"}.\n\nPercakapan (urut waktu):\n${transcript}`, job.id);
  // A stage the team set by hand ("customer") is never downgraded by the AI.
  const keep = c.stage_by === "team" && c.stage === "customer";
  await tx`update public.contacts set
             stage = ${keep ? c.stage : out.stage}, score = ${out.score}, stage_reason = ${out.reason.slice(0, 400)},
             next_action = ${out.next_action.slice(0, 300)}, reply_draft = ${out.reply.slice(0, 1500) || null},
             reply_audio_path = case when reply_draft is distinct from ${out.reply.slice(0, 1500) || null} then null else reply_audio_path end,
             stage_by = ${keep ? "team" : "ai"}, stage_at = now(),
             status = ${(keep ? c.stage : out.stage) === "customer" ? "deal" : "contacted"}
           where id = ${id}`;
  return { stage: out.stage, score: out.score };
};

/** Hazna: draf balasan → pesan suara (mp3 bila vendor mendukung). Token/karakter dicatat di agent_runs. */
const lead_voice: Handler = async (tx, job) => {
  const id = String((job.payload as { contact_id?: string }).contact_id ?? "");
  const [c] = await tx`select id, reply_draft from public.contacts where id = ${id} and segment = 'lead'`;
  if (!c) return { skipped: "lead tidak ditemukan" };
  const text = String(c.reply_draft ?? "").trim();
  if (!text) return { skipped: "belum ada draf balasan" };
  await loadPlatformConfig();
  const started = Date.now();
  const v = await voiceNote(text, defaultVoice());
  const path = await putObject(job.tenant_id, `leads/${id}-${Date.now()}.${v.ext}`, v.audio, v.mime);
  await tx`update public.contacts set reply_audio_path = ${path}, reply_audio_at = now() where id = ${id}`;
  await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
           values (app.current_tenant(), ${job.id}, 'lead_voice', ${employeeIdForRun("lead_voice")}, ${v.model},
                   ${v.inputTokens}, ${v.outputTokens}, ${v.usd}, ${usdToIdr(v.usd)}, ${Date.now() - started}, true, null)`;
  return { model: v.model, chars: v.chars, tokens: v.inputTokens + v.outputTokens };
};

export const handlers: Record<string, Handler> = {
  lead_classify, lead_voice,
  wa_kit: kitHandler("wa_kit"), follow_up_kit: kitHandler("follow_up_kit"),
  outreach_kit: kitHandler("outreach_kit"), community_kit: kitHandler("community_kit"),
  kb_embed, book_research, viral_scout, conversation_miner,
  plan_day, write_script, qc, produce,
  studio_angles: studioAngles, write_scenes: writeScenes, render_scene: renderScenes, compose_video: composeStudioVideo, library_image: libraryImage, video_poll, render_visuals, media_poll, build_publications, research_harvest,
  ig_publish: igPublish, ig_token_refresh: igTokenRefresh,
  content_package: contentPackage, content_discover: contentDiscover,
};
