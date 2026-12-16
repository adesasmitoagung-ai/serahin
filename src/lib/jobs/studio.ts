import "server-only";
import type { Tx } from "@/lib/db/agent";
import { embed } from "@/lib/ai/providers";
import { runAgent } from "@/lib/agents/run";
import { normalizeForQuote } from "@/lib/kb/chunk";
import { enqueue } from "./queue";

/**
 * Studio Video (PR 3a): angle (Arif) → naskah per scene (Sekar) → QC (Tari).
 * Semua bahan dibaca di dalam transaksi yang di-scope ke satu tenant (agent_runtime + RLS),
 * jadi potongan KB, Aturan klaim, dan karakter tenant lain tidak pernah terbaca.
 */
type Job = { id: string; payload: Record<string, unknown> };
export type Chunk = { id: string; content: string; source_ref: string | null };
export type Rule = { rule_type: "allowed" | "blocked" | "forbidden_mention" | "required_text" | "pronunciation"; value: string; detail: string | null };
export type Issue = { severity: "block" | "warn"; rule: string; detail: string };

const GOAL: Record<string, string> = {
  jualan: "mendorong pembelian (soft selling, CTA jelas)",
  awareness: "membuat orang kenal dan ingat produk",
  edukasi: "mengedukasi cara pakai, manfaat, atau mitos vs fakta",
  testimoni: "format cerita pengalaman pemakai (tanpa testimoni karangan: hanya dari sumber)",
};

/** Jumlah scene dikunci oleh durasi: 1 scene per 7,5 detik (15→2, 30→4, 45→6, 60→8). */
export const sceneCount = (seconds: number) => Math.max(2, Math.round(seconds / 7.5));
/** Kredit mode hemat per scene: 1 gambar (30) + suara narator (5); penyusunan tidak ditagih. 30 detik = 140. */
export const CREDITS_PER_SCENE = 35;
/** Mode foto: gambar dari Perpustakaan aset (gratis), hanya suara narator yang ditagih. 30 detik = 20. */
export const CREDITS_PER_PHOTO_SCENE = 5;
export const creditEstimate = (mode: string | null, seconds: number) =>
  mode === "naskah" ? 0 : sceneCount(seconds) * (mode === "foto" ? CREDITS_PER_PHOTO_SCENE : CREDITS_PER_SCENE);

type Photo = { id: string; title: string; kind: string };
/** Foto pilihan klien (mode foto): scene ke-i memakai foto ke-(i mod n). */
export const photosOf = (studio: Record<string, unknown>) => (Array.isArray(studio.photos) ? (studio.photos as Photo[]) : []);
function photoPlan(photos: Photo[], scenes: number) {
  if (!photos.length) return "";
  return [
    `Video ini disusun dari FOTO ASLI klien (bukan gambar AI). Scene ke-i memakai foto berikut, berurutan:`,
    ...Array.from({ length: scenes }, (_, i) => `- Scene ${i + 1}: "${photos[i % photos.length].title}" (${photos[i % photos.length].kind})`),
    `Tulis voiceover dan teks layar yang cocok dengan isi foto tiap scene. Kolom visual = keterangan foto itu; jangan meminta gambar lain.`,
  ].join("\n");
}

async function itemOf(tx: Tx, id: string) {
  const [item] = await tx`select * from public.content_items where id = ${id} and format = 'video_scenes'`;
  if (!item) throw new Error("video tidak ditemukan di workspace ini");
  return item as Record<string, unknown> & { id: string; kb_scope: string[]; studio: Record<string, unknown>; goal: string; source_mode: string; revision: number };
}

/** Pesan jelas untuk kegagalan penyedia AI (mis. saldo habis), supaya tidak tertutup "KB belum siap". */
export function providerProblem(err: unknown): string | null {
  const m = err instanceof Error ? err.message : String(err);
  if (/HTTP 402|insufficient balance|insufficient_quota/i.test(m)) return "Saldo penyedia AI habis, jadi pencarian dokumen tidak bisa jalan. Isi ulang saldo penyedia AI di Pusat Kendali, lalu coba lagi.";
  if (/HTTP 401|HTTP 403/i.test(m)) return "Kunci penyedia AI ditolak. Periksa pengaturan penyedia AI di Pusat Kendali.";
  return null;
}

/**
 * Potongan KB: info produk (selalu) + hasil pencarian di dokumen terpilih. Maks ~10, tanpa duplikat.
 * Tenant tanpa dokumen "Info produk" (mis. penerbit buku) tetap dapat potongan awal dari dokumen siap lain.
 * Kegagalan pencarian vektor tidak lagi ditelan: bila tidak ada potongan sama sekali, penyebabnya ikut dilaporkan.
 */
