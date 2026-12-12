/**
 * Content for the public landing page.
 * Prices are proposals only (not final). Keep every public price in PRICING so it can be changed in one place.
 */

export type Employee = {
  id: string;
  name: string;
  role: string;
  color: string;
  does: string;
  inside: string;
  status?: "free" | "waitlist";
};

/** Free entry point: every new workspace gets this consultant first. */
export const CONSULTANT: Employee = {
  id: "konsultan",
  name: "Konsultan Rekrutmen AI",
  role: "Gratis untuk setiap bisnis",
  color: "#d99a00",
  does: "Menanyakan bisnis, tim, dan masalah terbesar Anda, lalu menyusun tim AI yang cocok, hitungan hemat biaya, dan urutan rekrut 90 hari.",
  inside: "Paket tim per industri, kalkulator hemat, roadmap 3 bulan",
  status: "free",
};

/** Core catalog (draft "Draf katalog awal karyawan AI serahin.ai", 12 Des). */
export const CORE: Employee[] = [
  {
    id: "hazna", name: "Hazna", role: "CS & WhatsApp Closer", color: "#2b8a3e",
    does: "Membaca chat calon pembeli, memberi tahap Cold, Warm, Hot, Customer, dan menyiapkan balasan closing.",
    inside: "Kit balasan, klasifikasi lead, jawaban dari pengetahuan bisnis Anda",
  },
  {
    id: "aiza", name: "Aiza", role: "Follow-up & Reaktivasi", color: "#e67700",
    does: "Menghubungi lagi calon pembeli yang diam, menyapa kontak lama, dan meminta ulasan setelah pembelian.",
    inside: "Urutan follow-up, permintaan ulasan, sapaan kontak lama",
  },
  {
    id: "arif", name: "Arif", role: "Strategi & Riset Konten", color: "#0f766e",
    does: "Mencari topik yang dicari calon pembeli, memantau format yang sedang naik, dan menyusun rencana konten harian.",
    inside: "Riset topik, pantauan tren, ide dari chat pelanggan",
  },
  {
    id: "sekar", name: "Sekar", role: "Penulis Konten", color: "#d9480f",
    does: "Menulis hook, naskah, dan caption untuk tiap platform dengan gaya bicara Anda, lalu dicek kualitasnya sebelum sampai ke Anda.",
    inside: "Naskah, caption, cek fakta dan klaim berlebihan",
  },
  {
    id: "dimas", name: "Dimas", role: "Video AI Twin", color: "#c2255c",
    does: "Membuat video dengan wajah dan suara Anda (AI Twin) atau mengedit rekaman asli, lalu menjadwalkan tayangnya.",
    inside: "Produksi video berlabel AI, subtitle, jadwal tayang",
  },
  {
    id: "landing", name: "Karyawan Landing Page", role: "Halaman jualan per produk", color: "#c2186f",
    does: "Membuat halaman jualan untuk tiap produk atau kampanye, menyambung dari konten dan iklan ke WhatsApp atau checkout.",
    inside: "Halaman konversi, tombol WhatsApp, Meta Pixel dan pelacakan per posting",
  },
  // Nama peran sementara; disamakan dengan draf katalog karyawan AI nanti.
  {
    id: "meta-ads", name: "Karyawan Meta Ads", role: "Spesialis Meta Ads", color: "#1c7ed6",
    does: "Menyusun, menjalankan, dan mengoptimasi iklan Facebook dan Instagram, lalu melaporkan hasilnya. Setiap perubahan budget menunggu persetujuan Anda.",
    inside: "Struktur kampanye, uji materi iklan, optimasi rutin, laporan berkala",
  },
  {
    id: "google-ads", name: "Karyawan Google Ads", role: "Spesialis Google Ads", color: "#5f3dc4",
    does: "Menyusun, menjalankan, dan mengoptimasi iklan Google (Search, Performance Max, Display), lalu melaporkan hasilnya. Setiap perubahan budget menunggu persetujuan Anda.",
    inside: "Riset kata kunci, struktur kampanye, optimasi rutin, laporan berkala",
  },
];

