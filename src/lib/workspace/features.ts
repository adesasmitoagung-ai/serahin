/**
 * Registri fitur workspace tenant: satu daftar menu yang dipakai pintu klien (/t/[slug]) dan pintu
 * Pusat Kendali. Setiap fitur menyebut karyawan AI pemiliknya (id katalog di src/lib/workforce/catalog.ts).
 * Fitur tampil di dashboard klien bila minimal satu pemiliknya aktif di tenant itu (tabel tenant_employees).
 * `owners` kosong = fitur dasar workspace, selalu tampil.
 */
/** Kelompok menu, dengan kata sehari-hari: apa yang perlu dikerjakan hari ini, konten, penjualan, dan data bisnis. */
export type FeatureGroup = "hari_ini" | "konten" | "jualan" | "bisnis";
export const GROUP_LABEL: Record<FeatureGroup, string> = {
  hari_ini: "Hari ini", konten: "Konten", jualan: "Penjualan", bisnis: "Bisnis & pengaturan",
};

export type Feature = {
  /** Segmen URL di bawah base workspace; "" = halaman depan (Kantor tim). */
  path: string;
  label: string;
  group: FeatureGroup;
  /** Segmen lain yang dianggap bagian fitur ini (untuk menu aktif dan gerbang akses). */
  also?: string[];
  owners: string[];
  badge?: "pertanyaan" | "persetujuan" | "lead_panas";
  /** Tampil di menu hanya bila tenant mengisi data ini (mis. tanggal launch di branding). */
  needs?: "launch_date";
};

/** Urutan menu: tindakan hari ini → konten → penjualan → data bisnis. Path tidak berubah supaya tautan lama tetap jalan. */
export const FEATURES: Feature[] = [
  { path: "", label: "Beranda", group: "hari_ini", owners: [] },
  { path: "approval", label: "Persetujuan", group: "hari_ini", owners: ["sekar", "tari"], badge: "persetujuan" },
  { path: "pertanyaan", label: "Jawab pertanyaan tim", group: "hari_ini", owners: [], badge: "pertanyaan" },
  { path: "produksi", label: "Hasil produksi", group: "konten", owners: ["sekar", "dimas"] },
  { path: "rencana", label: "Kalender konten", group: "konten", also: ["jadwal"], owners: ["arif", "nathan"] },
  { path: "riset", label: "Riset & ide", group: "konten", owners: ["laras", "bima"] },
  { path: "leads", label: "Leads & closing", group: "jualan", also: ["pembaca"], owners: ["nadia", "hazna", "aiza"], badge: "lead_panas" },
  { path: "launch", label: "Launch & pre-order", group: "jualan", owners: [], needs: "launch_date" },
  { path: "penulis", label: "Brand & PR", group: "jualan", also: ["media"], owners: ["citra", "wulan"] },
  { path: "kb", label: "Info bisnis & dokumen", group: "bisnis", owners: [] },
  { path: "aturan", label: "Aturan klaim", group: "bisnis", owners: [] },
  { path: "tim", label: "Tim AI", group: "bisnis", owners: [] },
  { path: "pengaturan", label: "Pengaturan", group: "bisnis", owners: [] },
];

/** Fitur pemilik segmen URL pertama (mis. "jadwal" → Kalender konten). */
export function featureFor(segment: string): Feature | undefined {
  return FEATURES.find((f) => f.path === segment || f.also?.includes(segment));
}

/** Terlihat klien bila fitur dasar, atau minimal satu pemiliknya aktif. */
export function featureVisible(f: Feature, active: ReadonlySet<string>): boolean {
  return !f.owners.length || f.owners.some((id) => active.has(id));
}