export async function chunksFor(tx: Tx, scope: string[], query: string, pinned: string[] = []): Promise<Chunk[]> {
  const out = new Map<string, Chunk>();
  if (pinned.length) {
    for (const c of await tx`select id, content, source_ref from public.kb_chunks where id = any(${pinned}::uuid[]) order by idx`) out.set(c.id, c as unknown as Chunk);
  }
  let base = await tx`
    select c.id, c.content, c.source_ref from public.kb_chunks c join public.kb_documents d on d.id = c.document_id
    where d.kind = 'product' and d.status = 'ready' and c.idx < 2
    order by d.created_at desc, c.idx limit 4`;
  if (!base.length) {
    base = await tx`
      select c.id, c.content, c.source_ref from public.kb_chunks c join public.kb_documents d on d.id = c.document_id
      where d.status = 'ready' and (cardinality(${scope}::uuid[]) = 0 or d.id = any(${scope}::uuid[])) and c.idx < 2
      order by d.created_at desc, c.idx limit 4`;
  }
  for (const c of base) out.set(c.id, c as unknown as Chunk);
  let searchError: unknown = null;
  try {
    const [v] = await embed([query]);
    const hits = await tx`select id, content, source_ref from app.match_kb_chunks_in(${JSON.stringify(v)}::extensions.vector, 8, ${scope}::uuid[])`;
    for (const c of hits) if (out.size < 10) out.set(c.id, c as unknown as Chunk);
  } catch (e) {
    searchError = e;
  }
  if (searchError) {
    const problem = providerProblem(searchError);
    // Saldo habis atau kunci ditolak: langkah AI berikutnya pasti gagal juga, jadi hentikan dengan pesan jelas.
    if (problem) throw new Error(problem);
    if (!out.size) throw new Error(`Pencarian dokumen gagal: ${searchError instanceof Error ? searchError.message.slice(0, 200) : "tidak diketahui"}`);
  }
  return [...out.values()];
}

const numbered = (chunks: Chunk[]) => chunks.map((c, i) => `[${i + 1}] ${c.content.slice(0, 1500)}`).join("\n---\n");
const refsToIds = (chunks: Chunk[], refs: number[]) => [...new Set(refs.filter((r) => r >= 1 && r <= chunks.length).map((r) => chunks[r - 1].id))];

export async function loadRules(tx: Tx): Promise<{ rules: Rule[]; whitelist: boolean; cap: number }> {
  const rules = (await tx`select rule_type, value, detail from public.claim_rules where active order by rule_type, value`) as unknown as Rule[];
  const [cfg] = await tx`select claims_whitelist_only, video_cost_cap from public.tenant_config where tenant_id = app.current_tenant()`;
  return { rules, whitelist: !!cfg?.claims_whitelist_only, cap: Number(cfg?.video_cost_cap ?? 200) };
}

/** Aturan klaim tenant sebagai teks prompt (Sekar menulis, Tari memeriksa). Kosong = tidak ada aturan. */
export function rulesText(rules: Rule[], whitelist: boolean): string {
  const of = (t: Rule["rule_type"]) => rules.filter((r) => r.rule_type === t);
  const list = (rs: Rule[], withDetail = false) => rs.map((r) => `- ${r.value}${withDetail && r.detail ? ` (${r.detail})` : ""}`).join("\n");
  const parts = [
    of("allowed").length ? `Klaim yang boleh${whitelist ? " (WAJIB: hanya klaim ini yang boleh dipakai)" : ""}:\n${list(of("allowed"), true)}` : whitelist ? "Mode wajib klaim dari daftar aktif, tetapi daftar klaim yang boleh kosong: jangan memakai klaim produk apa pun." : "",
    of("blocked").length ? `Overclaim yang diblok:\n${list(of("blocked"))}` : "",
    of("forbidden_mention").length ? `Larangan sebut:\n${list(of("forbidden_mention"))}` : "",
    of("required_text").length ? `Teks layar wajib:\n${list(of("required_text"))}` : "",
    of("pronunciation").length ? `Kamus pelafalan (tulis di voiceover sesuai cara ucap):\n${list(of("pronunciation"), true)}` : "",
  ].filter(Boolean);
  return parts.length ? `Aturan klaim milik tenant:\n${parts.join("\n\n")}` : "";
}