export const WAITLIST: Employee[] = [
  {
    id: "brham", name: "Brham", role: "Ads & Insight Analyst", color: "#495057",
    does: "Membaca hasil konten dan iklan Meta, TikTok, dan Google, lalu memberi rekomendasi mingguan.",
    inside: "Laporan iklan dan konten mingguan", status: "waitlist",
  },
  {
    id: "web", name: "Karyawan Web & SEO", role: "Website & artikel", color: "#3a86c8",
    does: "Merapikan website jasa dan menerbitkan artikel SEO secara rutin untuk traffic organik jangka panjang.",
    inside: "Struktur website, artikel terjadwal", status: "waitlist",
  },
];

export const ALL_EMPLOYEES = [CONSULTANT, ...CORE, ...WAITLIST];
export const byId = (id: string) => ALL_EMPLOYEES.find((e) => e.id === id);

/** Proposal prices from the earlier landing mockup. NOT final: change here only. */
export const PRICING = {
  startFromPerMonth: "Rp299rb",
};

export const PRODUCT_CATEGORIES = [
  "Kesehatan", "Kecantikan & skincare", "Fashion", "Makanan & minuman",
  "Rumah tangga", "Ibu & anak", "Hobi & otomotif", "Lainnya",
];

export type Path = "fisik" | "digital" | "baru";

export const PROBLEMS = [
  { id: "chat", label: "Chat calon pembeli lambat dibalas", adds: ["hazna"] },
  { id: "followup", label: "Calon pembeli tidak di-follow-up", adds: ["aiza", "hazna"] },
  { id: "konten", label: "Konten tidak konsisten tayang", adds: ["arif", "sekar"] },
  { id: "video", label: "Tidak sempat bikin video", adds: ["dimas", "sekar"] },
  { id: "halaman", label: "Belum punya halaman jualan", adds: ["landing"] },
  { id: "iklan", label: "Iklan Meta atau Google tidak terurus", adds: ["meta-ads", "google-ads"] },
  { id: "bingung", label: "Belum tahu, mau dibantu memetakan", adds: [] as string[] },
];

/** Base team per quiz path. Order = suggested hiring order. */
export const PATH_TEAMS: Record<Path, { title: string; team: string[]; note: string }> = {
  fisik: {
    title: "Produk fisik",
    team: ["hazna", "aiza", "sekar", "landing"],
    note: "Mulai dari yang paling dekat ke uang: chat dibalas cepat dan calon pembeli tidak hilang, lalu konten dan halaman jualan.",
  },
  digital: {
    title: "Produk digital",
    team: ["arif", "sekar", "landing", "hazna"],
    note: "Produk digital hidup dari konten: riset dan naskah lebih dulu, lalu halaman jualan dan closing di WhatsApp.",
  },
  baru: {
    title: "Belum punya produk",
    team: ["arif", "sekar", "dimas", "landing", "hazna"],
    note: "Tim AI membantu dari nol: riset niche dan produk, membuat dan memposting konten, menjual lewat halaman dan WhatsApp, lalu menganalisa hasilnya.",
  },
};

