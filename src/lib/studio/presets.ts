/**
 * Preset Studio Video (Fase 1 + Spesifikasi MVP Dimas): strategi, tipe hook, dan pola potongan.
 * Dipakai bersama oleh wizard (UI) dan server action; hasilnya dirangkai jadi arahan untuk Arif dan Sekar,
 * jadi tidak butuh kolom baru. Fakta tetap hanya dari knowledge base tenant.
 */
export type Preset = { id: string; label: string; hint: string; prompt: string };

export const STRATEGIES: Preset[] = [
  { id: "pov_tangan", label: "POV tangan (tanpa wajah)", hint: "Tangan memegang dan memakai produk, sudut orang pertama",
    prompt: "Faceless POV: visual hanya tangan yang memegang, membuka, dan memakai produk dari sudut orang pertama; tidak ada wajah." },
  { id: "unboxing", label: "Unboxing", hint: "Buka paket, perlihatkan isi satu per satu",
    prompt: "Unboxing: dari paket tertutup, dibuka perlahan, isi diperlihatkan satu per satu, reaksi jujur." },
  { id: "cara_pakai", label: "Cara pakai", hint: "Langkah demi langkah, jelas dan singkat",
    prompt: "Tutorial cara pakai langkah demi langkah; tiap scene satu langkah yang jelas." },
  { id: "rutinitas", label: "Rutinitas harian", hint: "Produk muncul alami dalam keseharian",
    prompt: "Day-in-my-life: produk muncul alami di tengah rutinitas harian, bukan iklan keras." },
  { id: "tekstur", label: "Close-up tekstur", hint: "Detail bahan, warna, tekstur dari dekat",
    prompt: "Close-up: detail tekstur, warna, bahan, dan kemasan dari dekat; narasi menjelaskan apa yang terlihat." },
  { id: "balas_komentar", label: "Balas komentar", hint: "Menjawab pertanyaan atau keraguan audiens",
    prompt: "Balas komentar: buka dengan pertanyaan atau keraguan audiens yang umum, lalu jawab dengan fakta dari knowledge base." },
  { id: "isi_paket", label: "Isi paket", hint: "Apa saja yang didapat pembeli",
    prompt: "Isi paket: perlihatkan semua yang didapat pembeli, jumlah dan ukuran sesuai data produk." },
  { id: "edukasi_bahan", label: "Edukasi bahan", hint: "Kandungan atau bahan dan manfaatnya",
    prompt: "Edukasi bahan: jelaskan kandungan atau bahan utama dan fungsinya, hanya klaim yang ada di sumber." },
];

export const HOOKS: Preset[] = [
  { id: "masalah", label: "Masalah", hint: "Buka dengan masalah yang dirasakan audiens",
    prompt: "Hook tipe masalah: kalimat pertama menyebut masalah nyata yang dirasakan audiens." },
  { id: "penasaran", label: "Rasa penasaran", hint: "Pertanyaan atau fakta yang bikin berhenti scroll",
    prompt: "Hook tipe rasa penasaran: pertanyaan atau fakta mengejutkan (dari sumber) yang membuat orang berhenti scroll." },
  { id: "hasil", label: "Hasil dulu", hint: "Tunjukkan hasil akhir di detik pertama",
    prompt: "Hook tipe hasil dulu: tunjukkan hasil akhir atau momen terbaik di detik pertama, baru jelaskan prosesnya." },
];

export const PATTERNS: Preset[] = [
  { id: "hmsc", label: "Hook → Masalah → Solusi → CTA", hint: "Pola jualan paling aman",
    prompt: "Pola potongan: scene 1 hook, lalu masalah, lalu solusi (produk), scene terakhir CTA." },
  { id: "testimoni", label: "Testimoni", hint: "Cerita pengalaman, hanya dari bukti di KB",
    prompt: "Pola potongan testimoni: sebelum, momen mencoba, sesudah, ajakan; hanya pengalaman yang ada di sumber, tanpa testimoni karangan." },
  { id: "bukti", label: "Bukti / demo", hint: "Klaim lalu langsung dibuktikan di layar",
    prompt: "Pola potongan bukti: tiap klaim langsung diikuti demonstrasi visual yang membuktikannya." },
  { id: "listicle", label: "Daftar (3 alasan / 3 tips)", hint: "Poin bernomor, mudah diikuti",
    prompt: "Pola potongan daftar: hook, lalu poin bernomor (satu poin per scene), tutup dengan CTA." },
];

/**
 * Angle khusus buku. Buku dibeli karena isinya (masalah yang diselesaikan, kalimat yang "kena"), bukan bentuk fisiknya.
 * Riset format BookTok/nonfiksi: buka dengan perasaan atau masalah, sampul menyusul; kutipan, inti bab, praktik.
 * Kutipan dan isi bab hanya dari knowledge base (Tari menolak kutipan yang tidak ada di buku).
 */
