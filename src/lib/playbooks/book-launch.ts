import type { Playbook } from "./types";

/** Book pre-launch & launch playbook (first vertical: Fight For It). */
export const BOOK_LAUNCH: Playbook = {
  id: "book_launch",
  name: "Launch buku",
  goalLabel: "Hari launch",
  groups: [
    { id: "buku", title: "Buku & harga", why: "Dipakai di setiap caption, landing page, dan jawaban WhatsApp." },
    { id: "jual", title: "Kanal penjualan & pre-order", why: "Supaya setiap konten punya tujuan beli yang jelas dan bisa dilacak." },
    { id: "acara", title: "Acara launch di Gramedia", why: "Untuk halaman RSVP, pengingat WhatsApp, dan antrian tanda tangan." },
    { id: "pembaca", title: "Pembaca awal & bab gratis", why: "Ulasan awal adalah pemicu beli terbesar (77,9% pembeli membaca ulasan dulu)." },
    { id: "akun", title: "Akun, WhatsApp & persetujuan", why: "Agar konten bisa tayang dan chat calon pembeli langsung dibalas." },
    { id: "target", title: "Target & anggaran", why: "Menentukan volume konten, iklan, dan cara kami melaporkan hasil." },
    { id: "penulis", title: "Penulis & AI Twin", why: "Bahan media kit dan rekaman untuk video wajah + suara Bu Siwi." },
  ],
  questions: [
    // Buku
    { key: "book_title", group: "buku", label: "Judul resmi buku (dan subjudul)", type: "text", suggest: "FIGHT FOR IT", critical: true, usedBy: ["arif", "sekar", "yoga"] },
    { key: "book_price", group: "buku", label: "Harga jual normal", help: "Harga di toko & marketplace.", type: "money", placeholder: "Contoh: 98000", critical: true, due: "2026-12-14", usedBy: ["rani", "sekar"] },
    { key: "book_preorder_price", group: "buku", label: "Harga pre-order / promo launch (jika ada)", type: "money", due: "2026-12-14", usedBy: ["rani", "sekar"] },
    { key: "book_formats", group: "buku", label: "Format yang dijual", type: "multi", options: ["Buku cetak", "E-book", "Audiobook", "Edisi tanda tangan"], critical: true, due: "2026-12-14", usedBy: ["rani"] },
    { key: "book_synopsis", group: "buku", label: "Sinopsis singkat (3–5 kalimat)", help: "Dipakai di media kit dan deskripsi marketplace.", type: "textarea", critical: true, due: "2026-12-14", usedBy: ["arif", "citra"] },
    { key: "book_specs", group: "buku", label: "Spesifikasi (halaman, ukuran, penerbit, ISBN)", type: "textarea", usedBy: ["citra"] },

    // Jual
    { key: "sales_links", group: "jual", label: "Link pembelian resmi", help: "Satu link per baris: Gramedia.com, Shopee, Tokopedia, TikTok Shop, website.", type: "lines", critical: true, due: "2026-12-14", usedBy: ["yoga", "rani", "reza"] },
    { key: "preorder_open", group: "jual", label: "Apakah ada pre-order sebelum 27 Des?", type: "choice", options: ["Ya", "Tidak", "Belum diputuskan"], critical: true, due: "2026-12-13", usedBy: ["arif", "rani"] },
    { key: "preorder_bonus", group: "jual", label: "Bonus untuk pembeli awal", help: "Contoh: tanda tangan, bookmark, sesi zoom, e-book bab bonus.", type: "textarea", due: "2026-12-14", usedBy: ["sekar", "rani"] },
    { key: "preorder_until", group: "jual", label: "Pre-order ditutup tanggal", type: "date", usedBy: ["arif"] },
    { key: "stock_qty", group: "jual", label: "Stok yang tersedia untuk dijual (eksemplar)", type: "number", usedBy: ["rani", "reza"] },

    // Acara
    { key: "event_title", group: "acara", label: "Nama acara", type: "text", suggest: "Launching FIGHT FOR IT bersama A. Siwiwardhani", usedBy: ["sekar", "wulan"] },
    { key: "event_branch", group: "acara", label: "Cabang Gramedia", type: "text", placeholder: "Contoh: Gramedia Grand Indonesia", critical: true, due: "2026-12-13", usedBy: ["wulan", "yoga"] },
    { key: "event_address", group: "acara", label: "Alamat / lantai / area acara", type: "text", usedBy: ["wulan"] },
    { key: "event_date", group: "acara", label: "Tanggal acara", type: "date", suggest: "2026-12-27", critical: true, usedBy: ["wulan", "arif"] },
    { key: "event_time", group: "acara", label: "Jam mulai – selesai", type: "text", placeholder: "13.00–16.00 WIB", critical: true, due: "2026-12-13", usedBy: ["wulan", "fajar"] },
    { key: "event_capacity", group: "acara", label: "Kapasitas tamu", help: "Halaman RSVP otomatis ditutup saat penuh.", type: "number", critical: true, due: "2026-12-14", usedBy: ["wulan"] },
    { key: "event_stock", group: "acara", label: "Stok buku di lokasi (eksemplar)", type: "number", due: "2026-12-16", usedBy: ["wulan", "rani"] },
    { key: "event_program", group: "acara", label: "Susunan acara", help: "Talkshow, tanya jawab, tanda tangan, foto bersama…", type: "textarea", due: "2026-12-16", usedBy: ["sekar", "wulan"] },
    { key: "event_bonus", group: "acara", label: "Bonus khusus di lokasi", type: "text", usedBy: ["sekar"] },
    { key: "event_pic", group: "acara", label: "PIC acara dari tim & nomor HP", type: "text", due: "2026-12-16", usedBy: ["wulan", "fajar"] },

    // Pembaca awal
    { key: "arc_copies", group: "pembaca", label: "Jumlah eksemplar untuk pembaca awal (ARC)", help: "Disarankan 20–50 untuk ulasan sebelum launch.", type: "number", suggest: "30", critical: true, due: "2026-12-14", usedBy: ["citra", "fajar"] },
    { key: "arc_format", group: "pembaca", label: "Format kiriman pembaca awal", type: "choice", options: ["PDF (bab pilihan)", "Buku cetak", "Keduanya"], due: "2026-12-14", usedBy: ["citra"] },
    { key: "free_chapter", group: "pembaca", label: "Bab yang boleh dibagikan gratis", help: "Untuk lead magnet di WhatsApp & landing page.", type: "text", critical: true, due: "2026-12-13", usedBy: ["sekar", "rani", "wulan"] },
    { key: "soft_copy", group: "pembaca", label: "Soft copy naskah sudah diunggah di menu Knowledge base?", type: "choice", options: ["Sudah", "Akan dikirim", "Belum bisa"], critical: true, due: "2026-12-13", usedBy: ["laras", "arif", "sekar"] },

    // Akun
    { key: "wa_number", group: "akun", label: "Nomor WhatsApp Business untuk pembeli", type: "phone", placeholder: "08xx / 628xx", critical: true, due: "2026-12-16", usedBy: ["rani", "fajar"] },
    { key: "accounts", group: "akun", label: "Akun media sosial yang dipakai", help: "Satu per baris: Instagram, TikTok, Facebook, YouTube (username).", type: "lines", critical: true, due: "2026-12-14", usedBy: ["yoga", "reza"] },
    { key: "meta_ads_access", group: "akun", label: "Akses Meta Business / iklan", type: "choice", options: ["Sudah ada, siap dibagikan", "Ada, perlu dibantu", "Belum punya"], due: "2026-12-16", usedBy: ["reza"] },
    { key: "content_approver", group: "akun", label: "Siapa yang menyetujui konten sebelum tayang?", help: "Nama, peran, dan berapa cepat bisa merespons.", type: "text", critical: true, due: "2026-12-13", usedBy: ["tari", "yoga"] },
    { key: "no_go_topics", group: "akun", label: "Hal yang tidak boleh dibahas / ditampilkan", type: "textarea", usedBy: ["tari", "sekar"] },

    // Target
    { key: "sales_target", group: "target", label: "Target penjualan sampai 31 Jan 2027 (eksemplar)", type: "number", critical: true, due: "2026-12-16", usedBy: ["reza", "arif"] },
    { key: "ad_budget", group: "target", label: "Anggaran iklan per bulan", help: "Di luar biaya layanan. Bisa 0 jika organik saja.", type: "money", due: "2026-12-16", usedBy: ["reza"] },
    { key: "event_target", group: "target", label: "Target tamu yang datang ke acara", type: "number", usedBy: ["wulan", "reza"] },

    // Penulis
    { key: "author_bio", group: "penulis", label: "Bio penulis (versi singkat untuk media)", type: "textarea", critical: true, due: "2026-12-14", usedBy: ["citra"] },
    { key: "author_story", group: "penulis", label: "Kisah di balik buku ini (kenapa ditulis)", help: "Bahan konten cerita paling kuat untuk awareness.", type: "textarea", due: "2026-12-14", usedBy: ["arif", "sekar"] },
    { key: "twin_recording", group: "penulis", label: "Jadwal rekaman AI Twin (wajah + suara)", help: "±20 menit, ruangan tenang, cahaya depan.", type: "date", critical: true, due: "2026-12-15", usedBy: ["twin", "dimas"] },
    { key: "press_contact", group: "penulis", label: "Kontak untuk media & kerja sama", type: "text", usedBy: ["citra"] },
  ],
  steps: [
    { key: "h14_answers", day: -14, title: "Lengkapi pertanyaan untuk tim", detail: "Harga, link beli, cabang Gramedia, nomor WA, approver.", owner: "tim" },
    { key: "h14_teaser", day: -14, title: "Teaser pertama tayang", detail: "Video cerita penulis + pengumuman tanggal launch.", owner: "ai", agent: "yoga" },
    { key: "h13_kb", day: -13, title: "Naskah masuk ke Knowledge base", detail: "Tim riset menyusun topik konten dari isi buku.", owner: "bersama", agent: "laras" },
    { key: "h12_rsvp", day: -12, title: "Halaman RSVP acara dibuka", detail: "Link + QR dibagikan di bio, Stories, dan WA.", owner: "ai", agent: "wulan" },
    { key: "h12_preorder", day: -12, title: "Pre-order dibuka", detail: "Bonus pembeli awal diumumkan di semua kanal.", owner: "bersama", agent: "rani" },
    { key: "h11_arc", day: -11, title: "Kirim bab ke pembaca awal", detail: "Daftar pembaca awal diundang, tenggat ulasan H-3.", owner: "bersama", agent: "citra" },
    { key: "h10_twin", day: -10, title: "Rekaman AI Twin", detail: "Wajah + suara Bu Siwi untuk video harian.", owner: "tim", agent: "twin" },
    { key: "h9_mediakit", day: -9, title: "Media kit dikirim ke media & komunitas", detail: "Siaran pers + undangan liputan acara.", owner: "ai", agent: "citra" },
    { key: "h7_freechapter", day: -7, title: "Bab gratis via WhatsApp", detail: "Lead magnet: ketik GRATIS untuk dapat bab pilihan.", owner: "ai", agent: "rani" },
    { key: "h5_hari_ibu", day: -5, title: "Konten Hari Ibu (22 Des)", detail: "Cerita perjuangan perempuan, kaitkan dengan buku.", owner: "ai", agent: "arif" },
    { key: "h3_reviews", day: -3, title: "Ulasan pembaca awal ditayangkan", detail: "Kutipan ulasan jadi konten bukti sosial.", owner: "ai", agent: "fajar" },
    { key: "h2_reminder", day: -2, title: "Pengingat RSVP lewat WhatsApp", detail: "Lokasi, jam, bonus di tempat.", owner: "ai", agent: "fajar" },
    { key: "h1_rehearsal", day: -1, title: "Gladi & cek stok di lokasi", detail: "Stok buku, meja tanda tangan, QR di standing banner.", owner: "tim" },
    { key: "h0_live", day: 0, title: "Hari launch: liputan langsung", detail: "Stories tiap jam, antrian tanda tangan, scan QR daftar WA.", owner: "bersama", agent: "yoga" },
    { key: "h1_highlight", day: 1, title: "Video highlight acara", detail: "Momen terbaik + terima kasih ke tamu.", owner: "ai", agent: "dimas" },
    { key: "h2_followup", day: 2, title: "Follow-up tamu & minta ulasan", detail: "Pesan WA ke tamu, ajak ulas di marketplace.", owner: "ai", agent: "fajar" },
    { key: "h5_new_year", day: 5, title: "Kampanye resolusi tahun baru", detail: "Buku sebagai hadiah awal tahun.", owner: "ai", agent: "arif" },
    { key: "h7_report", day: 7, title: "Laporan minggu pertama", detail: "Penjualan per kanal, konten terbaik, langkah berikut.", owner: "ai", agent: "reza" },
  ],
  moments: [
    { date: "2026-12-22", label: "Hari Ibu", idea: "Cerita perempuan yang berjuang" },
    { date: "2026-12-25", label: "Natal", idea: "Buku sebagai hadiah bermakna" },
    { date: "2026-12-27", label: "Launch di Gramedia", idea: "Liputan langsung + tanda tangan" },
    { date: "2026-12-31", label: "Malam tahun baru", idea: "Refleksi: perjuangan apa yang kamu menangkan tahun ini?" },
    { date: "2027-01-01", label: "Tahun baru", idea: "Resolusi: mulai berjuang untuk hal yang penting" },
  ],
  phases: [
    { title: "Fondasi & pra-launch", when: "Sekarang sampai hari launch", until: -1,
      items: ["Isi buku dipelajari tim (knowledge base)", "Rekaman master untuk AI Twin", "Profil sosial media & landing page", "Teaser dan kampanye awareness", "Outreach media & creator"] },
    { title: "Launch & perkenalan", when: "Minggu launch", until: 7,
      items: ["Trailer buku & pengumuman launch", "Interview & podcast penulis", "Review dari creator", "Diskusi buku & aktivasi komunitas", "Kampanye konversi"] },
    { title: "Pertumbuhan berkelanjutan", when: "Bulan 3–6", until: null,
      items: ["Distribusi konten konsisten", "Testimoni pembaca", "Iklan retargeting", "Book talk & kemitraan komunitas", "Evaluasi bulanan"] },
  ],
  value: {
    equals: "5+ orang", equalsDetail: "riset, penulis naskah, editor video, admin sosial media, admin WhatsApp, PR, analis iklan",
    clientTime: "±30 menit/minggu", clientTimeDetail: "menyetujui naskah, plus satu sesi rekaman master dan live atau interview bila ada",
  },
};
