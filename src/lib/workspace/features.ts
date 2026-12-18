/**
 * Katalog fitur: satu daftar yang dipakai dashboard tenant (/t/[slug]) dan Pusat Kendali (/admin/fitur).
 * - `FEATURES` = menu tenant. Setiap fitur menyebut karyawan AI pemiliknya (id katalog di src/lib/workforce/catalog.ts);
 *   fitur tampil bila minimal satu pemiliknya aktif (tabel tenant_employees). `owners` kosong = fitur dasar.
 * - `STUDIO_MODES` = cara produksi di Studio, masing-masing bisa diatur sendiri.
 * - `INTERNAL` = halaman khusus Pusat Kendali; tidak pernah tampil ke tenant.
 * Tahap di sini adalah bawaan. Super-admin bisa menimpanya untuk semua tenant (app.feature_stages) dan
 * menyalakan/mematikan per tenant (public.tenant_features). Aturannya sama dengan app.feature_on di database.
 */
/**
 * Kelompok menu = divisi karyawan AI (nama divisi sama dengan TEAMS di src/lib/workforce/catalog.ts),
 * diapit "Hari ini" (yang perlu Anda putuskan) dan "Bisnis & pengaturan" (data dasar workspace).
 */
export type FeatureGroup = "hari_ini" | "konten" | "kanal" | "closing" | "growth" | "bisnis";
export const GROUP_LABEL: Record<FeatureGroup, string> = {
  hari_ini: "Hari ini",
  konten: "Konten & Produksi",
  kanal: "Kanal & Publikasi",
  closing: "Penjualan & Layanan Pelanggan",
  growth: "Growth, Iklan & Traffic",
  bisnis: "Bisnis & pengaturan",
};

/** aktif = nyala untuk semua; beta = hanya tenant yang dinyalakan; segera = terlihat berlabel "Segera"; mati = tidak ada. */
export type Stage = "aktif" | "beta" | "segera" | "mati";
export const STAGES: Stage[] = ["aktif", "beta", "segera", "mati"];
export const STAGE_LABEL: Record<Stage, string> = { aktif: "Aktif", beta: "Beta", segera: "Segera", mati: "Mati" };
export const STAGE_HINT: Record<Stage, string> = {
  aktif: "Nyala untuk semua tenant, kecuali yang dimatikan",
  beta: "Hanya tenant yang dinyalakan",
  segera: "Terlihat berlabel Segera; nyala hanya untuk tenant yang dinyalakan",
  mati: "Tidak ada untuk siapa pun",
};

export type Feature = {
  /** Kunci di database (app.feature_stages, tenant_features). */
  key: string;
  /** Segmen URL di bawah base workspace; "" = halaman depan. */
  path: string;
  label: string;
  /** Label pendek untuk bar bawah di HP (hanya grup "Hari ini"). */
  short?: string;
  /** Penjelasan singkat untuk Pusat Kendali. */
  hint: string;
  group: FeatureGroup;
  /** Segmen lain yang dianggap bagian fitur ini (untuk menu aktif dan gerbang akses). */
  also?: string[];
  owners: string[];
  stage: Stage;
  /** Tidak bisa dimatikan: tenant butuh halaman ini untuk bekerja. */
  locked?: boolean;
  badge?: "pertanyaan" | "persetujuan" | "lead_panas";
  /** Tampil di menu hanya bila tenant mengisi data ini (mis. tanggal launch di branding). */
  needs?: "launch_date";
  /**
   * Tidak punya baris sendiri di menu kiri (draft "Mockup dashboard member" yang disepakati). Halamannya tetap ada
   * dan bisa dibuka dari halaman induknya (mis. tab di Hasil produksi) serta diatur di Pusat Kendali.
   */
  inMenu?: false;
};

/**
 * Urutan menu: Hari ini → divisi Konten & Produksi (urut alur kerja: riset → ide → hasil produksi → pustaka aset dan
 * karakter) → Kanal & Publikasi (kalender → antrean → akun → kinerja) → Penjualan → Growth → Bisnis. Semua halaman yang sudah dibangun tampil di menu (aturan owner:
 * fitur jadi tidak disembunyikan). Path tidak berubah supaya tautan lama tetap jalan.
 */
