/**
 * Katalog tenaga kerja AI serahin.ai: SATU sumber kebenaran untuk setiap karyawan AI di platform.
 *
 * - Satu definisi karyawan berlaku untuk semua tenant. Yang berbeda per tenant hanya konfigurasi
 *   (KB, suara & aturan, channel, offer, approval) dan siapa yang sudah direkrut (tabel tenant_employees).
 * - Zero-overlap: setiap agent di registry dan setiap job kind punya tepat satu pemilik.
 *   Dicek otomatis oleh `npm run check:workforce` (juga di CI).
 * - Setiap karyawan punya definisi agent Claude Code di `.claude/agents/<id>.md` untuk pengembangan fiturnya.
 *
 * File ini murni data (tanpa server-only) supaya bisa dipakai di server, UI, landing, dan skrip.
 */

export type TeamId = "closing" | "konten" | "growth";

/** division = nama divisi yang tampil di Pusat Kendali (lebih jelas untuk apa); name = nama tim di sisi klien. */
export type Team = { id: TeamId; name: string; division: string; mission: string };

export const TEAMS: Team[] = [
  { id: "closing", name: "Tim Closing", division: "Penjualan & Layanan Pelanggan", mission: "Mengubah chat calon pembeli menjadi order, lalu menjaga pembeli kembali dan memberi ulasan." },
  { id: "konten", name: "Tim Konten", division: "Konten & Produksi", mission: "Riset, rencana, naskah, video, dan jadwal tayang konten multi-platform dengan suara pemilik bisnis." },
  { id: "growth", name: "Tim Growth", division: "Growth, Iklan & Traffic", mission: "Mendatangkan perhatian dan traffic baru: iklan berbayar, halaman jualan, SEO, media, komunitas, dan analisis hasil." },
];

/** live = handler & UI sudah jalan; beta = sebagian jalan; soon = belum dibangun (waitlist). */
export type EmployeeStatus = "live" | "beta" | "soon";

export type Employee = {
  /** id stabil, huruf kecil. Sama dengan nama file `.claude/agents/<id>.md`. */
  id: string;
  /** Nama persona yang dilihat klien. */
  name: string;
  role: string;
  /** null = pintu masuk platform (bukan bagian tim mana pun). */
  team: TeamId | null;
  color: string;
  status: EmployeeStatus;
  /** Jobdesk satu kalimat (bahasa klien). */
  job: string;
  /** Agent LLM di src/lib/agents/registry.ts yang menjadi milik karyawan ini. */
  agents: string[];
  /** Job kind di src/lib/jobs yang menjadi milik karyawan ini. */
  jobs: string[];
  /** Karyawan yang menyerahkan input ke karyawan ini / yang menerima hasilnya (strict handoff). */
  receivesFrom: string[];
  handsTo: string[];
  /** Integrasi eksternal yang dibutuhkan agar bekerja penuh. */
  integrations: string[];
  /** id lama di src/lib/team.ts & kolom agent_outputs.agent (data yang sudah tersimpan memakai id ini). */
  legacyId?: string;
};