export const FAQ: [string, string][] = [
  ["Apakah karyawan AI menggantikan tim saya?", "Tidak harus. Karyawan AI mengambil pekerjaan berulang seperti riset, draf konten, balasan FAQ, dan follow-up, sehingga tim Anda fokus ke keputusan dan hubungan dengan pelanggan."],
  ["Apa itu Konsultan Rekrutmen AI?", "Karyawan pertama yang gratis di setiap workspace. Ia menanyakan bisnis dan masalah Anda, lalu menyarankan tim AI yang cocok, menghitung perkiraan hemat biaya dari angka Anda sendiri, dan menyusun urutan rekrut 3 bulan."],
  ["Berapa harga karyawan AI?", "Harga dihitung per karyawan per bulan dan tergantung tim yang Anda pilih. Hasil kuis dan konsultasi memberi angka yang pas untuk bisnis Anda. Untuk kebutuhan besar atau custom, bicara langsung dengan founder."],
  ["Bagaimana kalau AI salah menjawab pelanggan?", "Di awal semua hasil menunggu persetujuan Anda. Setiap naskah dicek fakta dan nadanya lebih dulu. Otomatisasi dilonggarkan bertahap hanya untuk hal yang sudah terbukti aman."],
  ["Berapa lama sampai bisa dipakai?", "Satu karyawan bisa mulai bekerja setelah materi bisnis diunggah. Tim dengan AI Twin butuh waktu tambahan untuk rekaman dan pelatihan."],
  ["Apakah video AI Twin aman dan legal?", "AI Twin dibuat dari rekaman dan izin pemilik wajah. Setiap video diberi label AI sesuai aturan platform, dan cerita personal tetap memakai rekaman asli."],
  ["Bisa berhenti kapan saja?", "Bisa. Paket bulanan tanpa kontrak panjang, dan data Anda bisa diekspor kapan pun."],
];

export const HEADLINES = {
  gabungan: {
    h1: "Berhenti merakit 5 tools AI sendiri. Serahkan ke tim AI yang kerja sampai order masuk.",
    sub: "Riset, konten, video, halaman jualan, balas chat, sampai follow-up dikerjakan satu tim karyawan AI yang saling serah terima. Tanpa ribet urusan SDM, Anda tinggal setujui hasilnya.",
  },
  ai: {
    h1: "Mau pakai AI untuk bisnis, tapi bingung mulai dari mana?",
    sub: "Jawab 3 pertanyaan, dan Konsultan Rekrutmen AI kami menyusun tim karyawan AI yang pas untuk bisnis Anda: riset, konten, jualan, sampai follow-up. Gratis.",
  },
  sdm: {
    h1: "Tim kurang, biaya SDM terus naik. Rekrut karyawan AI saja.",
    sub: "Karyawan AI yang riset, bikin konten, membalas chat, dan follow-up calon pembeli, tanpa rekrutmen, BPJS, atau resign mendadak. Hitung hematnya dari gaji tim Anda sendiri.",
  },
} as const;

export type HeadlineVariant = keyof typeof HEADLINES;

/** WhatsApp link for the business number, set via NEXT_PUBLIC_WA_NUMBER (e.g. 62812...). */
export function waLink(text: string): string {
  const num = (process.env.NEXT_PUBLIC_WA_NUMBER ?? "").replace(/\D/g, "");
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : "#konsultasi";
}

/**
 * TODO(wajib sebelum merge ke main): ganti dengan testimoni klien asli yang sudah memberi izin.
 * Semua di bawah ini CONTOH REKAAN untuk mockup. Nama dan bisnisnya tidak nyata.
 * Bagian ini juga disembunyikan otomatis di production (lihat SHOW_SAMPLE_TESTIMONIALS).
 */
export const SAMPLE_TESTIMONIALS: { quote: string; name: string; business: string; color: string }[] = [
  { quote: "Dulu saya pakai beberapa aplikasi AI terpisah dan tetap harus menyambungkan semuanya sendiri. Sekarang tinggal cek kotak persetujuan tiap pagi.", name: "Rina (contoh)", business: "Toko skincare online", color: "#c2186f" },
  { quote: "Chat yang masuk malam hari sudah ada draf balasannya waktu saya buka HP. Saya cukup setujui atau koreksi sedikit.", name: "Dodi (contoh)", business: "Kelas online desain", color: "#0f766e" },
  { quote: "Yang paling membantu justru konsultan di awal. Saya jadi tahu harus rekrut karyawan AI yang mana dulu.", name: "Maya (contoh)", business: "Katering rumahan", color: "#e67700" },
  { quote: "Saya belum punya produk waktu mulai. Tim AI membantu riset niche sampai halaman jualan pertama saya jadi.", name: "Fajar (contoh)", business: "Baru mulai jualan online", color: "#3a86c8" },
];

/** Sample testimonials never render on the production deployment. */
export const SHOW_SAMPLE_TESTIMONIALS = process.env.VERCEL_ENV !== "production";
