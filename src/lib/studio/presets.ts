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

export const TONES = [
  { id: "santai", label: "Santai, ngobrol" },
  { id: "curhat", label: "Curhat / storytelling" },
  { id: "semangat", label: "Semangat, energik" },
  { id: "tenang", label: "Tenang, meyakinkan" },
];

const pick = <T extends { id: string }>(list: T[], id: string | null | undefined) => list.find((x) => x.id === id);

/** Rangkai pilihan wizard jadi arahan untuk agent (maks 1000 karakter, batas p_brief di RPC). */
export function composeBrief(v: { strategy?: string | null; hook?: string | null; pattern?: string | null; tone?: string | null; cta?: string | null; brief?: string | null }) {
  const tone = pick(TONES, v.tone);
  const parts = [
    pick(STRATEGIES, v.strategy)?.prompt,
    pick(HOOKS, v.hook)?.prompt,
    pick(PATTERNS, v.pattern)?.prompt,
    tone ? `Gaya bicara: ${tone.label.toLowerCase()}.` : "",
    v.cta?.trim() ? `CTA penutup: "${v.cta.trim().slice(0, 120)}".` : "",
    v.brief?.trim() ? `Arahan tambahan: ${v.brief.trim()}` : "",
  ].filter(Boolean);
  return parts.join("\n").slice(0, 1000) || null;
}