export const FEATURES: Feature[] = [
  { key: "beranda", path: "", label: "Beranda", short: "Beranda", hint: "Ringkasan hari ini dan hal yang perlu dilakukan", group: "hari_ini", owners: [], stage: "aktif", locked: true },
  { key: "approval", path: "approval", label: "Persetujuan", short: "Persetujuan", hint: "Setujui atau tolak konten sebelum tayang", group: "hari_ini", owners: ["sekar", "tari"], stage: "aktif", badge: "persetujuan" },
  { key: "pertanyaan", path: "pertanyaan", label: "Jawab pertanyaan tim", short: "Pertanyaan", hint: "Pertanyaan tim AI yang butuh jawaban pemilik", group: "hari_ini", owners: [], stage: "aktif", badge: "pertanyaan" },
  { key: "riset", path: "riset", label: "Riset & ide", hint: "Topik dari dokumen, tren, dan percakapan", group: "konten", owners: ["laras", "bima"], stage: "aktif" },
  { key: "ide_konten", path: "ide-konten", label: "Ide konten AI", hint: "Paket konten video: strategi, konsep, hook, naskah, storyboard, prompt visual, dan caption", group: "konten", owners: ["arif", "sekar"], stage: "beta" },
  { key: "produksi", path: "produksi", label: "Hasil produksi", hint: "Studio video: racik, putuskan, dan unduh hasil produksi", group: "konten", owners: ["sekar", "dimas"], stage: "aktif" },
  { key: "aset", path: "produksi/aset", label: "Perpustakaan aset", hint: "Foto, sampul, dan logo milik Anda untuk video dari foto", group: "konten", owners: ["dimas"], stage: "aktif" },
  { key: "karakter", path: "produksi/karakter", label: "Karakter & Model AI", hint: "Narator tetap untuk video: wajah AI, gaya bicara, dan suara", group: "konten", owners: ["dimas"], stage: "aktif" },
  { key: "rencana", path: "kanal", label: "Kalender", hint: "Kalender konten semua platform dan rencana harian dari Arif", group: "kanal", also: ["rencana"], owners: ["arif", "nathan"], stage: "aktif" },
  { key: "kanal_antrean", path: "kanal/antrean", label: "Antrean tayang", hint: "Semua posting yang siap, terjadwal, tayang, atau gagal; ekspor CSV dan posting otomatis Instagram", group: "kanal", also: ["jadwal"], owners: ["nathan"], stage: "aktif" },
  { key: "kanal_akun", path: "kanal/akun", label: "Akun terhubung", hint: "Instagram, Facebook, Threads, TikTok, YouTube, LinkedIn: status sambungan dan kemampuan tiap platform", group: "kanal", owners: ["nathan"], stage: "aktif" },
  { key: "kanal_kinerja", path: "kanal/kinerja", label: "Kinerja", hint: "Jumlah tayang per platform, posting gagal, dan hasil yang sudah tercatat", group: "kanal", owners: ["nathan"], stage: "aktif" },
  { key: "leads", path: "leads", label: "Leads & closing", hint: "Calon pembeli dari DM dan WhatsApp sampai closing", group: "closing", also: ["pembaca"], owners: ["nadia", "hazna", "aiza"], stage: "aktif", badge: "lead_panas" },
  { key: "launch", path: "launch", label: "Launch & pre-order", hint: "Rencana launch, penawaran, dan acara (butuh tanggal launch)", group: "closing", owners: [], stage: "aktif", needs: "launch_date" },
  { key: "penulis", path: "penulis", label: "Brand & PR", hint: "Cerita pendiri, media, komunitas, ulasan", group: "growth", also: ["media"], owners: ["citra", "wulan"], stage: "aktif" },
  { key: "kb", path: "kb", label: "Info bisnis & dokumen", hint: "Satu-satunya sumber fakta untuk semua konten", group: "bisnis", owners: [], stage: "aktif", locked: true },
  { key: "aturan", path: "aturan", label: "Aturan klaim", hint: "Kata yang boleh dan dilarang, dipakai Sekar dan Tari", group: "bisnis", owners: [], stage: "aktif" },
  { key: "tim", path: "tim", label: "Tim AI", hint: "Karyawan AI yang direkrut dan profilnya", group: "bisnis", owners: [], stage: "aktif" },
  { key: "pengaturan", path: "pengaturan", label: "Pengaturan", hint: "Tampilan workspace dan tim internal", group: "bisnis", owners: [], stage: "aktif", locked: true },
];

