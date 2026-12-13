/**
 * Katalog tenaga kerja AI serahin.ai: SATU sumber kebenaran untuk setiap karyawan AI di platform.
 *
 * - Satu definisi karyawan berlaku untuk semua tenant. Yang berbeda per tenant hanya konfigurasi
 *   (KB, suara & aturan, channel, offer, approval) dan siapa yang sudah direkrut (tabel tenant_employees).
 * - Zero-overlap: setiap agent di registry dan setiap job kind punya tepat satu pemilik.
 *   Dicek otomatis oleh `npm run check:workforce` (juga di CI).
 * - Setiap karyawan punya definisi agent Claude Code di `.claude/agents/<id>.md` untuk pengembangan fiturnya.
 *
 * File ini murni data (tanpa server-only) supaya bisa dipakai di server, UI, landing, dan skrip.
 */

export type TeamId = "closing" | "konten" | "growth";

/** division = nama divisi yang tampil di Pusat Kendali (lebih jelas untuk apa); name = nama tim di sisi klien. */
export type Team = { id: TeamId; name: string; division: string; mission: string };

export const TEAMS: Team[] = [
  { id: "closing", name: "Tim Closing", division: "Penjualan & Layanan Pelanggan", mission: "Mengubah chat calon pembeli menjadi order, lalu menjaga pembeli kembali dan memberi ulasan." },
  { id: "konten", name: "Tim Konten", division: "Konten & Produksi", mission: "Riset, rencana, naskah, video, dan jadwal tayang konten multi-platform dengan suara pemilik bisnis." },
  { id: "growth", name: "Tim Growth", division: "Growth, Iklan & Traffic", mission: "Mendatangkan perhatian dan traffic baru: iklan berbayar, halaman jualan, SEO, media, komunitas, dan analisis hasil." },
];

/** live = handler & UI sudah jalan; beta = sebagian jalan; soon = belum dibangun (waitlist). */
export type EmployeeStatus = "live" | "beta" | "soon";

export type Employee = {
  /** id stabil, huruf kecil. Sama dengan nama file `.claude/agents/<id>.md`. */
  id: string;
  /** Nama persona yang dilihat klien. */
  name: string;
  role: string;
  /** null = pintu masuk platform (bukan bagian tim mana pun). */
  team: TeamId | null;
  color: string;
  status: EmployeeStatus;
  /** Jobdesk satu kalimat (bahasa klien). */
  job: string;
  /** Agent LLM di src/lib/agents/registry.ts yang menjadi milik karyawan ini. */
  agents: string[];
  /** Job kind di src/lib/jobs yang menjadi milik karyawan ini. */
  jobs: string[];
  /** Karyawan yang menyerahkan input ke karyawan ini / yang menerima hasilnya (strict handoff). */
  receivesFrom: string[];
  handsTo: string[];
  /** Integrasi eksternal yang dibutuhkan agar bekerja penuh. */
  integrations: string[];
  /** id lama di src/lib/team.ts & kolom agent_outputs.agent (data yang sudah tersimpan memakai id ini). */
  legacyId?: string;
};

