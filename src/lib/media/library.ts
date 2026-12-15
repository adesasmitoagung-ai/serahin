/** Perpustakaan aset per tenant: jenis, format, dan batas ukuran (sama dengan cek di tabel media_library). */
export const LIBRARY_KINDS = [
  { id: "foto", label: "Foto" },
  { id: "produk", label: "Foto produk" },
  { id: "sampul", label: "Sampul" },
  { id: "logo", label: "Logo" },
  { id: "referensi", label: "Referensi gaya" },
  { id: "model", label: "Model / wajah" },
  { id: "lainnya", label: "Lainnya" },
] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number]["id"];
export const LIBRARY_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const LIBRARY_MAX_BYTES = 10 * 1024 * 1024;
export const libraryKindLabel = (id: string) => LIBRARY_KINDS.find((k) => k.id === id)?.label ?? id;

export type LibraryItem = { id: string; kind: string; title: string; source: string; storage_path: string; created_at: string; view: string | null };