/**
 * Cara produksi di Studio. `ready` = mesinnya sudah ada di kode; yang belum siap tidak bisa dipakai walau dinyalakan.
 * Tahap bawaan produk/naskah = aktif, lainnya tidak aktif: sama dengan app.guard_studio_mode di database.
 */
export type StudioMode = { key: string; id: string; label: string; hint: string; stage: Stage; ready: boolean };
export const STUDIO_MODES: StudioMode[] = [
  { key: "studio.produk", id: "produk", label: "Dari info produk", hint: "Naskah per scene dari dokumen bisnis, dibuat jadi video (gambar AI + suara)", stage: "aktif", ready: true },
  { key: "studio.naskah", id: "naskah", label: "Naskah saja", hint: "Naskah per scene untuk Anda rekam sendiri", stage: "aktif", ready: true },
  { key: "studio.foto", id: "foto", label: "Dari foto yang diunggah", hint: "Foto asli dari Perpustakaan aset dijadikan video bergerak + suara narator, tanpa gambar AI", stage: "segera", ready: true },
  { key: "studio.model", id: "model", label: "Video dibawakan model AI", hint: "Model AI Anda tampil di video dan memperagakan produk", stage: "segera", ready: false },
  { key: "studio.remake", id: "remake", label: "Remake video referensi", hint: "Pakai alur video yang sedang ramai, dengan produk dan karakter Anda sendiri", stage: "segera", ready: false },
  { key: "studio.gabungan", id: "gabungan", label: "Gabungan referensi + produk", hint: "Alur dari video contoh, isi dan fakta dari dokumen bisnis Anda", stage: "segera", ready: false },
  { key: "studio.footage", id: "footage", label: "Dari footage sendiri", hint: "Rekaman asli Anda dipotong otomatis + suara", stage: "mati", ready: false },
  { key: "studio.premium", id: "premium", label: "Klip AI sinematik (premium)", hint: "Klip video AI per scene, kredit lebih besar", stage: "mati", ready: false },
];

/** Alat Studio di luar pilihan cara produksi video (mis. di Perpustakaan aset). Aturan tahapnya sama. */
export const STUDIO_TOOLS: StudioMode[] = [
  { key: "studio.gambar_referensi", id: "gambar_referensi", label: "Gambar dari referensi", hint: "Gambar baru dari foto Perpustakaan aset sebagai acuan (produk, sampul, gaya); hasil masuk Perpustakaan aset", stage: "segera", ready: true },
  { key: "studio.model_ai", id: "model_ai", label: "Model AI (wajah buatan)", hint: "Kandidat wajah model buatan AI untuk karakter + variasi sudut; wajah terpilih dipakai konsisten di video", stage: "segera", ready: true },
];

/** Halaman khusus Pusat Kendali. Tidak bisa dinyalakan untuk tenant. */
export const INTERNAL: { label: string; href: string; hint: string }[] = [
  { label: "Tenant: biaya & batas", href: "/admin/tenant", hint: "Biaya modal, batas biaya, mesin video, catatan internal" },
  { label: "Kredit & pemakaian", href: "/admin/kredit", hint: "Biaya provider per tenant dan nilai jual" },
  { label: "Karyawan AI (arahan)", href: "/admin/karyawan", hint: "Prompt dan arahan khusus per tenant" },
  { label: "Analisa video", href: "/admin/analisa-video", hint: "Riset internal format video; tidak masuk Knowledge base tenant" },
  { label: "Integrasi & API key", href: "/admin/integrasi", hint: "Kunci provider dan uji suara" },
  { label: "Model bawaan", href: "/admin/model", hint: "Routing AI dan tarif kredit" },
  { label: "Permintaan perubahan", href: "/admin/permintaan", hint: "Catatan perubahan dari pemilik platform" },
];

