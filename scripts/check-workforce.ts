/**
 * Cek konsistensi tenaga kerja AI (jalan di CI): zero-overlap, serah terima valid,
 * dan setiap karyawan punya definisi agent Claude Code di .claude/agents/<id>.md.
 *   npm run check:workforce
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { CAPABILITIES, EMPLOYEES, OFFERS, PLATFORM_JOBS } from "../src/lib/workforce/catalog";
import { agents } from "../src/lib/agents/registry";
import { FEATURES, STUDIO_MODES } from "../src/lib/workspace/features";
import { VOCAB } from "../src/lib/workspace/vocab";

const root = join(__dirname, "..");
const errors: string[] = [];
const fail = (m: string) => errors.push(m);

// 1. id unik
const ids = new Set<string>();
for (const e of EMPLOYEES) {
  if (ids.has(e.id)) fail(`id karyawan dobel: ${e.id}`);
  ids.add(e.id);
  if (e.legacyId && ids.has(e.legacyId)) fail(`legacyId ${e.legacyId} bentrok dengan id karyawan`);
}

// 2. setiap agent registry punya tepat satu pemilik
const agentOwners = new Map<string, string[]>();
for (const e of EMPLOYEES) for (const a of e.agents) agentOwners.set(a, [...(agentOwners.get(a) ?? []), e.id]);
for (const a of Object.keys(agents)) {
  const o = agentOwners.get(a) ?? [];
  if (o.length !== 1) fail(`agent registry "${a}" harus punya tepat 1 pemilik, sekarang: [${o.join(", ")}]`);
}
for (const a of agentOwners.keys()) if (!(a in agents)) fail(`katalog menyebut agent "${a}" yang tidak ada di registry`);

// 3. setiap job kind punya tepat satu pemilik (karyawan atau platform)
const queue = readFileSync(join(root, "src/lib/jobs/queue.ts"), "utf8");
const union = queue.match(/export type JobKind =([\s\S]*?);/)?.[1] ?? "";
const kinds = [...union.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
if (!kinds.length) fail("tidak bisa membaca JobKind dari src/lib/jobs/queue.ts");
const jobOwners = new Map<string, string[]>();
for (const k of PLATFORM_JOBS) jobOwners.set(k, ["platform"]);
for (const e of EMPLOYEES) for (const j of e.jobs) jobOwners.set(j, [...(jobOwners.get(j) ?? []), e.id]);
for (const k of kinds) {
  const o = jobOwners.get(k) ?? [];
  if (o.length !== 1) fail(`job "${k}" harus punya tepat 1 pemilik, sekarang: [${o.join(", ")}]`);
}
for (const k of jobOwners.keys()) if (!kinds.includes(k)) fail(`katalog menyebut job "${k}" yang tidak ada di JobKind`);

// 4. serah terima & penawaran menunjuk karyawan yang ada; karyawan live punya pekerjaan
for (const e of EMPLOYEES) {
  for (const n of [...e.handsTo, ...e.receivesFrom]) if (!ids.has(n)) fail(`${e.id}: serah terima ke karyawan tidak dikenal "${n}"`);
  if (e.status !== "soon" && !e.jobs.length) fail(`${e.id}: status ${e.status} tapi tidak punya job`);
  if (e.status === "soon" && e.jobs.length) fail(`${e.id}: sudah punya job, ubah status jadi live/beta`);
}
for (const o of OFFERS) for (const u of o.unlocks) if (!ids.has(u)) fail(`penawaran ${o.id} membuka karyawan tidak dikenal "${u}"`);
for (const e of EMPLOYEES) if (!OFFERS.some((o) => o.unlocks.includes(e.id))) fail(`${e.id} tidak dijual di penawaran mana pun`);

// 5. definisi agent Claude Code: satu file per karyawan, name = id
const dir = join(root, ".claude/agents");
for (const e of EMPLOYEES) {
  const f = join(dir, `${e.id}.md`);
  if (!existsSync(f)) { fail(`definisi agent hilang: .claude/agents/${e.id}.md`); continue; }
  const name = readFileSync(f, "utf8").match(/^---\n[\s\S]*?^name:\s*(\S+)/m)?.[1];
  if (name !== e.id) fail(`.claude/agents/${e.id}.md: name "${name}" harus "${e.id}"`);
}
if (existsSync(dir)) for (const f of readdirSync(dir)) {
  if (f.endsWith(".md") && !ids.has(f.slice(0, -3))) fail(`.claude/agents/${f} tidak punya karyawan di katalog`);
}

// 6. menu tenant: pemilik setiap fitur harus karyawan di katalog
for (const f of FEATURES) for (const o of f.owners) {
  if (!ids.has(o)) fail(`fitur "${f.label}" (${f.path || "/"}) punya pemilik "${o}" yang tidak ada di katalog`);
}

// 6b. katalog fitur: kunci unik dan sah (sama dengan cek di database), mode Studio tidak dobel
const keys = new Set<string>();
for (const k of [...FEATURES.map((f) => f.key), ...STUDIO_MODES.map((m) => m.key)]) {
  if (!/^[a-z][a-z0-9_.-]{0,60}$/.test(k)) fail(`kunci fitur tidak sah: ${k}`);
  if (keys.has(k)) fail(`kunci fitur dobel: ${k}`);
  keys.add(k);
}
for (const m of STUDIO_MODES) if (m.key !== `studio.${m.id}`) fail(`mode Studio ${m.id}: kunci harus studio.${m.id}`);

// 7. kemampuan: setiap karyawan punya daftar; job milik karyawan itu (atau platform); route ada di dashboard tenant
const tenantApp = join(root, "src/app/t/[slug]");
for (const id of Object.keys(CAPABILITIES)) if (!ids.has(id)) fail(`CAPABILITIES menyebut karyawan tidak dikenal "${id}"`);
for (const e of EMPLOYEES) {
  const caps = CAPABILITIES[e.id] ?? [];
  if (!caps.length) fail(`${e.id}: belum punya daftar kemampuan di CAPABILITIES`);
  if (e.status !== "soon" && !caps.some((c) => c.status !== "soon")) fail(`${e.id}: status ${e.status} tapi tidak punya kemampuan live/beta`);
  if (e.status === "soon" && caps.some((c) => c.status !== "soon")) fail(`${e.id}: status soon tapi punya kemampuan live/beta`);
  const seen = new Set<string>();
  for (const c of caps) {
    if (seen.has(c.id)) fail(`${e.id}: id kemampuan dobel "${c.id}"`);
    seen.add(c.id);
    if (c.job && !e.jobs.includes(c.job) && !(PLATFORM_JOBS as readonly string[]).includes(c.job)) fail(`${e.id}.${c.id}: job "${c.job}" bukan milik ${e.id}`);
    if (c.route !== undefined && c.route !== "" && !existsSync(join(tenantApp, c.route, "page.tsx"))) fail(`${e.id}.${c.id}: halaman /t/[slug]/${c.route} tidak ada`);
    if (c.status === "soon" && c.route) fail(`${e.id}.${c.id}: kemampuan soon tidak boleh punya route`);
  }
}

// 7. Instruksi AI untuk tenant Bisnis umum tidak boleh membawa istilah buku (kosakata per jenis bisnis).
{
  const BOOKISH = /\b(buku|pembaca|penulis|naskah buku|bookstagram\w*|booktok|ARC|bab|reading circle|meet the author)\b/i;
  for (const [name, def] of Object.entries(agents)) {
    const sys = (def as { system: (t: never) => string }).system({ name: "X", voice: {}, offer: {}, vocab: VOCAB.umum } as never);
    const hit = sys.replace(/Jangan menyebut buku, pembaca, penulis, atau bab[^.]*\./, "").match(BOOKISH);
    if (hit) fail(`agent "${name}": instruksi untuk Bisnis umum masih memuat istilah buku ("${hit[0]}")`);
  }
}

if (errors.length) {
  console.error(`Katalog karyawan AI tidak konsisten (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`OK: ${EMPLOYEES.length} karyawan, ${Object.keys(agents).length} agent, ${kinds.length} job, ${OFFERS.length} penawaran, ${Object.values(CAPABILITIES).flat().length} kemampuan, zero-overlap terjaga.`);