export const EMPLOYEES: Employee[] = [
  // ------------------------------------------------------------------ pintu masuk
  { id: "reyhan", name: "Reyhan", role: "Konsultan Rekrutmen AI", team: null, color: "#d99a00", status: "soon",
    job: "Menanyakan bisnis dan masalah klien, lalu menyusun tim AI yang cocok, hitungan hemat biaya, dan urutan rekrut 90 hari.",
    agents: [], jobs: [], receivesFrom: [], handsTo: ["hazna", "arif", "sekar", "dimas", "wildan", "bayu", "galih"], integrations: [] },

  // ------------------------------------------------------------------ Tim Closing
  { id: "nadia", name: "Nadia", role: "Perangkum Chat Pelanggan", team: "closing", color: "#8a63d2", status: "live",
    job: "Merangkum pertanyaan, keberatan, dan bahasa asli calon pembeli dari DM/WhatsApp. Data pribadi selalu dihapus.",
    agents: ["conversation_miner"], jobs: ["conversation_miner"], receivesFrom: [], handsTo: ["hazna", "aiza", "arif"], integrations: ["WhatsApp Cloud API (rencana)", "Instagram DM (rencana)"] },
  { id: "hazna", name: "Hazna", role: "Admin WhatsApp & Closing", team: "closing", color: "#2b8a3e", status: "live", legacyId: "rani",
    job: "Membaca chat calon pembeli, menandai seberapa siap mereka membeli, dan menyiapkan balasan sampai closing.",
    agents: ["closer", "lead_scorer"], jobs: ["wa_kit", "lead_classify", "lead_voice"], receivesFrom: ["nadia"], handsTo: ["aiza"], integrations: ["WhatsApp Cloud API (rencana)", "Instagram DM (rencana)", "Qwen TTS (Alibaba Cloud)"] },
  { id: "aiza", name: "Aiza", role: "Follow-up Pembeli", team: "closing", color: "#e67700", status: "live", legacyId: "fajar",
    job: "Mengejar calon pembeli yang diam, menyapa kontak lama, dan meminta ulasan setelah pembelian, tanpa spam.",
    agents: ["follow_up"], jobs: ["follow_up_kit"], receivesFrom: ["hazna", "nadia"], handsTo: [], integrations: ["WhatsApp Cloud API (template, rencana)"] },

  // ------------------------------------------------------------------ Tim Konten
  { id: "laras", name: "Laras", role: "Peneliti Topik Konten", team: "konten", color: "#2f9e8f", status: "live",
    job: "Membaca dokumen bisnis Anda (katalog, FAQ, naskah) dan menemukan topik serta kutipan kuat yang dicari audiens.",
    agents: ["book_researcher"], jobs: ["book_research"], receivesFrom: [], handsTo: ["arif"], integrations: [] },
  { id: "bima", name: "Bima", role: "Pemantau Tren Viral", team: "konten", color: "#3a86c8", status: "live",
    job: "Memantau Reels, TikTok, dan Shorts yang sedang naik di bidang bisnis Anda, lalu mengambil formatnya (bukan menyalin videonya).",
    agents: ["viral_scout"], jobs: ["viral_scout", "research_harvest"], receivesFrom: [], handsTo: ["arif"], integrations: ["Apify", "YouTube Data API"] },
  { id: "arif", name: "Arif", role: "Perencana Konten", team: "konten", color: "#0f766e", status: "live",
    job: "Menyusun rencana konten harian per slot dan platform dari sinyal Laras, Bima, dan Nadia.",
    agents: ["strategist", "studio_strategist", "content_strategy", "content_discovery"], jobs: ["plan_day", "studio_angles", "content_package", "content_discover"], receivesFrom: ["laras", "bima", "nadia"], handsTo: ["sekar"], integrations: [] },
  { id: "sekar", name: "Sekar", role: "Penulis Naskah", team: "konten", color: "#d9480f", status: "live",
    job: "Menulis hook, naskah, teks layar, dan caption per platform dengan gaya bicara pemilik bisnis.",
    agents: ["scriptwriter", "scene_writer", "content_script"], jobs: ["write_script", "write_scenes"], receivesFrom: ["arif"], handsTo: ["tari"], integrations: [] },
  { id: "tari", name: "Tari", role: "Pemeriksa Mutu & Klaim", team: "konten", color: "#5c7cfa", status: "live",
    job: "Memastikan kutipan akurat dan naskah patuh Aturan klaim Anda serta bebas data pribadi, sebelum sampai ke Anda.",
    agents: ["qc"], jobs: ["qc"], receivesFrom: ["sekar"], handsTo: ["dimas"], integrations: [] },
  { id: "dimas", name: "Dimas", role: "Pembuat Video", team: "konten", color: "#c2255c", status: "live",
    job: "Membuat video AI Twin (wajah & suara pemilik, berlabel AI) atau mengolah rekaman asli dari naskah yang sudah disetujui.",
    agents: [], jobs: ["produce", "video_poll", "render_visuals", "media_poll", "render_scene", "compose_video", "library_image"], receivesFrom: ["tari"], handsTo: ["nathan"], integrations: ["HeyGen API v3", "Generator gambar (APIMart)", "Video AI Veo 3.1 Lite (APIMart)", "Google Cloud Text-to-Speech (Chirp 3: HD)", "ffmpeg"] },
  { id: "nathan", name: "Nathan", role: "Pengatur Jadwal Tayang", team: "konten", color: "#1098ad", status: "live", legacyId: "yoga",
    job: "Menyiapkan caption per platform, jam tayang terbaik, dan kode atribusi untuk setiap posting.",
    agents: [], jobs: ["build_publications", "ig_publish"], receivesFrom: ["dimas"], handsTo: ["brham"], integrations: ["Export CSV scheduler", "Instagram API (Instagram Login, beta)", "YouTube Data API (rencana)", "TikTok API (rencana)"] },

  // ------------------------------------------------------------------ Tim Growth
  { id: "citra", name: "Citra", role: "Penghubung Media & Kreator", team: "growth", color: "#ae3ec9", status: "live",
    job: "Menyusun pitch personal ke media, podcast, dan creator, lalu menindaklanjutinya.",
    agents: ["outreach"], jobs: ["outreach_kit"], receivesFrom: ["laras"], handsTo: [], integrations: [] },
  { id: "wulan", name: "Wulan", role: "Pengelola Komunitas", team: "growth", color: "#f76707", status: "live",
    job: "Merancang program komunitas (diskusi, live Q&A, acara) dari dokumen bisnis Anda.",
    agents: ["community"], jobs: ["community_kit"], receivesFrom: ["laras"], handsTo: [], integrations: [] },
  { id: "wildan", name: "Wildan", role: "Pembuat Halaman Jualan", team: "growth", color: "#c2186f", status: "soon",
    job: "Membuat halaman jualan per produk/kampanye yang menyambung konten dan iklan ke WhatsApp atau checkout.",
    agents: [], jobs: [], receivesFrom: ["sekar"], handsTo: ["hazna"], integrations: ["Meta Pixel / Conversions API", "WhatsApp click-to-chat"] },
  { id: "bayu", name: "Bayu", role: "Spesialis Meta Ads", team: "growth", color: "#1c7ed6", status: "soon",
    job: "Menyusun, menjalankan, dan mengoptimasi iklan Facebook & Instagram. Setiap perubahan budget menunggu persetujuan klien.",
    agents: [], jobs: [], receivesFrom: ["sekar", "dimas", "wildan"], handsTo: ["hazna", "brham"], integrations: ["Meta Marketing API"] },
  { id: "galih", name: "Galih", role: "Spesialis Google Ads", team: "growth", color: "#5f3dc4", status: "soon",
    job: "Menyusun, menjalankan, dan mengoptimasi iklan Google (Search, Performance Max, Display). Perubahan budget menunggu persetujuan.",
    agents: [], jobs: [], receivesFrom: ["wildan"], handsTo: ["hazna", "brham"], integrations: ["Google Ads API"] },
  { id: "brham", name: "Brham", role: "Analis Iklan & Hasil", team: "growth", color: "#495057", status: "soon", legacyId: "reza",
    job: "Membaca hasil konten dan iklan Meta, TikTok, dan Google, lalu memberi laporan dan rekomendasi mingguan.",
    agents: [], jobs: [], receivesFrom: ["nathan", "bayu", "galih"], handsTo: ["arif", "bayu", "galih"], integrations: ["Meta Marketing API", "Google Ads API", "TikTok Ads API"] },
  { id: "niko", name: "Niko", role: "Pengelola Website & SEO", team: "growth", color: "#3a86c8", status: "soon",
    job: "Merapikan website dan menerbitkan artikel SEO terjadwal untuk traffic organik jangka panjang.",
    agents: [], jobs: [], receivesFrom: ["laras"], handsTo: ["hazna"], integrations: ["WordPress REST API", "Google Search Console"] },
];

