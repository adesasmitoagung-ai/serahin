/**
 * Kemampuan "Karyawan AI Instagram" untuk tampilan tenant. Sama dengan seed app.skills (migrasi 000034);
 * tabel itu hanya terbaca super-admin, jadi daftar tampilannya ada di sini. `route` = halaman tempat kemampuan
 * yang sudah jalan dipakai; tanpa route = belum terhubung (ditampilkan, tidak disembunyikan).
 */
export type IgSkill = { key: string; name: string; summary: string; who: string; credits: string; tahap: 1 | 2; route?: string; draft?: boolean };

export const IG_SKILLS: IgSkill[] = [
  { key: "ig-viral", name: "Reels yang sedang naik", summary: "Memantau reels dan video ramai di bidang bisnis Anda, lalu mencatat hook dan formatnya.", who: "Bima", credits: "30 kredit per scan + biaya pencarian", tahap: 1, route: "riset" },
  { key: "ig-plan", name: "Rencana konten harian", summary: "Ide per slot (reels, carousel, story) untuk Instagram dan platform lain. Rencana mingguan khusus Instagram menyusul.", who: "Arif", credits: "kredit sesuai pemakaian AI", tahap: 1, route: "rencana" },
  { key: "ig-reel", name: "Naskah reels", summary: "Hook, naskah per scene, dan teks layar dari dokumen bisnis Anda.", who: "Sekar", credits: "kredit sesuai pemakaian AI", tahap: 1, route: "produksi/buat" },
  { key: "ig-caption", name: "Caption & hashtag", summary: "Caption Instagram dan hashtag di setiap paket konten.", who: "Sekar", credits: "termasuk paket konten", tahap: 1, route: "ide-konten" },
  { key: "ig-carousel", name: "Carousel", summary: "Teks per slide dan gambar slide 4:5 siap unggah, dibuat dari rencana konten.", who: "Sekar, Dimas", credits: "30 kredit per gambar slide", tahap: 1, route: "produksi" },
  { key: "ig-story", name: "Story", summary: "Gambar story 9:16 dari rencana konten; stiker interaktif dipasang manual.", who: "Sekar, Dimas", credits: "30 kredit per gambar", tahap: 1, route: "produksi" },
  { key: "ig-publish", name: "Posting otomatis", summary: "Foto, reels, carousel, dan story yang sudah Anda setujui tayang sendiri pada jamnya.", who: "Nathan", credits: "2 kredit per posting", tahap: 1, route: "jadwal" },
  { key: "ig-human", name: "Rapikan gaya tulisan AI", summary: "Membersihkan tanda tulisan AI sebelum tayang.", who: "Tari", credits: "1 kredit", tahap: 1 },
  { key: "ig-reply", name: "Balas komentar", summary: "Membalas komentar di akun Anda; yang sensitif menunggu persetujuan.", who: "Hazna", credits: "3 kredit per komentar", tahap: 2 },
  { key: "ig-dm", name: "DM kata kunci (lead magnet)", summary: "Pengomentar kata kunci dikirimi DM berisi tautan, lalu di-follow-up.", who: "Hazna, Aiza", credits: "3 kredit per DM", tahap: 2 },
  { key: "ig-audit", name: "Audit mingguan", summary: "Posting mana yang berhasil, mana yang gagal, dan alasannya.", who: "Brham", credits: "35 kredit per laporan", tahap: 2 },
  { key: "ig-repurpose", name: "Repurpose", summary: "Satu konten panjang jadi seminggu reels dan carousel.", who: "Arif, Sekar", credits: "60 kredit", tahap: 2 },
  { key: "ig-profile", name: "Skor profil & draf bio", summary: "Penilaian profil dan usulan bio; bio diganti sendiri oleh pemilik.", who: "Arif", credits: "35 kredit", tahap: 2, draft: true },
  { key: "ig-comment", name: "Draf komentar di akun lain", summary: "Usulan komentar untuk akun lain; dikirim sendiri oleh pemilik.", who: "Citra", credits: "3 kredit", tahap: 2, draft: true },
];