export const EMPLOYEES: Employee[] = [
  // ------------------------------------------------------------------ pintu masuk
  { id: "reyhan", name: "Reyhan", role: "Konsultan Rekrutmen AI", team: null, color: "#d99a00", status: "soon",
    job: "Menanyakan bisnis dan masalah klien, lalu menyusun tim AI yang cocok, hitungan hemat biaya, dan urutan rekrut 90 hari.",
    agents: [], jobs: [], receivesFrom: [], handsTo: ["hazna", "arif", "sekar", "dimas", "wildan", "bayu", "galih"], integrations: [] },

  // ------------------------------------------------------------------ Tim Closing
  { id: "nadia", name: "Nadia", role: "Conversation Miner", team: "closing", color: "#8a63d2", status: "live",
    job: "Merangkum pertanyaan, keberatan, dan bahasa asli calon pembeli dari DM/WhatsApp. Data pribadi selalu dihapus.",
    agents: ["conversation_miner"], jobs: ["conversation_miner"], receivesFrom: [], handsTo: ["hazna", "aiza", "arif"], integrations: ["WhatsApp Cloud API (rencana)", "Instagram DM (rencana)"] },
  { id: "hazna", name: "Hazna", role: "CS & WhatsApp Closer", team: "closing", color: "#2b8a3e", status: "live", legacyId: "rani",
    job: "Membaca chat calon pembeli, memberi tahap Cold/Warm/Hot/Customer, dan menyiapkan balasan sampai closing.",
    agents: ["closer", "lead_scorer"], jobs: ["wa_kit", "lead_classify"], receivesFrom: ["nadia"], handsTo: ["aiza"], integrations: ["WhatsApp Cloud API (rencana)", "Instagram DM (rencana)"] },
  { id: "aiza", name: "Aiza", role: "Follow-up & Reaktivasi", team: "closing", color: "#e67700", status: "live", legacyId: "fajar",
    job: "Mengejar calon pembeli yang diam, menyapa kontak lama, dan meminta ulasan setelah pembelian, tanpa spam.",
    agents: ["follow_up"], jobs: ["follow_up_kit"], receivesFrom: ["hazna", "nadia"], handsTo: [], integrations: ["WhatsApp Cloud API (template, rencana)"] },

  // ------------------------------------------------------------------ Tim Konten
  { id: "laras", name: "Laras", role: "Riset Topik dari Pengetahuan Bisnis", team: "konten", color: "#2f9e8f", status: "live",
    job: "Membaca knowledge base tenant (naskah, katalog, FAQ) dan menemukan topik serta kutipan kuat yang dicari audiens.",
    agents: ["book_researcher"], jobs: ["book_research"], receivesFrom: [], handsTo: ["arif"], integrations: [] },
  { id: "bima", name: "Bima", role: "Viral Scout", team: "konten", color: "#3a86c8", status: "live",
    job: "Memantau Reels, TikTok, dan Shorts yang sedang naik di niche tenant, lalu mengambil formatnya (bukan menyalin videonya).",
    agents: ["viral_scout"], jobs: ["viral_scout", "research_harvest"], receivesFrom: [], handsTo: ["arif"], integrations: ["Apify", "YouTube Data API"] },
  { id: "arif", name: "Arif", role: "Content Strategist", team: "konten", color: "#0f766e", status: "live",
    job: "Menyusun rencana konten harian per slot dan platform dari sinyal Laras, Bima, dan Nadia.",
    agents: ["strategist"], jobs: ["plan_day"], receivesFrom: ["laras", "bima", "nadia"], handsTo: ["sekar"], integrations: [] },
  { id: "sekar", name: "Sekar", role: "Scriptwriter", team: "konten", color: "#d9480f", status: "live",
    job: "Menulis hook, naskah, teks layar, dan caption per platform dengan gaya bicara pemilik bisnis.",
    agents: ["scriptwriter"], jobs: ["write_script"], receivesFrom: ["arif"], handsTo: ["tari"], integrations: [] },
  { id: "tari", name: "Tari", role: "QC & Brand Guard", team: "konten", color: "#5c7cfa", status: "live",
    job: "Memastikan kutipan akurat, nada konsisten, tanpa klaim berlebihan atau data pribadi, sebelum sampai ke approver.",
    agents: ["qc"], jobs: ["qc"], receivesFrom: ["sekar"], handsTo: ["dimas"], integrations: [] },
  { id: "dimas", name: "Dimas", role: "Video Producer (AI Twin)", team: "konten", color: "#c2255c", status: "live",
    job: "Membuat video AI Twin (wajah & suara pemilik, berlabel AI) atau mengolah rekaman asli dari naskah yang sudah disetujui.",
    agents: [], jobs: ["produce", "video_poll", "render_visuals", "media_poll", "sample_video"], receivesFrom: ["tari"], handsTo: ["nathan"], integrations: ["HeyGen API v3", "Generator gambar (APIMart)", "Video AI Veo 3.1 Lite (APIMart)"] },
  { id: "nathan", name: "Nathan", role: "Multi-Platform Publisher", team: "konten", color: "#1098ad", status: "live", legacyId: "yoga",
    job: "Menyiapkan caption per platform, jam tayang terbaik, dan kode atribusi untuk setiap posting.",
    agents: [], jobs: ["build_publications"], receivesFrom: ["dimas"], handsTo: ["brham"], integrations: ["Export CSV scheduler", "YouTube Data API (rencana)", "Instagram/TikTok API (rencana)"] },

  // ------------------------------------------------------------------ Tim Growth
  { id: "citra", name: "Citra", role: "Media & Creator Outreach", team: "growth", color: "#ae3ec9", status: "live",
    job: "Menyusun pitch personal ke media, podcast, dan creator, lalu menindaklanjutinya.",
    agents: ["outreach"], jobs: ["outreach_kit"], receivesFrom: ["laras"], handsTo: [], integrations: [] },
  { id: "wulan", name: "Wulan", role: "Community Host", team: "growth", color: "#f76707", status: "live",
    job: "Merancang program komunitas (diskusi, live Q&A, acara) dari pengetahuan bisnis tenant.",
    agents: ["community"], jobs: ["community_kit"], receivesFrom: ["laras"], handsTo: [], integrations: [] },
  { id: "wildan", name: "Wildan", role: "Landing Page (Halaman Jualan per Produk)", team: "growth", color: "#c2186f", status: "soon",
    job: "Membuat halaman jualan per produk/kampanye yang menyambung konten dan iklan ke WhatsApp atau checkout.",
    agents: [], jobs: [], receivesFrom: ["sekar"], handsTo: ["hazna"], integrations: ["Meta Pixel / Conversions API", "WhatsApp click-to-chat"] },
  { id: "bayu", name: "Bayu", role: "Spesialis Meta Ads", team: "growth", color: "#1c7ed6", status: "soon",
    job: "Menyusun, menjalankan, dan mengoptimasi iklan Facebook & Instagram. Setiap perubahan budget menunggu persetujuan klien.",
    agents: [], jobs: [], receivesFrom: ["sekar", "dimas", "wildan"], handsTo: ["hazna", "brham"], integrations: ["Meta Marketing API"] },
  { id: "galih", name: "Galih", role: "Spesialis Google Ads", team: "growth", color: "#5f3dc4", status: "soon",
    job: "Menyusun, menjalankan, dan mengoptimasi iklan Google (Search, Performance Max, Display). Perubahan budget menunggu persetujuan.",
    agents: [], jobs: [], receivesFrom: ["wildan"], handsTo: ["hazna", "brham"], integrations: ["Google Ads API"] },
  { id: "brham", name: "Brham", role: "Ads & Insight Analyst", team: "growth", color: "#495057", status: "soon", legacyId: "reza",
    job: "Membaca hasil konten dan iklan Meta, TikTok, dan Google, lalu memberi laporan dan rekomendasi mingguan.",
    agents: [], jobs: [], receivesFrom: ["nathan", "bayu", "galih"], handsTo: ["arif", "bayu", "galih"], integrations: ["Meta Marketing API", "Google Ads API", "TikTok Ads API"] },
  { id: "niko", name: "Niko", role: "Web & SEO (Website & Artikel)", team: "growth", color: "#3a86c8", status: "soon",
    job: "Merapikan website dan menerbitkan artikel SEO terjadwal untuk traffic organik jangka panjang.",
    agents: [], jobs: [], receivesFrom: ["laras"], handsTo: ["hazna"], integrations: ["WordPress REST API", "Google Search Console"] },
];