/**
 * Job kind milik platform (Core), bukan milik karyawan mana pun: selalu boleh jalan untuk tenant aktif.
 * kb_embed = mempelajari knowledge base, dipakai oleh semua karyawan.
 * ig_token_refresh = menjaga koneksi akun Instagram tenant tetap hidup, terlepas dari karyawan yang disewa.
 */
export const PLATFORM_JOBS = ["kb_embed", "ig_token_refresh"] as const;

/**
 * Yang dijual ke klien (SKU). Satu penawaran bisa membuka beberapa karyawan supaya rantai serah terima
 * tidak putus (contoh: menulis naskah selalu lewat QC). Billing menulis baris tenant_employees untuk
 * setiap karyawan di `unlocks`. Id penawaran = id katalog di landing/data.ts. Harga TIDAK disimpan di sini (masih usulan).
 */
export type Offer = { id: string; name: string; unlocks: string[]; public: boolean };

export const OFFERS: Offer[] = [
  { id: "konsultan", name: "Reyhan, Konsultan Rekrutmen AI (gratis)", unlocks: ["reyhan"], public: true },
  { id: "hazna", name: "Hazna, CS & WhatsApp Closer", unlocks: ["hazna", "nadia"], public: true },
  { id: "aiza", name: "Aiza, Follow-up & Reaktivasi", unlocks: ["aiza"], public: true },
  { id: "arif", name: "Arif, Strategi & Riset Konten", unlocks: ["arif", "laras", "bima", "nadia"], public: true },
  { id: "sekar", name: "Sekar, Penulis Konten", unlocks: ["sekar", "tari"], public: true },
  { id: "dimas", name: "Dimas, Video AI Twin", unlocks: ["dimas", "nathan"], public: true },
  { id: "landing", name: "Wildan, Landing Page", unlocks: ["wildan"], public: true },
  { id: "meta-ads", name: "Bayu, Spesialis Meta Ads", unlocks: ["bayu"], public: true },
  { id: "google-ads", name: "Galih, Spesialis Google Ads", unlocks: ["galih"], public: true },
  { id: "brham", name: "Brham, Ads & Insight Analyst", unlocks: ["brham"], public: true },
  { id: "web", name: "Niko, Web & SEO", unlocks: ["niko"], public: true },
  { id: "citra", name: "Citra, Media & Creator Outreach", unlocks: ["citra"], public: false },
  { id: "wulan", name: "Wulan, Community Host", unlocks: ["wulan"], public: false },
  { id: "tim-closing", name: "Tim Closing (bundel)", unlocks: ["nadia", "hazna", "aiza"], public: true },
  { id: "tim-konten", name: "Tim Konten (bundel)", unlocks: ["laras", "bima", "arif", "sekar", "tari", "dimas", "nathan"], public: true },
];