export const BOOK_STRATEGIES: Preset[] = [
  { id: "kutipan", label: "Kutipan yang menampar", hint: "Satu kalimat asli dari buku, lalu konteksnya",
    prompt: "Angle kutipan: tampilkan SATU kalimat asli dari buku (kutip persis dari knowledge base) sebagai teks layar besar, lalu jelaskan konteks dan maknanya secara singkat; sampul buku muncul setelah kutipan." },
  { id: "masalah_bab", label: "Masalah → bab jawabannya", hint: "\"Sering begini? Bab ini membahasnya\"",
    prompt: "Angle masalah ke bab: buka dengan masalah nyata pembaca, lalu tunjukkan bab atau bagian buku yang menjawabnya (sebut judul bab bila ada di sumber) dan satu inti jawabannya." },
  { id: "bab_30", label: "Satu bab dalam 30 detik", hint: "Inti satu bab, padat dan jelas",
    prompt: "Angle ringkasan bab: rangkum ide kunci satu bab saja secara padat, satu poin per scene, tanpa membocorkan seluruh isi buku." },
  { id: "mitos", label: "Mitos vs fakta", hint: "Meluruskan anggapan keliru yang dibahas buku",
    prompt: "Angle mitos vs fakta: sebut anggapan umum yang keliru, lalu luruskan dengan penjelasan dari buku; hanya fakta yang ada di sumber." },
  { id: "praktik", label: "Langsung praktik", hint: "Satu cara menerapkan isi buku hari ini",
    prompt: "Angle praktik: ambil satu ajaran dari buku dan ubah jadi langkah kecil yang bisa dicoba penonton hari ini." },
  { id: "untuk_kamu", label: "Buku ini untuk kamu kalau…", hint: "Siapa yang paling butuh buku ini",
    prompt: "Angle pembaca yang tepat: sebut 3 tanda seseorang butuh buku ini (dari tema dan isi buku), supaya penonton merasa \"ini aku banget\"." },
  { id: "intip_isi", label: "Intip isi buku", hint: "Lembar halaman dan sampul, dari foto asli",
    prompt: "Angle intip isi: visual lembar-lembar halaman, daftar isi, dan sampul buku (pakai foto asli bila ada); narasi menyebut apa yang akan didapat pembaca." },
  { id: "di_balik", label: "Cerita di balik buku", hint: "Kenapa ditulis, riset di baliknya",
    prompt: "Angle di balik buku: ceritakan alasan penulis menulis buku ini atau riset di baliknya, hanya dari informasi yang ada di sumber." },
];

export const BOOK_HOOKS: Preset[] = [
  { id: "kutipan", label: "Kutipan", hint: "Dibuka dengan kalimat asli dari buku",
    prompt: "Hook tipe kutipan: kalimat pertama adalah kutipan persis dari buku (dari knowledge base) yang paling menggugah." },
  ...HOOKS,
];

export const BOOK_PATTERNS: Preset[] = [
  { id: "kkpc", label: "Kutipan → Konteks → Pelajaran → CTA", hint: "Paling cocok untuk angle kutipan",
    prompt: "Pola potongan: scene 1 kutipan dari buku, lalu konteks, lalu pelajaran untuk penonton, scene terakhir CTA beli buku." },
  { id: "mipc", label: "Masalah → Isi bab → Cara praktik → CTA", hint: "Dari masalah ke solusi di buku",
    prompt: "Pola potongan: scene 1 masalah, lalu isi bab yang menjawab, lalu satu cara praktik, scene terakhir CTA beli buku." },
  { id: "tiga_pelajaran", label: "3 pelajaran dari buku ini", hint: "Poin bernomor, mudah disimpan",
    prompt: "Pola potongan daftar: hook, lalu 3 pelajaran dari buku (satu per scene), tutup dengan CTA beli buku." },
  PATTERNS[0],
];

/** Jenis produk menentukan daftar angle, hook, dan pola yang ditawarkan wizard. */
export const PRODUCT_TYPES = [
  { id: "barang", label: "Barang", hint: "Skincare, makanan, fashion, dan produk fisik lain" },
  { id: "buku", label: "Buku", hint: "Dijual lewat isinya: kutipan, bab, pelajaran" },
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number]["id"];
export const ANGLE_SETS: Record<ProductType, { strategies: Preset[]; hooks: Preset[]; patterns: Preset[] }> = {
  barang: { strategies: STRATEGIES, hooks: HOOKS, patterns: PATTERNS },
  buku: { strategies: BOOK_STRATEGIES, hooks: BOOK_HOOKS, patterns: BOOK_PATTERNS },
};
const productOf = (id: string | null | undefined): ProductType => (id === "buku" ? "buku" : "barang");

export const TONES = [
  { id: "santai", label: "Santai, ngobrol" },
  { id: "curhat", label: "Curhat / storytelling" },
  { id: "semangat", label: "Semangat, energik" },
  { id: "tenang", label: "Tenang, meyakinkan" },
];

const pick = <T extends { id: string }>(list: T[], id: string | null | undefined) => list.find((x) => x.id === id);

/** Rangkai pilihan wizard jadi arahan untuk agent (maks 1000 karakter, batas p_brief di RPC). */
export function composeBrief(v: { product?: string | null; productName?: string | null; strategy?: string | null; hook?: string | null; pattern?: string | null; tone?: string | null; cta?: string | null; brief?: string | null }) {
  const tone = pick(TONES, v.tone);
  const product = productOf(v.product);
  const set = ANGLE_SETS[product];
  const parts = [
    product === "buku" ? "Produk yang dijual adalah BUKU: jual lewat isinya (masalah yang dijawab, kutipan, pelajaran), bukan lewat bentuk fisiknya."
      : v.productName?.trim() ? `Produk yang dijual: ${v.productName.trim().slice(0, 60)}.` : "",
    pick(set.strategies, v.strategy)?.prompt,
    pick(set.hooks, v.hook)?.prompt,
    pick(set.patterns, v.pattern)?.prompt,
    tone ? `Gaya bicara: ${tone.label.toLowerCase()}.` : "",
    v.cta?.trim() ? `CTA penutup: "${v.cta.trim().slice(0, 120)}".` : "",
    v.brief?.trim() ? `Arahan tambahan: ${v.brief.trim()}` : "",
  ].filter(Boolean);
  return parts.join("\n").slice(0, 1000) || null;
}