/** Keputusan super-admin dari database: tahap global dan nyala/mati per tenant. */
export type FeatureStates = ReadonlyMap<string, { stage?: Stage | null; enabled?: boolean | null }>;
export const NO_STATES: FeatureStates = new Map();

export type Resolved = "on" | "soon" | "off";
/** Sama dengan app.feature_on di database, ditambah "soon" untuk label Segera. */
export function resolveStage(key: string, stage: Stage, states: FeatureStates, locked = false): Resolved {
  if (locked) return "on";
  const s = states.get(key);
  const st = s?.stage ?? stage;
  const o = s?.enabled ?? null;
  if (st === "mati") return "off";
  if (st === "aktif") return o === false ? "off" : "on";
  if (o === true) return "on";
  return st === "segera" ? "soon" : "off";
}

/** Fitur pemilik segmen URL (mis. "jadwal" → Antrean tayang, "kanal/akun" → Akun terhubung). */
export function featureFor(segment: string): Feature | undefined {
  return FEATURES.find((f) => f.path === segment || f.also?.includes(segment));
}

/** Fitur pemilik halaman, termasuk subhalaman (mis. "produksi/buat" → Hasil produksi): yang paling spesifik menang. */
export function featureForRoute(route: string): Feature | undefined {
  return FEATURES.filter((f) => [f.path, ...(f.also ?? [])].some((p) => p && (route === p || route.startsWith(`${p}/`))))
    .sort((a, b) => b.path.length - a.path.length)[0];
}

/** Keadaan fitur untuk satu tenant: pemilik aktif + keputusan Pusat Kendali. */
export function featureState(f: Feature, active: ReadonlySet<string>, states: FeatureStates = NO_STATES): Resolved {
  if (f.owners.length && !f.owners.some((id) => active.has(id))) return "off";
  return resolveStage(f.key, f.stage, states, f.locked);
}

/** Terlihat dan bisa dibuka klien. */
export function featureVisible(f: Feature, active: ReadonlySet<string>, states: FeatureStates = NO_STATES): boolean {
  return featureState(f, active, states) === "on";
}

/** Cara produksi Studio untuk satu tenant: "on" hanya bila dinyalakan dan mesinnya sudah ada. */
export function studioModeState(m: StudioMode, states: FeatureStates): Resolved {
  const r = resolveStage(m.key, m.stage, states);
  return r === "on" && !m.ready ? "soon" : r;
}

/** Ubah baris RPC feature_states / admin_* jadi peta keadaan. */
export function toStates(rows: { key: string; stage?: string | null; enabled?: boolean | null }[] | null | undefined): FeatureStates {
  const m = new Map<string, { stage?: Stage | null; enabled?: boolean | null }>();
  for (const r of rows ?? []) {
    const prev = m.get(r.key) ?? {};
    m.set(r.key, {
      stage: r.stage && (STAGES as string[]).includes(r.stage) ? (r.stage as Stage) : prev.stage ?? null,
      enabled: r.enabled ?? prev.enabled ?? null,
    });
  }
  return m;
}

/**
 * Menu tenant persis seperti yang dilihat klien: dipakai layout /t/[slug] dan pratinjau "Lihat sebagai tenant"
 * di Pusat Kendali, supaya keduanya tidak pernah berbeda.
 */
export function tenantMenu(active: ReadonlySet<string>, states: FeatureStates, data: { launchDate?: string | null }) {
  const has = (f: Feature) => !f.needs || (f.needs === "launch_date" && !!data.launchDate);
  return (Object.keys(GROUP_LABEL) as FeatureGroup[])
    .map((g) => ({
      group: g,
      items: FEATURES.filter((f) => f.group === g && f.inMenu !== false && has(f))
        .map((f) => ({ feature: f, state: featureState(f, active, states) }))
        .filter((x) => x.state !== "off"),
    }))
    .filter((x) => x.items.length);
}

/** Tombol "+ Buat video": menu Hasil produksi nyala dan minimal satu cara produksi siap dipakai. */
export function canMakeVideo(active: ReadonlySet<string>, states: FeatureStates): boolean {
  const p = FEATURES.find((f) => f.key === "produksi")!;
  return featureVisible(p, active, states) && STUDIO_MODES.some((m) => studioModeState(m, states) === "on");
}