/**
 * Job kind milik platform (Core), bukan milik karyawan mana pun: selalu boleh jalan untuk tenant aktif.
 * kb_embed = mempelajari knowledge base, dipakai oleh semua karyawan.
 */
export const PLATFORM_JOBS = ["kb_embed"] as const;

/**
 * Yang dijual ke klien (SKU). Satu penawaran bisa membuka beberapa karyawan supaya rantai serah terima
 * tidak putus (contoh: menulis naskah selalu lewat QC). Billing menulis baris tenant_employees untuk
 * setiap karyawan di `unlocks`. Id penawaran = id katalog di landing/data.ts. Harga TIDAK disimpan di sini (masih usulan).
 */
export type Offer = { id: string; name: string; unlocks: string[]; public: boolean };

export const OFFERS: Offer[] = [
  { id: "konsultan", name: "Reyhan, Konsultan Rekrutmen AI (gratis)", unlocks: ["reyhan"], public: true },
  { id: "hazna", name: "Hazna, CS & WhatsApp Closer", unlocks: ["hazna", "nadia"], public: true },
  { id: "aiza", name: "Aiza, Follow-up & Reaktivasi", unlocks: ["aiza"], public: true },
  { id: "arif", name: "Arif, Strategi & Riset Konten", unlocks: ["arif", "laras", "bima", "nadia"], public: true },
  { id: "sekar", name: "Sekar, Penulis Konten", unlocks: ["sekar", "tari"], public: true },
  { id: "dimas", name: "Dimas, Video AI Twin", unlocks: ["dimas", "nathan"], public: true },
  { id: "landing", name: "Wildan, Landing Page", unlocks: ["wildan"], public: true },
  { id: "meta-ads", name: "Bayu, Spesialis Meta Ads", unlocks: ["bayu"], public: true },
  { id: "google-ads", name: "Galih, Spesialis Google Ads", unlocks: ["galih"], public: true },
  { id: "brham", name: "Brham, Ads & Insight Analyst", unlocks: ["brham"], public: true },
  { id: "web", name: "Niko, Web & SEO", unlocks: ["niko"], public: true },
  { id: "citra", name: "Citra, Media & Creator Outreach", unlocks: ["citra"], public: false },
  { id: "wulan", name: "Wulan, Community Host", unlocks: ["wulan"], public: false },
  { id: "tim-closing", name: "Tim Closing (bundel)", unlocks: ["nadia", "hazna", "aiza"], public: true },
  { id: "tim-konten", name: "Tim Konten (bundel)", unlocks: ["laras", "bima", "arif", "sekar", "tari", "dimas", "nathan"], public: true },
];

