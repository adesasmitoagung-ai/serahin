/**
 * Struktur knowledge base tenant: 4 dokumen inti untuk produksi konten (semua kategori produk),
 * ditambah jenis lama (naskah buku, bio, FAQ, lainnya). Hanya panduan isi; teks ditulis tenant sendiri.
 */
export type KbKind = "product" | "claims" | "creative" | "playbook" | "book" | "bio" | "faq" | "other";

export const KB_KIND_LABEL: Record<KbKind, string> = {
  product: "Info produk",
  claims: "Bukti klaim",
  creative: "Gaya kreatif",
  playbook: "Konten yang pernah berhasil",
  book: "Naskah buku",
  bio: "Bio / profil",
  faq: "FAQ",
  other: "Lainnya",
};

export const KB_CORE: { kind: KbKind; title: string; why: string; include: string[] }[] = [
  {
    kind: "product", title: "Info produk",
    why: "Sumber utama fakta tentang produk. Tanpa ini tim belum bisa membuat video.",
    include: ["Nama, varian, ukuran, harga resmi", "Manfaat dan cara pakai", "Komposisi/bahan/spesifikasi", "Link toko atau halaman produk"],
  },
  {
    kind: "claims", title: "Bukti klaim",
    why: "Dasar klaim yang boleh dipakai di naskah. Larangan dan klaim yang boleh diatur di halaman Aturan klaim.",
    include: ["Teks di kemasan/label", "Nomor izin dan sertifikat yang dimiliki", "Hasil uji atau data pendukung"],
  },
  {
    kind: "creative", title: "Gaya kreatif",
    why: "Supaya video terasa seperti brand Anda.",
    include: ["Target audiens dan masalah mereka", "Nada bicara dan kata khas brand", "Warna, suasana, contoh konten yang disukai"],
  },
  {
    kind: "playbook", title: "Konten yang pernah berhasil",
    why: "Pola konten yang sudah terbukti untuk brand Anda.",
    include: ["Kalimat pembuka dan sudut cerita yang pernah laris", "Pertanyaan/keberatan pembeli yang sering muncul", "Ajakan beli yang biasa dipakai"],
  },
];

/** Teks dokumen dari form "Info produk cepat". */
export function productInfoText(p: { name: string; link: string | null; facts: string[] }): string {
  const head = [`Nama produk: ${p.name}`, ...(p.link ? [`Link produk: ${p.link}`] : [])];
  return [...head, "", "Fakta produk (ditulis oleh tim pemilik produk):", ...p.facts.map((f) => `- ${f}`)].join("\n");
}