/**
 * Kemampuan (fitur) setiap karyawan yang dilihat klien di Kantor tim dan halaman Tim & kemampuan.
 * - status: live = bisa dipakai sekarang; beta = jalan sebagian; soon = belum dibangun (tampil tanpa tombol aksi).
 * - route: halaman tenant tempat kemampuan dipakai, relatif dari /t/<slug>/ ("" = Kantor tim).
 * - job: job kind yang menjalankan kemampuan ini (milik karyawan itu sendiri atau job platform).
 * - needs: data tenant yang harus ada dulu supaya kemampuan siap (lihat capability-state.ts).
 * Dicek oleh `npm run check:workforce`: job dan route harus benar-benar ada.
 */
export type CapabilityStatus = "live" | "beta" | "soon";
export type CapabilityNeed = "kb" | "research" | "contacts" | "signals" | "approved" | "avatar" | "channels";
export type Capability = {
  id: string;
  label: string;
  desc: string;
  status: CapabilityStatus;
  route?: string;
  job?: string;
  needs?: CapabilityNeed[];
};

export const CAPABILITIES: Record<string, Capability[]> = {
  reyhan: [
    { id: "diagnosa", label: "Diagnosa bisnis & masalah", desc: "Tanya jawab singkat untuk memahami bisnis, target, dan hambatan penjualan.", status: "soon" },
    { id: "susun_tim", label: "Susunan tim AI & hitung hemat biaya", desc: "Rekomendasi karyawan AI yang cocok beserta perbandingan biaya dengan karyawan manusia.", status: "soon" },
    { id: "rencana_90", label: "Urutan rekrut 90 hari", desc: "Siapa direkrut lebih dulu supaya hasil cepat terasa.", status: "soon" },
  ],
  nadia: [
    { id: "rangkum_chat", label: "Rangkum pertanyaan & keberatan", desc: "Tempel percakapan DM/WhatsApp, Nadia mengelompokkan pertanyaan, keberatan, dan bahasa asli calon pembeli.", status: "live", route: "riset", job: "conversation_miner" },
    { id: "hapus_pii", label: "Hapus data pribadi otomatis", desc: "Nama, nomor, dan alamat dibuang sebelum disimpan.", status: "live" },
    { id: "tarik_inbox", label: "Tarik chat langsung dari WhatsApp & DM", desc: "Percakapan masuk otomatis tanpa perlu ditempel.", status: "soon" },
  ],
  hazna: [
    { id: "tahap_lead", label: "Tandai calon pembeli yang siap beli", desc: "Membaca chat calon pembeli lalu memberi tahap, skor, dan alasannya.", status: "live", route: "leads", job: "lead_classify", needs: ["contacts"] },
    { id: "draf_balasan", label: "Draf balasan & langkah berikutnya", desc: "Usulan balasan dan tindakan berikutnya untuk setiap calon pembeli.", status: "live", route: "leads", job: "lead_classify", needs: ["contacts"] },
    { id: "suara_balasan", label: "Pesan suara balasan", desc: "Draf balasan diubah jadi pesan suara siap kirim ke WhatsApp, bahasa Indonesia atau Inggris.", status: "live", route: "leads", job: "lead_voice", needs: ["contacts"] },
    { id: "kit_wa", label: "Kit balasan WhatsApp & DM", desc: "FAQ, jawaban keberatan, kalimat closing, dan broadcast siap pakai.", status: "live", route: "leads", job: "wa_kit" },
    { id: "balas_otomatis", label: "Balas otomatis 24 jam", desc: "Membalas chat langsung lewat WhatsApp Business API.", status: "soon" },
  ],
  aiza: [
    { id: "urutan_followup", label: "Urutan pesan follow-up", desc: "Pesan bertahap untuk calon pembeli yang diam, tanpa spam.", status: "live", route: "leads", job: "follow_up_kit" },
    { id: "minta_ulasan", label: "Permintaan ulasan setelah membeli", desc: "Pesan meminta review dan testimoni pada waktu yang tepat.", status: "live", route: "leads", job: "follow_up_kit" },
    { id: "kirim_template", label: "Kirim template WhatsApp otomatis", desc: "Follow-up terkirim sendiri sesuai jadwal.", status: "soon" },
  ],
  laras: [
    { id: "pelajari_kb", label: "Mempelajari dokumen bisnis", desc: "Membaca dokumen, katalog, dan FAQ yang diunggah supaya semua karyawan paham bisnis Anda.", status: "live", route: "kb", job: "kb_embed" },
    { id: "topik_kb", label: "Topik & kutipan kuat dari dokumen Anda", desc: "Menemukan topik yang dicari audiens beserta kutipan pendukungnya.", status: "live", route: "riset", job: "book_research", needs: ["kb"] },
  ],
  bima: [
    { id: "pantau_tren", label: "Pantau video yang sedang naik", desc: "Memindai Reels, TikTok, dan Shorts di bidang bisnis Anda secara terjadwal.", status: "live", route: "riset", job: "research_harvest", needs: ["research"] },
    { id: "bedah_format", label: "Bedah format viral", desc: "Mencatat hook, struktur, dan durasi yang berhasil, lalu mengusulkan versi Anda sendiri.", status: "live", route: "riset", job: "viral_scout" },
  ],
  arif: [
    { id: "rencana_harian", label: "Rencana konten harian", desc: "Ide per slot dan platform yang dibagi ke pilar konten dan tahap funnel.", status: "live", route: "kanal", job: "plan_day", needs: ["signals"] },
    { id: "angle_video", label: "3 pilihan sudut cerita video", desc: "Di Studio, Arif mengusulkan 3 sudut cerita berdasarkan dokumen bisnis Anda (info produk atau naskah buku); Anda pilih satu.", status: "live", route: "produksi/buat", job: "studio_angles", needs: ["kb"] },
    { id: "paket_ide", label: "Paket ide konten, langsung ke Studio", desc: "Strategi, 3 konsep, hook, naskah, dan caption dari dokumen Anda; satu klik \"Kirim ke Studio\" mengisi arahan video.", status: "live", route: "ide-konten", job: "content_package", needs: ["kb"] },
    { id: "arahan", label: "Menerima arahan langsung", desc: "Beri fokus mingguan, Arif menyesuaikan rencana.", status: "live", route: "" },
  ],
  sekar: [
    { id: "naskah", label: "Hook, naskah & teks layar", desc: "Naskah dengan hook di 2 detik pertama, memakai gaya bicara Anda.", status: "live", route: "produksi", job: "write_script" },
    { id: "naskah_scene", label: "Naskah video per scene", desc: "Visual, suara narator, dan teks layar per scene, setiap fakta bersumber dari dokumen bisnis Anda dan patuh Aturan klaim.", status: "live", route: "produksi/buat", job: "write_scenes", needs: ["kb"] },
    { id: "caption", label: "Caption per platform", desc: "Caption berbeda untuk Instagram, TikTok, Facebook, dan YouTube.", status: "live", route: "approval", job: "write_script" },
  ],
  tari: [
    { id: "cek_kualitas", label: "Cek kutipan & Aturan klaim", desc: "Memastikan kutipan akurat dan naskah patuh Aturan klaim yang Anda isi, sebelum sampai ke Anda.", status: "live", route: "approval", job: "qc" },
    { id: "saring_pii", label: "Saring data pribadi", desc: "Konten yang memuat data pribadi tidak diteruskan.", status: "live", route: "approval", job: "qc" },
  ],
  dimas: [
    { id: "video_twin", label: "Video AI Twin", desc: "Video dengan wajah dan suara Anda (berlabel AI) dari naskah yang sudah disetujui.", status: "live", route: "produksi", job: "produce", needs: ["avatar", "approved"] },
    { id: "video_hemat", label: "Video per scene (mode hemat)", desc: "Naskah Studio yang disetujui dijadikan video: gambar per scene, suara narator Bahasa Indonesia, dan teks layar.", status: "live", route: "produksi", job: "render_scene", needs: ["approved"] },
    { id: "gambar_referensi", label: "Gambar dari referensi", desc: "Gambar baru dari foto Anda di Perpustakaan aset sebagai acuan (produk, sampul, gaya), disimpan kembali ke Perpustakaan aset.", status: "live", route: "produksi/aset", job: "library_image" },
    { id: "model_ai", label: "Model AI (wajah buatan)", desc: "Membuat kandidat wajah model buatan AI untuk karakter, variasi sudutnya, lalu memakai wajah itu secara konsisten di gambar tiap scene video.", status: "live", route: "produksi/karakter", job: "library_image" },
    { id: "gambar_carousel", label: "Gambar & carousel", desc: "Desain gambar dan slide untuk setiap konten.", status: "live", route: "produksi", job: "render_visuals" },
  ],
  nathan: [
    { id: "siap_tayang", label: "Caption, jam tayang & kode atribusi", desc: "Setiap konten siap tayang lengkap dengan jam terbaik dan kode pelacak penjualan, di Antrean tayang.", status: "live", route: "kanal/antrean", job: "build_publications" },
    { id: "export_csv", label: "Unduh jadwal untuk aplikasi penjadwal", desc: "Unduh antrean tayang dalam format CSV untuk platform yang belum tersambung otomatis.", status: "live", route: "kanal/antrean" },
    { id: "kalender_kanal", label: "Kalender semua platform", desc: "Rencana dan posting Instagram, Facebook, TikTok, YouTube dalam satu kalender mingguan.", status: "live", route: "kanal" },
    { id: "akun_kanal", label: "Akun terhubung & kinerja per platform", desc: "Status sambungan tiap sosmed, kemampuan Instagram, dan jumlah tayang atau gagal per platform.", status: "live", route: "kanal/akun" },
    { id: "tayang_otomatis", label: "Tayang otomatis ke Instagram", desc: "Konten yang sudah disetujui diposting langsung ke akun Instagram Anda sesuai jadwal (TikTok & YouTube menyusul).", status: "beta", route: "kanal/antrean", job: "ig_publish", needs: ["channels"] },
  ],
  citra: [
    { id: "pitch_media", label: "Pitch media, podcast & creator", desc: "Pitch personal dan press kit dari pengetahuan bisnis Anda.", status: "live", route: "penulis", job: "outreach_kit" },
    { id: "daftar_media", label: "Daftar & tindak lanjut kontak media", desc: "Mencatat siapa yang sudah dihubungi dan jadwal wawancara.", status: "live", route: "penulis" },
  ],
  wulan: [
    { id: "program_komunitas", label: "Program komunitas", desc: "Topik diskusi, live Q&A, dan acara yang membuat audiens merasa dilibatkan.", status: "live", route: "penulis", job: "community_kit" },
  ],
  wildan: [
    { id: "halaman_jualan", label: "Halaman jualan per produk", desc: "Landing page per produk atau kampanye yang menyambung ke WhatsApp atau checkout.", status: "soon" },
    { id: "pixel", label: "Pemasangan Meta Pixel & Conversions API", desc: "Setiap klik dan lead tercatat untuk optimasi iklan.", status: "soon" },
  ],
  bayu: [
    { id: "susun_meta", label: "Susun kampanye Meta Ads", desc: "Struktur kampanye, audiens, dan materi iklan Facebook & Instagram.", status: "soon" },
    { id: "optimasi_meta", label: "Optimasi harian", desc: "Mematikan iklan boros dan menaikkan yang menghasilkan. Perubahan budget menunggu persetujuan Anda.", status: "soon" },
  ],
  galih: [
    { id: "susun_google", label: "Susun kampanye Google Ads", desc: "Search, Performance Max, dan Display sesuai tujuan bisnis.", status: "soon" },
    { id: "optimasi_google", label: "Optimasi kata kunci & budget", desc: "Perubahan budget menunggu persetujuan Anda.", status: "soon" },
  ],
  brham: [
    { id: "laporan_mingguan", label: "Laporan mingguan konten & iklan", desc: "Hasil Meta, TikTok, dan Google dalam satu laporan.", status: "soon" },
    { id: "rekomendasi", label: "Rekomendasi materi terbaik", desc: "Materi mana yang paling menghasilkan penjualan lewat kode atribusi.", status: "soon" },
  ],
  niko: [
    { id: "artikel_seo", label: "Artikel SEO terjadwal", desc: "Artikel terbit otomatis ke WordPress untuk traffic organik.", status: "soon" },
    { id: "audit_web", label: "Audit & perapian website", desc: "Kecepatan, struktur, dan data Search Console.", status: "soon" },
  ],
};

