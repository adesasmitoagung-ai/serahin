import "server-only";
import type { Tx } from "@/lib/db/agent";
import { runAgent } from "@/lib/agents/run";
import { normalizeForQuote } from "@/lib/kb/chunk";
import { chunksFor, loadRules, ruleIssues, rulesText, sceneCount, type Chunk, type Issue } from "./studio";
import { funnelFor } from "@/lib/content/funnel";

/**
 * Content Intelligence: paket konten video (Arif menyusun strategi, 3 konsep, dan hook; Sekar menulis naskah,
 * storyboard, prompt visual, voice-over, dan paket sosmed) serta Temukan ide (mode 2).
 * Semua bahan dibaca di transaksi yang di-scope ke satu tenant, jadi master dan dokumen tenant lain tidak terbaca.
 * Hasil tidak dirender jadi gambar atau video di sini: tidak ada biaya gambar/video, hanya biaya teks AI.
 */
type Job = { id: string; payload: Record<string, unknown> };
type Master = { kind: string; key: string; label: string; data: Record<string, unknown> };

/** Master tenant menimpa templat platform dengan kind+key yang sama. */
export async function loadMasters(tx: Tx): Promise<Master[]> {
  const rows = (await tx`
    select distinct on (kind, key) kind, key, label, data from public.content_masters
    where active and (tenant_id is null or tenant_id = app.current_tenant())
    order by kind, key, tenant_id nulls last`) as unknown as Master[];
  return rows;
}
const ofKind = (ms: Master[], kind: string) => ms.filter((m) => m.kind === kind);
const find = (ms: Master[], kind: string, key: unknown) => ms.find((m) => m.kind === kind && m.key === key);
const describe = (m: Master | undefined) => (m ? `${m.label}${Object.keys(m.data ?? {}).length ? ` ${JSON.stringify(m.data)}` : ""}` : "bebas, pilih yang paling cocok");
const listOf = (ms: Master[], kind: string) => ofKind(ms, kind).map((m) => `- ${m.key}: ${m.label}${m.data?.hint ? ` (${m.data.hint})` : ""}`).join("\n");

/** Fakta penawaran dan acara dari data klien (Launch & pre-order), bukan karangan. */
async function factsOf(tx: Tx): Promise<{ text: string; launchDate: string | null }> {
  const [cfg] = await tx`select offer, branding from public.tenant_config where tenant_id = app.current_tenant()`;
  const answers = await tx`select question_key, answer from public.intake_answers where answer <> ''`;
  const keep = new Set(["book_title", "book_price", "book_preorder_price", "preorder_open", "preorder_until", "preorder_bonus", "sales_links",
    "event_title", "event_date", "event_time", "event_branch", "event_address", "event_capacity", "event_program", "event_bonus", "book_synopsis", "no_go_topics"]);
  const lines = (answers as unknown as { question_key: string; answer: unknown }[])
    .filter((a) => keep.has(a.question_key)).map((a) => `- ${a.question_key}: ${String(a.answer).slice(0, 400)}`);
  const branding = (cfg?.branding ?? {}) as Record<string, unknown>;
  const launchDate = typeof branding.launch_date === "string" ? branding.launch_date : null;
  const offer = cfg?.offer ? `- penawaran: ${JSON.stringify(cfg.offer)}` : "";
  return { text: [launchDate ? `- tanggal launch: ${launchDate}` : "", offer, ...lines].filter(Boolean).join("\n"), launchDate };
}

const numbered = (chunks: Chunk[]) => chunks.map((c, i) => `[${i + 1}] ${c.content.slice(0, 1500)}`).join("\n---\n");
const refsToIds = (chunks: Chunk[], refs: number[]) => [...new Set(refs.filter((r) => r >= 1 && r <= chunks.length).map((r) => chunks[r - 1].id))];

/** Kutipan (teks dalam tanda kutip, 15+ huruf) wajib ada apa adanya di potongan dokumen atau data klien. */
export function quoteIssues(texts: string[], sources: string): Issue[] {
  const src = normalizeForQuote(sources);
  const issues: Issue[] = [];
  for (const t of texts) {
    for (const m of t.matchAll(/["“”']([^"“”']{15,})["“”']/g)) {
      const q = normalizeForQuote(m[1]);
      if (q && !src.includes(q)) issues.push({ severity: "warn", rule: "quote", detail: `Kutipan tidak ditemukan di sumber: "${m[1].slice(0, 120)}"` });
    }
  }
  return issues;
}

