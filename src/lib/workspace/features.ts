/**
 * Registri fitur workspace tenant: satu daftar menu yang dipakai pintu klien (/t/[slug]) dan pintu
 * Pusat Kendali. Setiap fitur menyebut karyawan AI pemiliknya (id katalog di src/lib/workforce/catalog.ts).
 * Fitur tampil di dashboard klien bila minimal satu pemiliknya aktif di tenant itu (tabel tenant_employees).
 * `owners` kosong = fitur dasar workspace, selalu tampil.
 */
export type FeatureGroup = "utama" | "bahan";

export type Feature = {
  /** Segmen URL di bawah base workspace; "" = halaman depan (Kantor tim). */
  path: string;
  label: string;
  group: FeatureGroup;
  /** Segmen lain yang dianggap bagian fitur ini (untuk menu aktif dan gerbang akses). */
  also?: string[];
  owners: string[];
  badge?: "pertanyaan" | "persetujuan" | "lead_panas";
};

/** Urutan mengikuti perjalanan pembaca: tim → konten → launch → pembaca → media. */
export const FEATURES: Feature[] = [
  { path: "", label: "Kantor tim", group: "utama", owners: [] },
  { path: "tim", label: "Tim & kemampuan", group: "utama", owners: [] },
  { path: "pertanyaan", label: "Pertanyaan untuk tim", group: "utama", owners: [], badge: "pertanyaan" },
  { path: "approval", label: "Persetujuan", group: "utama", owners: ["sekar", "tari"], badge: "persetujuan" },
  { path: "rencana", label: "Kalender konten", group: "utama", also: ["jadwal"], owners: ["arif", "nathan"] },
  { path: "produksi", label: "Studio", group: "utama", owners: ["sekar", "dimas"] },
  { path: "launch", label: "Launch & pre-order", group: "utama", owners: [] },
  { path: "leads", label: "Leads & Closing", group: "utama", also: ["pembaca"], owners: ["nadia", "hazna", "aiza"], badge: "lead_panas" },
  { path: "penulis", label: "Penulis & PR", group: "utama", also: ["media"], owners: ["citra", "wulan"] },
  { path: "kb", label: "Knowledge base", group: "bahan", owners: [] },
  { path: "aturan", label: "Aturan klaim", group: "bahan", owners: [] },
  { path: "riset", label: "Riset", group: "bahan", owners: ["laras", "bima"] },
  { path: "pengaturan", label: "Pengaturan", group: "bahan", owners: [] },
];

/** Fitur pemilik segmen URL pertama (mis. "jadwal" → Kalender konten). */
export function featureFor(segment: string): Feature | undefined {
  return FEATURES.find((f) => f.path === segment || f.also?.includes(segment));
}

/** Terlihat klien bila fitur dasar, atau minimal satu pemiliknya aktif. */
export function featureVisible(f: Feature, active: ReadonlySet<string>): boolean {
  return !f.owners.length || f.owners.some((id) => active.has(id));
}
