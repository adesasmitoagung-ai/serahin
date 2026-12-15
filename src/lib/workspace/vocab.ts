/**
 * Kosakata per jenis bisnis. Satu tampilan untuk semua tenant; yang berbeda hanya kata-katanya.
 * Teks dengan token {nama} diterjemahkan lewat `say(teks, vocab)`. Jenis bisnis disimpan di
 * tenant_config.branding.business (tanpa migrasi). Tanpa pilihan = "umum".
 */
export const BUSINESS_KINDS = ["umum", "buku"] as const;
export type BusinessKind = (typeof BUSINESS_KINDS)[number];
export const BUSINESS_LABEL: Record<BusinessKind, string> = { umum: "Bisnis umum (produk / jasa)", buku: "Penulis & buku" };

export type Vocab = {
  kind: BusinessKind;
  /** produk utama: "buku" | "produk" */
  produk: string; Produk: string;
  /** sumber fakta: "buku" | "dokumen bisnis" */
  sumber: string;
  /** isi sumber: "isi buku" | "isi dokumen bisnis" */
  isi: string;
  /** bahan yang diunggah: "soft copy buku" | "dokumen bisnis" */
  bahan: string;
  /** tema konten: "tema buku" | "tema bisnis" */
  tema: string;
  /** pembeli: "pembaca" | "pelanggan" */
  pelanggan: string;
  /** pemilik / wajah brand: "penulis" | "pemilik bisnis" */
  pemilik: string; Pemilik: string;
  /** pelanggan awal yang memberi ulasan: "pembaca awal" | "pelanggan awal" */
  awal: string;
  /** isi KB untuk riset: "naskah" | "dokumen bisnis" */
  naskah: string;
  /** isi KB sebagai sumber kutipan sah: "naskah buku" | "dokumen bisnis" */
  potongan: string;
};

export const VOCAB: Record<BusinessKind, Vocab> = {
  umum: {
    kind: "umum", produk: "produk", Produk: "Produk", sumber: "dokumen bisnis", isi: "isi dokumen bisnis", bahan: "dokumen bisnis",
    tema: "tema bisnis", pelanggan: "pelanggan", pemilik: "pemilik bisnis", Pemilik: "Pemilik bisnis", awal: "pelanggan awal",
    naskah: "dokumen bisnis", potongan: "dokumen bisnis",
  },
  buku: {
    kind: "buku", produk: "buku", Produk: "Buku", sumber: "buku", isi: "isi buku", bahan: "soft copy buku",
    tema: "tema buku", pelanggan: "pembaca", pemilik: "penulis", Pemilik: "Penulis", awal: "pembaca awal",
    naskah: "naskah", potongan: "naskah buku",
  },
};

export const isBusinessKind = (v: unknown): v is BusinessKind => typeof v === "string" && (BUSINESS_KINDS as readonly string[]).includes(v);

/** Kosakata tenant dari branding-nya. */
export const vocabOf = (branding: { business?: string | null } | null | undefined): Vocab =>
  VOCAB[isBusinessKind(branding?.business) ? branding.business : "umum"];

/** Ganti token {nama} dengan kata milik jenis bisnis tenant. Token tak dikenal dibiarkan. */
export function say(text: string, v: Vocab): string {
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in v && k !== "kind" ? String(v[k as keyof Vocab]) : all));
}
