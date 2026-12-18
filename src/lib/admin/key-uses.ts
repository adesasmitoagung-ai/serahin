import type { ProviderKey } from "@/lib/secrets";

/**
 * Fungsi tiap API key di Pusat Kendali, dalam bahasa pemilik: dipakai untuk apa dan oleh karyawan AI siapa,
 * plus apa yang berhenti bila key kosong atau saldonya habis. Sumber kebenaran ada di kode yang memakai key-nya;
 * perbarui daftar ini setiap kali key mulai dipakai untuk hal baru.
 */
export type KeyUse = { uses: string[]; who: string; ifEmpty: string };

export const KEY_USES: Record<ProviderKey, KeyUse> = {
  APIMART_API_KEY: {
    uses: [
      "AI teks utama: riset topik dari knowledge base, rencana konten harian, naskah, cek QC, kit WhatsApp & follow-up, pitch media, program komunitas, penilaian lead",
      "Embedding knowledge base (agar AI bisa mencari isi dokumen tenant)",
      "Gambar konten: gambar, carousel, story, dan gambar per scene Video Studio",
      "Video AI mesin bawaan (bila tenant memakai APIMart)",
      "Analisa video referensi di Pusat Kendali",
    ],
    who: "Laras, Bima, Nadia, Arif, Sekar, Tari, Dimas, Hazna, Aiza, Citra, Wulan",
    ifEmpty: "Hampir semua kerja AI berhenti: riset, naskah, QC, gambar. Isi ulang saldo di dashboard APIMart.",
  },
  GEMINI_API_KEY: {
    uses: [
      "AI teks cadangan: dipakai otomatis bila APIMart gagal atau saldonya habis (rute gemini:… di Model & tarif, rute cadangan)",
      "Suara narator cadangan Video Studio bila key Google Text-to-Speech kosong",
    ],
    who: "Semua karyawan AI penulis (sebagai cadangan); Dimas (suara narator)",
    ifEmpty: "Tidak ada cadangan saat APIMart bermasalah; suara narator hanya dari Google Text-to-Speech.",
  },
  QWEN_API_KEY: {
    uses: [
      "Suara (Qwen-Audio-TTS): pesan suara balasan lead dan narator Video Studio, bila Workspace ID Qwen diisi (kartu Qwen di halaman ini) dan key Google Text-to-Speech kosong",
      "AI teks (model Qwen dari Alibaba Cloud), hanya bila rute qwen:… dipasang di Model bawaan, rute cadangan, atau override tenant",
    ],
    who: "Hazna (pesan suara), Video Studio (narator), karyawan AI penulis (bila rutenya dipasang)",
    ifEmpty: "Suara memakai Google Text-to-Speech atau Gemini bila ada; rute teks Qwen tidak bisa dipakai.",
  },
  GOOGLE_TTS_API_KEY: {
    uses: ["Suara narator utama Video Studio (Chirp 3: HD, Bahasa Indonesia)"],
    who: "Dimas (Video Studio)",
    ifEmpty: "Suara narator memakai Gemini (kuota terbatas) atau gagal bila keduanya kosong.",
  },
  APIFY_TOKEN: {
    uses: ["Riset konten viral TikTok dan Instagram", "Mengambil video referensi untuk Analisa video di Pusat Kendali"],
    who: "Bima (Viral Scout)",
    ifEmpty: "Riset viral TikTok/Instagram dan analisa video referensi tidak jalan.",
  },
  YOUTUBE_API_KEY: {
    uses: ["Riset YouTube Shorts yang sedang naik", "Data video YouTube untuk Analisa video di Pusat Kendali"],
    who: "Bima (Viral Scout)",
    ifEmpty: "Riset YouTube Shorts tidak jalan.",
  },
  SUPABASE_SECRET_KEY: {
    uses: ["Menyimpan permanen gambar dan video hasil render ke folder milik tenant (link provider kedaluwarsa)"],
    who: "Dimas (hasil produksi)",
    ifEmpty: "Hasil gambar/video bisa hilang saat link provider kedaluwarsa.",
  },
  SNAPGEN_API_KEY: {
    uses: ["Mesin video AI opsional dari snapgen.ai (Grok 1.5 Lite bawaan, Seedance bisa dipilih per tenant), dipakai tenant yang mesin videonya diatur ke SnapGen di halaman tenant"],
    who: "Dimas (Video Studio)",
    ifEmpty: "Tenant yang diatur ke SnapGen tidak bisa merender video; tenant lain tidak terpengaruh.",
  },
  HEYGEN_API_KEY: {
    uses: ["Video AI Twin: wajah dan suara pemilik dari rekaman master"],
    who: "Dimas (AI Twin)",
    ifEmpty: "Video AI Twin tidak bisa dibuat.",
  },
  SUMOPOD_API_KEY: {
    uses: ["AI teks cadangan, hanya bila rute sumopod:… dipasang di Model & tarif"],
    who: "Karyawan AI penulis (cadangan)",
    ifEmpty: "Tidak berpengaruh selama rute SumoPod tidak dipakai.",
  },
  OPENROUTER_API_KEY: {
    uses: ["AI teks cadangan opsi ketiga, hanya bila rute openrouter:… dipasang di Model & tarif"],
    who: "Karyawan AI penulis (cadangan)",
    ifEmpty: "Tidak berpengaruh selama rute OpenRouter tidak dipakai.",
  },
  INSTAGRAM_APP_ID: {
    uses: ["Login Instagram milik tenant (tombol Hubungkan Instagram di Jadwal) dan posting otomatis ke Instagram"],
    who: "Nathan (Distribution Manager)",
    ifEmpty: "Tombol Hubungkan Instagram tidak muncul; jadwal tetap bisa diekspor CSV dan diposting manual.",
  },
  INSTAGRAM_APP_SECRET: {
    uses: ["Menukar kode login Instagram menjadi token akses, dan memperpanjang token itu tiap 30 hari"],
    who: "Nathan (Distribution Manager)",
    ifEmpty: "Akun Instagram tenant tidak bisa dihubungkan; token yang sudah ada tetap jalan sampai kedaluwarsa.",
  },
};
