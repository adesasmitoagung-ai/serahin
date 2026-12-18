/**
 * Daftar platform untuk grup "Kanal & Publikasi" (keputusan owner 17 Des 2026: satu tempat untuk semua sosmed).
 * Satu daftar untuk semua tenant; yang beda per tenant hanya akun yang tersambung (tabel channels).
 *
 * Cara sambung "campuran": setiap platform bisa lewat jalur resmi (aplikasi milik serahin) atau lewat layanan
 * perantara. Sampai sambungan otomatis tersedia, semua platform tetap bisa dipakai lewat ekspor manual (CSV).
 * - `db`: nilai yang diterima kolom publications.platform / channels.platform hari ini. Threads dan LinkedIn
 *   belum ada di database (perlu migrasi aditif di P1), jadi tampil sebagai "Menyusul".
 */
export type PlatformId = "instagram" | "facebook" | "threads" | "tiktok" | "youtube" | "linkedin";
export type Platform = {
  id: PlatformId;
  label: string;
  /** Warna titik penanda di kalender dan antrean. */
  color: string;
  db: boolean;
  /** Sambungan otomatis yang sudah dibangun di kode (hari ini hanya Instagram). */
  auto: boolean;
  /** Rencana jalur sambung otomatis. */
  via: string;
  formats: string;
};

export const PLATFORMS: Platform[] = [
  { id: "instagram", label: "Instagram", color: "#d6249f", db: true, auto: true, via: "Jalur resmi: aplikasi Meta milik serahin", formats: "Reels, carousel, foto, story" },
  { id: "facebook", label: "Facebook", color: "#1877f2", db: true, auto: false, via: "Jalur resmi Meta atau perantara, menyusul", formats: "Video, foto, carousel" },
  { id: "threads", label: "Threads", color: "#2b2529", db: false, auto: false, via: "Jalur resmi Meta atau perantara, menyusul", formats: "Teks, foto" },
  { id: "tiktok", label: "TikTok", color: "#0f9d9a", db: true, auto: false, via: "Jalur resmi atau perantara, menyusul", formats: "Video pendek" },
  { id: "youtube", label: "YouTube", color: "#e62117", db: true, auto: false, via: "Jalur resmi atau perantara, menyusul", formats: "Shorts, video" },
  { id: "linkedin", label: "LinkedIn", color: "#0a66c2", db: false, auto: false, via: "Jalur resmi atau perantara, menyusul", formats: "Teks, foto, video" },
];

export const platformOf = (id: string): Platform | undefined => PLATFORMS.find((p) => p.id === id);
export const platformLabel = (id: string) => platformOf(id)?.label ?? id;

/**
 * Kemampuan Instagram (sama dengan seed app.skills, migrasi 000034; tabel itu hanya terbaca super-admin).
 * `route` = halaman tempat kemampuan yang sudah jalan dipakai; tanpa route = belum terhubung (tetap ditampilkan).
 */
export type ChannelSkill = { key: string; name: string; summary: string; who: string; credits: string; route?: string; draft?: boolean };

export const IG_SKILLS: ChannelSkill[] = [
  { key: "ig-viral", name: "Reels yang sedang naik", summary: "Memantau reels ramai di bidang bisnis Anda, lalu mencatat hook dan formatnya.", who: "Bima", credits: "30 kredit per scan + biaya pencarian", route: "riset" },
  { key: "ig-plan", name: "Rencana konten harian", summary: "Ide per slot (reels, carousel, story) untuk Instagram dan platform lain.", who: "Arif", credits: "sesuai pemakaian AI", route: "kanal" },
  { key: "ig-reel", name: "Naskah reels", summary: "Hook, naskah per scene, dan teks layar dari dokumen bisnis Anda.", who: "Sekar", credits: "sesuai pemakaian AI", route: "produksi/buat" },
  { key: "ig-caption", name: "Caption & hashtag", summary: "Caption Instagram dan hashtag di setiap paket konten.", who: "Sekar", credits: "termasuk paket konten", route: "ide-konten" },
  { key: "ig-carousel", name: "Carousel", summary: "Teks per slide dan gambar slide 4:5 siap unggah.", who: "Sekar, Dimas", credits: "30 kredit per gambar slide", route: "produksi" },
  { key: "ig-story", name: "Story", summary: "Gambar story 9:16; stiker interaktif dipasang manual.", who: "Sekar, Dimas", credits: "30 kredit per gambar", route: "produksi" },
  { key: "ig-publish", name: "Posting otomatis", summary: "Konten yang sudah Anda setujui tayang sendiri pada jamnya.", who: "Nathan", credits: "2 kredit per posting", route: "kanal/antrean" },
  { key: "ig-human", name: "Rapikan gaya tulisan AI", summary: "Membersihkan tanda tulisan AI sebelum tayang.", who: "Tari", credits: "1 kredit" },
  { key: "ig-reply", name: "Balas komentar", summary: "Membalas komentar; yang sensitif menunggu persetujuan.", who: "Hazna", credits: "3 kredit per komentar" },
  { key: "ig-dm", name: "DM kata kunci (lead magnet)", summary: "Pengomentar kata kunci dikirimi DM berisi tautan, lalu di-follow-up.", who: "Hazna, Aiza", credits: "3 kredit per DM" },
  { key: "ig-audit", name: "Audit mingguan", summary: "Posting mana yang berhasil, mana yang gagal, dan alasannya.", who: "Brham", credits: "35 kredit per laporan" },
  { key: "ig-repurpose", name: "Repurpose", summary: "Satu konten panjang jadi seminggu reels dan carousel.", who: "Arif, Sekar", credits: "60 kredit" },
  { key: "ig-profile", name: "Skor profil & draf bio", summary: "Penilaian profil dan usulan bio; bio diganti sendiri oleh pemilik.", who: "Arif", credits: "35 kredit", draft: true },
  { key: "ig-comment", name: "Draf komentar di akun lain", summary: "Usulan komentar untuk akun lain; dikirim sendiri oleh pemilik.", who: "Citra", credits: "3 kredit", draft: true },
];