/** Cek pasti (tanpa AI) terhadap Aturan klaim: frasa diblok, larangan sebut, teks layar wajib. */
export function ruleIssues(rules: Rule[], fullText: string, screenText: string | null): Issue[] {
  const all = normalizeForQuote(fullText);
  const screen = screenText === null ? null : normalizeForQuote(screenText);
  const issues: Issue[] = [];
  for (const r of rules) {
    const v = normalizeForQuote(r.value);
    if (!v) continue;
    if (r.rule_type === "blocked" && all.includes(v)) issues.push({ severity: "block", rule: "blocked", detail: `Memakai overclaim yang diblok: "${r.value}"` });
    if (r.rule_type === "forbidden_mention" && all.includes(v)) issues.push({ severity: "block", rule: "forbidden_mention", detail: `Menyebut hal yang dilarang: "${r.value}"` });
    if (r.rule_type === "required_text" && screen !== null && !screen.includes(v)) issues.push({ severity: "block", rule: "required_text", detail: `Teks layar wajib belum ada: "${r.value}"` });
  }
  return issues;
}

/** Skor QC 0–100 untuk galeri dan auto-approve (PR 5). */
export const qcScore = (issues: Issue[]) => Math.max(0, 100 - 30 * issues.filter((i) => i.severity === "block").length - 10 * issues.filter((i) => i.severity === "warn").length);