async function packageOf(tx: Tx, id: string) {
  const [p] = await tx`select * from public.content_packages where id = ${id}`;
  if (!p) throw new Error("paket tidak ditemukan di workspace ini");
  return p as Record<string, unknown> & { id: string; status: string; inputs: Record<string, unknown>; parent_id: string | null };
}

// ------------------------------------------------------------------ paket konten (mode 1 terpandu + variasi)
export async function contentPackage(tx: Tx, job: Job) {
  const pkg = await packageOf(tx, String(job.payload.package_id));
  if (pkg.status !== "antri") return { skipped: pkg.status };
  const masters = await loadMasters(tx);
  const facts = await factsOf(tx);
  const inp = pkg.inputs ?? {};
  const duration = Number(pkg.duration ?? 30);
  const funnel = (pkg.funnel as string | null) ?? funnelFor(facts.launchDate, new Date());
  const angle = find(masters, "angle", inp.angle);
  const persona = find(masters, "persona", inp.persona);
  const choice = [
    `Tujuan kampanye: ${describe(find(masters, "objective", inp.objective))}`,
    `Tahap funnel: ${describe(find(masters, "funnel", funnel))}`,
    `Angle: ${describe(angle)}`,
    `Persona: ${describe(persona)}`,
    `Format: ${describe(find(masters, "format", inp.format))}`,
    `Tipe hook yang diminta: ${describe(find(masters, "hook_type", inp.hook_type))}`,
    `Platform: ${describe(find(masters, "platform", inp.platform))}. Durasi: ${duration} detik, ${sceneCount(duration)} adegan, vertikal 9:16.`,
    `Tanggal hari ini: ${new Date().toISOString().slice(0, 10)}.`,
  ].join("\n");

  let parentNote = "";
  if (pkg.parent_id) {
    const parent = await packageOf(tx, pkg.parent_id);
    const po = (parent.output ?? {}) as { title?: string; strategy?: { hooks?: { text: string }[] } };
    parentNote = `VARIASI dari paket "${po.title ?? ""}". Buat versi yang terasa berbeda, jangan mengulang hook ini:\n${(po.strategy?.hooks ?? []).map((h) => `- ${h.text}`).join("\n")}`;
  }
  const query = [angle?.label, angle?.data?.hook, persona?.label, persona?.data?.pain, inp.note].filter(Boolean).join("\n");
  const chunks = await chunksFor(tx, [], query || "isi utama dokumen");
  if (!chunks.length) throw new Error("Belum ada dokumen siap di Info bisnis & dokumen.");
  const used = await tx`select hook from public.content_items where hook is not null order by created_at desc limit 15`;
  const { rules, whitelist } = await loadRules(tx);

  const shared = [
    choice,
    inp.note ? `Arahan klien: ${String(inp.note).slice(0, 500)}` : "",
    parentNote,
    facts.text ? `Data penawaran dan acara dari klien (boleh dipakai apa adanya):\n${facts.text}` : "",
    `Potongan dokumen tenant (satu-satunya sumber fakta, kutipan, dan testimoni):\n${numbered(chunks)}`,
    rulesText(rules, whitelist),
  ].filter(Boolean).join("\n\n");

  const strategy = await runAgent(tx, "content_strategy", [
    shared,
    `Daftar tipe hook (pakai key-nya di kolom type):\n${listOf(masters, "hook_type")}`,
    used.length ? `Hook yang sudah dipakai (jangan diulang):\n${used.map((u) => `- ${u.hook}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n"), job.id);

  const concept = strategy.concepts[strategy.recommended] ?? strategy.concepts[0];
  const hook = strategy.hooks[0];
  const script = await runAgent(tx, "content_script", [
    shared,
    `Konsep terpilih: ${concept.name}\n${concept.idea}\nAlasan: ${concept.why}`,
    `Hook terpilih: ${hook.text}`,
    `Tulis TEPAT ${sceneCount(duration)} adegan.`,
  ].join("\n\n"), job.id);

  const allText = [script.script.hook, ...script.script.body, script.script.cta, script.voiceover.full_text,
    ...script.scenes.flatMap((s) => [s.voiceover, s.on_screen_text]), script.social.caption_instagram, script.social.caption_tiktok];
  const issues = [
    ...ruleIssues(rules, allText.join("\n"), script.scenes.map((s) => s.on_screen_text).join("\n")),
    ...quoteIssues(allText, `${chunks.map((c) => c.content).join("\n")}\n${facts.text}`),
  ];
  const total = script.scenes.reduce((a, s) => a + s.seconds, 0);
  if (Math.abs(total - duration) > 3) issues.push({ severity: "warn", rule: "duration", detail: `Total adegan ${total} detik, target ${duration} detik.` });

  const output = {
    title: strategy.title,
    strategy: {
      summary: strategy.summary,
      concepts: strategy.concepts.map((c) => ({ name: c.name, idea: c.idea, why: c.why, sources: refsToIds(chunks, c.chunk_refs) })),
      recommended: strategy.recommended,
      hooks: strategy.hooks,
      needs: strategy.needs,
    },
    script: script.script,
    scenes: script.scenes.map((s, i) => ({ ...s, index: i, sources: refsToIds(chunks, s.chunk_refs) })),
    voiceover: script.voiceover,
    social: script.social,
    sources: chunks.map((c, i) => ({ n: i + 1, id: c.id, ref: c.source_ref })),
  };
  await tx`update public.content_packages set output = ${tx.json(output as never)}, qc = ${tx.json({ issues } as never)},
             title = ${strategy.title}, funnel = ${funnel}, hook_type = coalesce(hook_type, ${hook.type || null}),
             status = 'draf', error = null
           where id = ${pkg.id} and status = 'antri'`;
  return { title: strategy.title, scenes: output.scenes.length, issues: issues.length };
}

// ------------------------------------------------------------------ Temukan ide (mode 2, AI Creative Discovery)
export async function contentDiscover(tx: Tx, job: Job) {
  const pkg = await packageOf(tx, String(job.payload.package_id));
  if (pkg.status !== "antri") return { skipped: pkg.status };
  const masters = await loadMasters(tx);
  const facts = await factsOf(tx);
  const funnel = funnelFor(facts.launchDate, new Date());
  const chunks = await chunksFor(tx, [], `${String(pkg.inputs?.note ?? "")}\nide konten video pendek`);
  if (!chunks.length) throw new Error("Belum ada dokumen siap di Info bisnis & dokumen.");
  const made = await tx`select title, angle_key, persona_key, funnel, performance from public.content_packages
                        where mode <> 'discovery' and output is not null order by created_at desc limit 20`;
  const prompt = [
    `Tanggal hari ini: ${new Date().toISOString().slice(0, 10)}. Tahap funnel yang disarankan menurut jarak ke tanggal launch: ${funnel}.`,
    pkg.inputs?.note ? `Arahan klien: ${String(pkg.inputs.note).slice(0, 500)}` : "",
    `Tujuan:\n${listOf(masters, "objective")}`,
    `Angle:\n${ofKind(masters, "angle").map((m) => `- ${m.key}: ${m.label} ${JSON.stringify(m.data)}`).join("\n")}`,
    `Persona:\n${ofKind(masters, "persona").map((m) => `- ${m.key}: ${m.label} ${JSON.stringify(m.data)}`).join("\n")}`,
    `Format:\n${listOf(masters, "format")}`,
    facts.text ? `Data penawaran dan acara dari klien:\n${facts.text}` : "",
    made.length ? `Paket yang sudah dibuat (hindari pengulangan; angka performa diisi manual bila ada):\n${made.map((m) => `- ${m.title} | ${m.angle_key ?? "-"} | ${m.persona_key ?? "-"} | ${m.funnel ?? "-"} | ${JSON.stringify(m.performance ?? {})}`).join("\n")}` : "Belum ada paket yang dibuat dan belum ada angka performa.",
    `Potongan dokumen tenant (satu-satunya sumber fakta):\n${numbered(chunks)}`,
  ].filter(Boolean).join("\n\n");
  const out = await runAgent(tx, "content_discovery", prompt, job.id);

  // Angle baru dari AI disimpan sebagai master berlabel "Temuan AI" (tidak menimpa angle buatan klien).
  for (const idea of out.ideas) {
    const n = idea.new_angle;
    if (!n || find(masters, "angle", n.key)) continue;
    await tx`insert into public.content_masters (tenant_id, kind, key, label, data, source)
             values (app.current_tenant(), 'angle', ${n.key}, ${n.label}, ${tx.json({ category: n.category, trigger: n.trigger, funnel: idea.funnel, hook: idea.hook } as never)}, 'ai_discovered')
             on conflict do nothing`;
  }
  const ideas = out.ideas.map((i) => ({ ...i, angle: i.new_angle?.key ?? i.angle, sources: refsToIds(chunks, i.chunk_refs) }));
  await tx`update public.content_packages set output = ${tx.json({ ideas } as never)}, funnel = ${funnel}, status = 'draf', error = null
           where id = ${pkg.id} and status = 'antri'`;
  return { ideas: ideas.length };
}