/** Kemampuan satu karyawan (id baru atau id lama). */
export const capabilitiesOf = (id: string): Capability[] => CAPABILITIES[employee(id)?.id ?? id] ?? [];

const byId = new Map(EMPLOYEES.map((e) => [e.id, e]));
const byLegacy = new Map(EMPLOYEES.filter((e) => e.legacyId).map((e) => [e.legacyId!, e]));
const byJob = new Map(EMPLOYEES.flatMap((e) => e.jobs.map((j) => [j, e] as const)));
const byAgent = new Map(EMPLOYEES.flatMap((e) => e.agents.map((a) => [a, e] as const)));

/** Cari karyawan dari id baru atau id lama (team.ts / agent_outputs). */
export const employee = (id: string) => byId.get(id) ?? byLegacy.get(id);
export const employeeForJob = (kind: string) => byJob.get(kind);
export const employeeForAgent = (agent: string) => byAgent.get(agent);

/** Karyawan pemilik satu baris agent_runs (biaya per karyawan di Pusat Kendali). */
export function employeeIdForRun(agent: string): string | null {
  if (agent === "image_render" || agent === "video_render" || agent === "voice_render") return employeeForJob("render_visuals")?.id ?? null;
  if (agent.startsWith("research:")) return employeeForJob("research_harvest")?.id ?? null;
  if (agent === "ig_publish") return employeeForJob("ig_publish")?.id ?? null;
  if (agent === "lead_voice") return employeeForJob("lead_voice")?.id ?? null;
  return employeeForAgent(agent)?.id ?? null;
}
export const teamOf = (id: TeamId) => TEAMS.find((t) => t.id === id)!;
export const employeesOf = (team: TeamId) => EMPLOYEES.filter((e) => e.team === team);
export const isPlatformJob = (kind: string) => (PLATFORM_JOBS as readonly string[]).includes(kind);