const byId = new Map(EMPLOYEES.map((e) => [e.id, e]));
const byLegacy = new Map(EMPLOYEES.filter((e) => e.legacyId).map((e) => [e.legacyId!, e]));
const byJob = new Map(EMPLOYEES.flatMap((e) => e.jobs.map((j) => [j, e] as const)));
const byAgent = new Map(EMPLOYEES.flatMap((e) => e.agents.map((a) => [a, e] as const)));

/** Cari karyawan dari id baru atau id lama (team.ts / agent_outputs). */
export const employee = (id: string) => byId.get(id) ?? byLegacy.get(id);
export const employeeForJob = (kind: string) => byJob.get(kind);
export const employeeForAgent = (agent: string) => byAgent.get(agent);

/** Karyawan pemilik satu baris agent_runs (biaya per karyawan di Pusat Kendali). */
export function employeeIdForRun(agent: string): string | null {
  if (agent === "image_render" || agent === "video_render") return employeeForJob("render_visuals")?.id ?? null;
  if (agent.startsWith("research:")) return employeeForJob("research_harvest")?.id ?? null;
  return employeeForAgent(agent)?.id ?? null;
}
export const teamOf = (id: TeamId) => TEAMS.find((t) => t.id === id)!;
export const employeesOf = (team: TeamId) => EMPLOYEES.filter((e) => e.team === team);
export const isPlatformJob = (kind: string) => (PLATFORM_JOBS as readonly string[]).includes(kind);

/** Karyawan yang dibuka oleh sekumpulan penawaran (dipakai Billing saat menulis tenant_employees). */
export function unlockedBy(offerIds: string[]): string[] {
  return [...new Set(OFFERS.filter((o) => offerIds.includes(o.id)).flatMap((o) => o.unlocks))];
}

/**
 * Saran rekrut (upsell) berbasis aturan: karyawan yang menerima atau menyerahkan pekerjaan ke tim
 * yang sudah direkrut, tetapi belum direkrut sendiri. Urut dari yang paling banyak tersambung.
 */
export function suggestHires(hired: string[], limit = 3): Employee[] {
  const have = new Set(hired);
  const score = new Map<string, number>();
  for (const id of have) {
    const e = byId.get(id);
    if (!e) continue;
    for (const n of [...e.handsTo, ...e.receivesFrom]) if (!have.has(n)) score.set(n, (score.get(n) ?? 0) + 1);
  }
  return [...score.entries()]
    .map(([id, s]) => [byId.get(id)!, s] as const)
    .filter(([e]) => e && e.status !== "soon" && e.id !== "reyhan")
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([e]) => e);
}

/** Divisi untuk Pusat Kendali: tiga tim ditambah pintu masuk (karyawan tanpa tim), dalam urutan tampil. */
export type Division = { id: TeamId | "pintu"; name: string; team: string | null; mission: string; list: Employee[] };
export const DIVISIONS: Division[] = [
  ...TEAMS.map((t) => ({ id: t.id, name: t.division, team: t.name, mission: t.mission, list: EMPLOYEES.filter((e) => e.team === t.id) })),
  { id: "pintu" as const, name: "Konsultasi & Rekrutmen", team: null, mission: "Menyambut klien baru dan menyusun tim AI yang cocok.", list: EMPLOYEES.filter((e) => e.team === null) },
].filter((d) => d.list.length);