// ------------------------------------------------------------------ Arif: 3 angle
export async function studioAngles(tx: Tx, job: Job) {
  const item = await itemOf(tx, String(job.payload.item_id));
  if (item.status !== "idea") return { skipped: item.status };
  const brief = String(item.studio.brief ?? "");
  const chunks = await chunksFor(tx, item.kb_scope ?? [], `${GOAL[item.goal] ?? item.goal}\n${brief}`);
  if (!chunks.length) throw new Error("Knowledge base belum siap dipakai. Pastikan minimal satu dokumen di Info bisnis & dokumen berstatus siap.");
  const used = await tx`select hook from public.content_items where hook is not null and id <> ${item.id} order by created_at desc limit 20`;
  const prompt = [
    `Tujuan video: ${GOAL[item.goal] ?? item.goal}. Durasi: ${item.studio.duration} detik, vertikal 9:16.`,
    brief ? `Arahan klien: ${brief}` : "",
    `Potongan knowledge base tenant (satu-satunya sumber fakta):\n${numbered(chunks)}`,
    used.length ? `Hook yang sudah dipakai (jangan diulang):\n${used.map((u) => `- ${u.hook}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
  const out = await runAgent(tx, "studio_strategist", prompt, job.id);
  const angles = out.angles.map((a) => ({ title: a.title, hook: a.hook, why: a.why, chunk_ids: refsToIds(chunks, a.chunk_refs) }));
  await tx`update public.content_items set studio = studio || ${tx.json({ angles } as never)}, status = 'pilih_angle'
           where id = ${item.id} and status = 'idea'`;
  return { angles: angles.length };
}

/** Index scene yang diminta direvisi (studio_revise_scene), atau null untuk tulis ulang penuh. */
function reviseTarget(item: { studio: Record<string, unknown> }): number | null {
  const r = item.studio?.revise_scene as { index?: unknown } | undefined;
  const i = Number(r?.index);
  return r && Number.isInteger(i) && i >= 0 ? i : null;
}

// ------------------------------------------------------------------ Sekar: naskah per scene
export async function writeScenes(tx: Tx, job: Job) {
  const item = await itemOf(tx, String(job.payload.item_id));
  if (item.status !== "scripting") return { skipped: item.status };
  const angle = (item.studio.angle ?? {}) as { title?: string; hook?: string; why?: string; chunk_ids?: string[] };
  const seconds = Number(item.studio.duration ?? 30);
  const chunks = await chunksFor(tx, item.kb_scope ?? [], `${angle.title ?? ""}\n${angle.hook ?? ""}`, angle.chunk_ids ?? []);
  const { rules, whitelist } = await loadRules(tx);
  const [character] = item.character_id
    ? await tx`select name, description from public.studio_characters where id = ${String(item.character_id)} and active` : [];
  const prompt = [
    `Tujuan video: ${GOAL[item.goal] ?? item.goal}. Durasi target: ${seconds} detik, TEPAT ${sceneCount(seconds)} scene (±7 detik per scene, voiceover ±17 kata per scene). Rasio 9:16.`,
    `Angle terpilih: ${angle.title}\nHook: ${angle.hook}\nAlasan: ${angle.why ?? ""}`,
    item.studio.brief ? `Arahan klien: ${item.studio.brief}` : "",
    character ? `Karakter/narator: ${character.name}. ${character.description}` : "",
    item.source_mode === "foto" ? photoPlan(photosOf(item.studio), sceneCount(seconds)) : "",
    `Potongan knowledge base tenant (satu-satunya sumber fakta, sebut nomornya di chunk_refs):\n${numbered(chunks)}`,
    rulesText(rules, whitelist),
    item.reject_note ? `REVISI. Catatan dari reviewer/QC yang WAJIB diperbaiki:\n${item.reject_note}` : "",
    reviseTarget(item) !== null && item.script
      ? `Naskah saat ini (tulis ulang HANYA scene ${reviseTarget(item)! + 1}; scene lain salin persis, jumlah scene sama):\n${JSON.stringify((item.script as { scenes?: unknown }).scenes ?? [])}`
      : "",
  ].filter(Boolean).join("\n\n");
  const fresh = (await runAgent(tx, "scene_writer", prompt, job.id));
  const written = fresh.scenes.map((s, i) => ({ ...s, index: i, sources: refsToIds(chunks, s.chunk_refs) }));
  // Revisi per scene: hanya scene yang diminta diganti; scene lain, hook, dan caption dipertahankan persis.
  const target = reviseTarget(item);
  const old = (item.script as { scenes?: typeof written; hook?: string; captions?: typeof fresh.captions; hashtags?: string[]; cta?: string; claims_used?: string[] } | null) ?? null;
  const keep = target !== null && !!old?.scenes?.length && !!written[target];
  const scenes = keep ? old!.scenes!.map((s, i) => (i === target ? { ...written[target], index: i } : s)) : written;
  const out = keep
    ? { ...fresh, hook: target === 0 ? fresh.hook : old!.hook ?? fresh.hook, captions: old!.captions ?? fresh.captions,
        hashtags: old!.hashtags ?? fresh.hashtags, cta: old!.cta ?? fresh.cta, claims_used: [...new Set([...(old!.claims_used ?? []), ...fresh.claims_used])] }
    : fresh;
  const script = {
    hook: out.hook,
    spoken_script: scenes.map((s) => s.voiceover).join(" "),
    on_screen_text: scenes.map((s) => s.on_screen_text).filter(Boolean).slice(0, 8),
    slides: [], visual_brief: scenes.map((s, i) => `${i + 1}. ${s.visual}`).join("\n"),
    captions: out.captions, hashtags: out.hashtags, cta: out.cta, quotes_used: [], image_prompts: [],
    claims_used: out.claims_used, scenes,
  };
  // Revisi per scene: sumber scene lama tetap tercatat, ditambah sumber scene baru.
  const sources = { ...(keep ? (item.studio.sources as Record<string, string | null> | undefined) ?? {} : {}),
    ...Object.fromEntries(chunks.map((c) => [c.id, c.source_ref ?? null])) };
  await tx`update public.content_items set script = ${tx.json(script as never)}, hook = ${out.hook},
           studio = (studio - 'revise_scene') || ${tx.json({ sources } as never)}, status = 'qc' where id = ${item.id}`;
  await enqueue(tx, "qc", { item_id: item.id });
  return { scenes: scenes.length, seconds: scenes.reduce((n, s) => n + s.seconds, 0) };
}

/** Cek khusus video per scene: durasi dan angka tanpa sumber. */
export function sceneIssues(script: { scenes?: { seconds: number; voiceover: string; on_screen_text: string; chunk_refs: number[] }[] }, target: number): Issue[] {
  const issues: Issue[] = [];
  const scenes = script.scenes ?? [];
  const total = scenes.reduce((n, s) => n + s.seconds, 0);
  if (scenes.length !== sceneCount(target)) issues.push({ severity: "block", rule: "scene_count", detail: `Naskah berisi ${scenes.length} scene, harus tepat ${sceneCount(target)} scene untuk ${target} detik` });
  if (Math.abs(total - target) > 5) issues.push({ severity: "warn", rule: "duration", detail: `Total ${total} detik (target ${target})` });
  scenes.forEach((s, i) => {
    if (/\d/.test(`${s.voiceover} ${s.on_screen_text}`) && !s.chunk_refs?.length) {
      issues.push({ severity: "warn", rule: "fact_source", detail: `Scene ${i + 1} memuat angka tanpa sumber di knowledge base` });
    }
  });
  return issues;
}