/** Karyawan yang dibuka oleh sekumpulan penawaran (dipakai Billing saat menulis tenant_employees). */
export function unlockedBy(offerIds: string[]): string[] {
  return [...new Set(OFFERS.filter((o) => offerIds.includes(o.id)).flatMap((o) => o.unlocks))];
}

/**
 * Saran rekrut (upsell) berbasis aturan: karyawan yang menerima atau menyerahkan pekerjaan ke tim
 * yang sudah direkrut, tetapi belum direkrut sendiri. Urut dari yang paling banyak tersambung.
 */
export function suggestHires(hired: string[], limit = 3): Employee[] {
  const have = new Set(hired);
  const score = new Map<string, number>();
  for (const id of have) {
    const e = byId.get(id);
    if (!e) continue;
    for (const n of [...e.handsTo, ...e.receivesFrom]) if (!have.has(n)) score.set(n, (score.get(n) ?? 0) + 1);
  }
  return [...score.entries()]
    .map(([id, s]) => [byId.get(id)!, s] as const)
    .filter(([e]) => e && e.status !== "soon" && e.id !== "reyhan")
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([e]) => e);
}

/** Divisi untuk Pusat Kendali: tiga tim ditambah pintu masuk (karyawan tanpa tim), dalam urutan tampil. */
export type Division = { id: TeamId | "pintu"; name: string; team: string | null; mission: string; list: Employee[] };
export const DIVISIONS: Division[] = [
  ...TEAMS.map((t) => ({ id: t.id, name: t.division, team: t.name, mission: t.mission, list: EMPLOYEES.filter((e) => e.team === t.id) })),
  { id: "pintu" as const, name: "Konsultasi & Rekrutmen", team: null, mission: "Menyambut klien baru dan menyusun tim AI yang cocok.", list: EMPLOYEES.filter((e) => e.team === null) },
].filter((d) => d.list.length);
