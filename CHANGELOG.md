# Changelog serahin.ai

Catatan perubahan yang sudah masuk `main` (dan live di Production lewat Vercel). Terbaru di atas. Setiap PR
menambahkan entrinya sendiri di bagian **Belum dirilis** lalu pindah ke tanggal merge. Tanggal dalam WIB.

## Belum dirilis

- **Video AI bisa 16:9 (layar lebar)** (permintaan owner, untuk bumper peluncuran Fight For It di layar acara). Di Persetujuan, kartu Video AI kini punya pilihan ukuran sebelum disetujui: 9:16 tegak (bawaan, HP) atau 16:9 lebar (layar acara, YouTube). Pilihan disimpan di naskah konten (`script.aspect`) dan dipakai APIMart maupun SnapGen (Grok 1.5 Lite: landscape); pratinjau kartu ikut lebar. Prompt video kini tidak lagi menulis hook sebagai kalimat bertanda kutip (Grok menempelkannya sebagai subtitle di klip 19 Des) dan meminta tanpa subtitle. Memilih ukuran tidak memakai kredit; biaya tetap sama per klip. Tanpa migrasi.
- **SnapGen memakai Grok 1.5 Lite sebagai mesin video bawaan** (permintaan owner). Endpoint `POST /video-gen/grok-1.5-lite` (multipart, tanpa `model`): durasi 6/10/15 detik (diambil yang terdekat), `aspect_ratio` portrait/landscape/square, maks 1 foto acuan lewat `file_urls`. Biaya jauh lebih murah: 720p 6 detik = 4 kredit (sekitar $0,04), 1080p 6 detik = 12 kredit. Seedance tetap bisa dipilih per tenant (`seedance-…`). Status `-2` (ditolak moderasi) kini terbaca sebagai gagal dengan pesan jelas. **Workspace ID Qwen** kini bisa diisi langsung di kartu Qwen pada halaman Integrasi (sebelumnya hanya di Model bawaan, sulit ditemukan); tempelan alamat endpoint lengkap dirapikan jadi ID-nya. Tanpa migrasi.
- **Integrasi SnapGen diperbaiki ke snapgen.ai** (sebelumnya memanggil snapgen.org yang salah, jadi render SnapGen selalu gagal). Kini memakai API resmi `https://api.snapgen.ai/uapi/v1`: header `x-api-key`, buat video lewat `POST /video-gen/seedance-v2` (multipart), cek hasil lewat `GET /history/{uuid}` (status 1 proses, 2 selesai, 3 gagal), lalu file disalin ke storage tenant tanpa mengirim key ke host lain. Model bawaan `seedance-2.0-mini` (480p/720p, tanpa foto acuan); `seedance-2.0`/`2.0-fast` otomatis memakai mode omni; model non-Seedance di setelan tenant (mis. `veo3.1-lite`) diabaikan untuk SnapGen. Biaya dicatat dari kredit SnapGen yang benar-benar terpakai ($10 = 1.000 kredit, bisa diubah lewat env `SNAPGEN_USD_PER_CREDIT`). Tes key di Pusat Kendali kini memakai `GET /account` (gratis) dan menampilkan sisa kredit; key salah (SnapGen menjawab 404 `API_KEY_NOT_FOUND`) terbaca sebagai key ditolak; kredit habis dan akun belum berbayar diberi pesan jelas. Kolom isi key di Pusat Kendali kini merapikan tempelan otomatis (tanda kutip, awalan "Bearer"/"x-api-key:", spasi, baris baru dibuang) untuk semua provider. Tanpa migrasi.
- **Pesan suara balasan lead (Hazna)** dan **Qwen sebagai vendor suara**. Di Leads, draf balasan kini punya tombol "Buat pesan suara": Hazna mengubahnya jadi file mp3 yang bisa diputar dan diunduh untuk dikirim di WhatsApp (bahasa Indonesia atau Inggris, terdeteksi otomatis). Suara dibuat ulang setiap kali draf balasan berubah. Bila layanan suara belum diisi, tampil "Belum terhubung". Vendor suara bersama (narator Studio + pesan suara): Google Text-to-Speech → Qwen-Audio-TTS (Alibaba Cloud, region Singapura; memakai key Qwen yang sama, ditambah setelan baru **Workspace ID Qwen** dan **Model suara Qwen** di Model bawaan) → Gemini. Bila kuota gratis Qwen habis (`AllocationQuota.FreeTierOnly`), suara otomatis pindah ke Gemini; bila tidak ada Gemini, job berhenti tanpa dicoba ulang dan penyebabnya tampil di kartu lead. Token Qwen yang terpakai dicatat per tenant di `agent_runs` (input/output token). Katalog Hazna bertambah kemampuan "Pesan suara balasan". Migrasi aditif `20261218000040_lead_voice.sql`.
- Pusat Kendali → Integrasi: slot API key baru **Qwen (Alibaba Cloud Model Studio)**, dengan tes key gratis dan keterangan fungsi. Model Qwen bisa dipakai lewat rute `qwen:<model>` di Model bawaan, rute cadangan, atau override tenant. Bawaan region Singapura (bisa diganti lewat env `QWEN_BASE_URL`). Sekalian: rute `gemini:…` kini bisa disimpan di Model bawaan (sebelumnya ditolak walau dijadikan contoh). Migrasi aditif `20261218000039_qwen_key.sql`.
- **Kanal & Publikasi** (grup sidebar baru, pemilik Nathan; keputusan owner 17 Des): satu tempat untuk semua sosmed, menggantikan menu "Kalender & jadwal tayang".
  - **Kalender** (`/t/[slug]/kanal`): kalender mingguan semua platform (rencana dari Arif + posting di antrean, warna per platform), lalu rencana harian di bawahnya.
  - **Antrean tayang** (`/kanal/antrean`): semua posting dengan filter status dan platform, ekspor CSV, posting otomatis Instagram, tombol Terbit; tampil sebagai daftar yang rapi di HP.
  - **Akun terhubung** (`/kanal/akun`): kartu Instagram, Facebook, Threads, TikTok, YouTube, LinkedIn dengan status Otomatis / Ekspor manual / Belum terhubung / Menyusul; tombol sambung Instagram pindah ke sini, beserta 14 kemampuan tim AI di Instagram (aktif atau belum terhubung, tidak disembunyikan).
  - **Kinerja** (`/kanal/kinerja`): jumlah tayang, terjadwal, siap, dan gagal 30 hari per platform dari data nyata; insight otomatis dan lead per posting ditandai "Belum terhubung".
  - Alamat lama `/rencana` dan `/jadwal` dialihkan otomatis; login Instagram kembali ke Akun terhubung. Langkah 4 alur Buat konten kini "Kanal & Publikasi". Katalog Nathan bertambah 2 kemampuan (kalender semua platform, akun & kinerja per platform). Tanpa migrasi.

- Dashboard tenant: menu kiri dikelompokkan per divisi karyawan AI (Hari ini · Konten & Produksi · Penjualan & Layanan Pelanggan · Growth, Iklan & Traffic · Bisnis & pengaturan). Semua halaman yang sudah dibangun kini tampil di menu (Perpustakaan aset, Karakter & Model AI, Riset & ide, Brand & PR, Tim AI). Konten & Produksi diurutkan mengikuti alur kerja: Riset & ide → Ide konten AI → Hasil produksi → Perpustakaan aset → Karakter & Model AI → Kalender & jadwal tayang.
- Desain ulang navigasi (satu komponen bersama `WorkspaceShell` untuk semua tenant): "Buat konten" menjadi baris aksi paling atas di grup Konten & Produksi; sidebar desktop tiga bagian (identitas dan kredit tetap di atas, menu bergulir, tim AI terlipat di bawah dengan wajah tim dan jumlah yang menunggu Anda). Di HP: kepala ringkas dengan sisa kredit, bar bawah (Beranda, Persetujuan, Buat konten, Pertanyaan, Menu), dan lembar "Semua menu" berisi menu yang sama dengan desktop, menggantikan menu geser. Ruang kerja tenant di Pusat Kendali memakai daftar menu yang sama.
- Menu terpisah "Instagram" dilepas sesuai keputusan owner 17 Des: isinya pindah ke grup baru Kanal & Publikasi (Akun terhubung) di PR berikutnya. Kartu sambung Instagram tetap ada di Jadwal tayang dan Beranda.
- Kartu status Instagram di Beranda tidak lagi terjepit di layar HP.
- Satu alur "Buat konten" 4 langkah (Ide konten → Racik di Studio → Persetujuan Anda → Jadwal tayang) dengan jumlah milik tenant, tampil di halaman Buat konten, Ide konten, Persetujuan, dan Jadwal tayang; di HP ringkas satu baris. Langkah yang belum aktif tetap tampil berlabel "Belum aktif".
- Ide konten: tombol "Kirim ke Studio video" kini tersambung. Konsep, hook, CTA, dan durasi paket langsung mengisi wizard Studio.
- Studio: cara "Dari info produk" dan "Naskah saja" bisa dipakai dengan dokumen siap apa pun (mis. naskah buku), sama dengan syarat database sejak migrasi 000037. Sebelumnya tenant buku terkunci di tampilan walau database sudah mengizinkan.

- **Aturan kerja owner di AGENTS.md** (hanya dokumentasi): bagian baru "Aturan kerja owner (wajib)" berisi 10 aturan
  kerja Pak Ade untuk semua agen coding, termasuk kapan harus berhenti dan bertanya. Tidak ada perubahan tampilan.
  Aturan PR nomor 7 diselaraskan: fitur yang sudah dibangun tidak lagi disembunyikan di Production, cukup isi contoh
  seperti testimoni contoh.

- **Pusat Kendali Tahap 3: ruang kerja tenant dan rekrut karyawan per tenant** (migrasi
  `20261217000038_tenant_employees_admin.sql`): halaman baru `/admin/tenant/<id>/ruang/...` membuka semua fitur
  tenant (Kantor tim, Knowledge Base, Aturan klaim, Ide konten, Studio, Jadwal, Leads, Pengaturan, dan lainnya)
  dengan modul yang sama persis seperti dashboard klien, ditambah fitur yang masih mati atau "segera" untuk klien
  (berlabel di menu). Halaman tenant di Pusat Kendali punya tombol "Buka ruang kerja di Pusat" dan bagian baru
  "Karyawan AI di tenant ini" untuk Rekrut, Jeda, dan Lepas per karyawan; menu klien ikut berubah. RPC baru
  `admin_tenant_employees` dan `admin_set_tenant_employee` (hanya super-admin, sumber `manual`); RLS
  `tenant_employees` tidak dilonggarkan. Bagian Karyawan tersembunyi sampai migrasi diterapkan.

- **Ide konten AI (beta, baru menyala untuk Fight For It)** (migrasi `20261216000037_content_intelligence.sql`): menu
  baru di grup konten dengan 8 layar: Dashboard (hitung mundur launch, tahap funnel, sumber fakta), Buat paket video 6
  langkah dengan saran per langkah, Temukan ide (Arif mengusulkan 3–5 ide dan boleh menambah angle baru berlabel Temuan
  AI), Hasil paket (strategi, 3 konsep, 5+ hook dengan alasan, naskah, storyboard, prompt visual, voice-over, paket
  sosmed), Library (status, favorit, cari), Angle, Persona, dan Performa (isi angka manual; Instagram Insights, TikTok,
  Meta Ads tampil Belum terhubung). Daftar objective, funnel, angle, persona, format, hook, dan platform dibaca dari
  tabel `content_masters` (templat platform + baris tenant), bukan ditanam di kode. Paket disimpan di
  `content_packages` dengan RLS; job hanya lewat RPC `content_package_request`/`content_discover_request` (fitur
  `ide_konten`, dokumen siap, kuota kredit, maksimal 3 antrean). Kutipan di atas 15 karakter yang tidak ada di dokumen
  ditandai "Perlu dicek". "Kirim ke Studio video" dan "Tulis ulang adegan" tampil Belum terhubung / Belum aktif.
- **Studio membaca dokumen buku**: Racik Video tidak lagi mewajibkan dokumen berjenis Info produk; dokumen apa pun yang
  berstatus siap cukup. Saldo penyedia AI yang habis (HTTP 402) atau kunci yang ditolak kini tampil sebagai pesan
  jelas, tidak lagi tertelan menjadi "belum ada dokumen".

- **Sidebar lebih ringkas** (tanpa migrasi): menu kerja (Hari ini, konten, bisnis) tampil lebih dulu; daftar karyawan AI
  dipindah ke bawah dalam lipatan "Tim karyawan AI Anda" yang dibuka dengan klik, sehingga sidebar tidak memanjang.
- **Angle konten khusus buku** (tanpa migrasi): langkah 4 Racik Video berganti nama dari "Resep konten" menjadi
  "Angle konten" dan punya pilihan **Produk yang dijual: Barang / Buku** (pilihan terakhir diingat per workspace di
  browser). Untuk Buku: 8 angle (kutipan, masalah → bab, satu bab dalam 30 detik, mitos vs fakta, langsung praktik,
  buku ini untuk kamu kalau…, intip isi buku, cerita di balik buku), hook "Kutipan", dan pola potongan khusus buku.
  Barang tetap memakai daftar lama. Arahan ke Arif/Sekar menegaskan buku dijual lewat isinya; kutipan tetap hanya dari
  knowledge base (dicek Tari). Panel samping menjadi "Ringkasan video Anda"; tombol akhir "minta 3 ide judul".
  Nama pilihan "Barang" bisa diganti per tenant lewat `tenant_config.branding.product_label` (mis. "Karangan bunga";
  nama ini juga diteruskan ke Arif/Sekar), dan tenant berjenis bisnis buku otomatis mulai dari pilihan Buku.
- **Status Instagram di Beranda** (tanpa migrasi): kartu "Instagram tayang otomatis" kini tampil di Beranda dashboard
  klien untuk semua peran, dengan status Belum aktif / Belum terhubung / Terhubung / Izin habis dan tombol ke Kalender
  konten → Jadwal tayang. Super-admin juga melihat tautan ke Pusat Kendali → Integrasi selama App ID/Secret belum diisi.
- **Lolos otomatis** (migrasi `20261216000036`): di Ruang Video owner/admin memilih ambang skor cek Tari (Mati, 80+,
  90+, 95+). Video Studio yang lolos cek dengan skor setinggi itu langsung disetujui dan diproduksi tanpa klik; video yang
  perlu izin biaya tetap menunggu. Persetujuan otomatis tercatat di riwayat (`Lolos otomatis: skor …`) dan kartunya
  berlabel "Lolos otomatis". RPC `set_auto_approve` (owner/admin), fungsi worker `app.studio_auto_approve` (hanya
  tenant yang di-scope); pengaman persetujuan tetap menolak klien dan worker yang mencoba menyetujui langsung.
- Audit tampilan klien (lanjutan): Beranda disederhanakan (satu jalur produksi, konten menunggu persetujuan tampil dengan gambarnya, ringkasan 4 angka); istilah teknis diganti bahasa awam (jabatan karyawan dalam bahasa Indonesia, "dokumen bisnis" bukan "knowledge base", status konten tidak lagi berupa kode); halaman Info bisnis, Rencana, dan Riset ditulis ulang; kotak unggah baru menggantikan "Choose File"; panduan desain tetap di `design-system/serahin/MASTER.md`.
- **Tampilan dashboard klien dirombak supaya fitur terlihat dan layak jual** (tanpa migrasi):
  - **Etalase "Buat konten"** (`/produksi/buat`): lima fitur (video jualan dari info produk, video dari foto, gambar
    dari referensi, model AI wajah, naskah saja) tampil sebagai kartu dengan contoh visual dari bahan/hasil tenant
    sendiri (atau ilustrasi berlabel jelas), apa yang didapat, perkiraan kredit, tim yang mengerjakan, dan satu tombol.
    Remake dan Gabungan tampil di "Segera hadir". Memilih kartu langsung membuka langkah Bahan di wizard.
  - **Gambar konten tampil di mana-mana**: video per scene yang belum disusun kini menampilkan gambar scene di layar
    9:16 + deret scene (Persetujuan), papan cerita per scene (Hasil produksi), dan gambar kecil di kartu "Menunggu
    persetujuan" Beranda. Sebelumnya hanya kotak teks.
  - **Beranda**: deret "Yang bisa dibuat tim Anda" dengan satu klik ke tiap fitur.
  - **Fondasi tampilan**: font Plus Jakarta Sans (sesuai draft), ikon garis Lucide di menu dan tombol, abu-abu teks
    lebih gelap (kontras 5,9:1), tidak ada teks di bawah 12px, label menu tanpa huruf kapital semua, tombol "Buat
    konten", gaya judul halaman seragam. Perpustakaan aset menampilkan koleksi lebih dulu.
  - **Pratinjau lokal** `scripts/preview/` (Postgres + PostgREST + gateway kecil, tenant fiktif) dan aturan baru di
    `AGENTS.md`: tampilan wajib difoto dan dicek sendiri sebelum PR.
- **Revisi per scene** (migrasi `20261215000033`): di video yang menunggu keputusan (Ruang Video dan Persetujuan), tiap
  scene punya "Revisi scene ini saja". Catatan dikirim ke Sekar; worker hanya mengganti scene itu (scene lain, hook, dan
  caption dipertahankan persis, kecuali hook bila scene 1 yang direvisi), lalu Tari mengecek ulang. RPC
  `studio_revise_scene` (pemilik/admin/approver tenant itu, hanya status menunggu keputusan) mencatat riwayat di
  `approvals` dan memakai job `write_scenes` yang sudah ada. Tes `98_revise_scene_test.sql`.
- **Kredit posting Instagram** (migrasi `20261216000035`): setiap posting Instagram yang berhasil tayang lewat API
  memotong 2 kredit (pengaturan `CREDIT_PER_IG_POST`, bisa diubah di Pusat Kendali → Kredit). Posting gagal dan job
  yang diulang tidak dipotong. Worker mencatat satu baris `agent_runs` (`ig_publish`, Nathan) per posting tayang.
- **Kartu Instagram selalu tampil di Jadwal tayang** (tanpa migrasi): sebelum App ID/Secret diisi, kartu tetap terlihat
  dengan status "Belum aktif" dan tombol Hubungkan Instagram nonaktif; super-admin melihat langkah berikutnya (isi kunci
  di Pusat Kendali → Integrasi). Anggota non-admin juga melihat kartu, dengan keterangan siapa yang bisa menghubungkan.
- **Instagram tayang otomatis, Tahap 1 (beta)** (migrasi `20261215000034`): owner/admin menghubungkan akun Instagram
  Bisnis/Kreator lewat Instagram Login di halaman Jadwal tayang; token disimpan di Vault dan diperpanjang otomatis tiap
  30 hari. Posting Instagram yang dijadwalkan owner/admin/approver dan kontennya disetujui approver dikirim Nathan pada
  jamnya (foto, reels, carousel, story) lewat job `ig_publish` dua tahap yang aman diulang; status, galat, dan permalink
  tampil per baris. Kunci app (`INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`) di Pusat Kendali → Integrasi. Halaman baru
  **Skill Registry** di Pusat Kendali (14 skill Instagram, tahap aktif/beta/rencana/mati). Tes `99_instagram_connect_test.sql`
  dan `scripts/e2e-instagram.ts` (Instagram tiruan). Setup Meta app: `docs/INSTAGRAM.md`.
- **Menu kiri dashboard klien disamakan dengan draft "Mockup dashboard member" yang disepakati** (tanpa migrasi):
  urutannya kini kotak "Kredit bulan ini" (hanya kredit, tidak pernah rupiah) → "+ Buat video" → Hari ini → Tim AI Anda
  per divisi + "+ Rekrut karyawan AI" → Konten & penjualan (Hasil produksi, Kalender konten, Leads & closing) → Bisnis
  & pengaturan. "Ruang Video" berganti nama jadi "Hasil produksi"; Perpustakaan aset dan Karakter & Model AI jadi tab di
  dalamnya. Riset & ide, Launch & pre-order, Brand & PR, dan Tim AI tidak lagi punya baris di menu (penanda baru
  `inMenu: false`), tetapi halamannya tetap ada, gerbang aksesnya tidak berubah, dan bisa dibuka dari profil karyawan.
  Pratinjau "Lihat sebagai tenant" di Pusat Kendali mengikuti urutan yang sama.
- **11 skill konten dan copywriting untuk Claude** (tanpa migrasi, tanpa perubahan aplikasi): 6 skill video pendek
  dari vyralcontent (`viral-hooks`, `viral-short-form`, `viral-instagram-reels`, `viral-tiktok-content`,
  `viral-short-form-ideas`, `viral-captions-and-ctas`) dan 5 skill dari coreyhaines31 (`copywriting`, `copy-editing`,
  `content-strategy`, `social`, `product-marketing`) masuk `.claude/skills/`. Semua MIT, hanya teks. Jadi acuan saat
  membangun Bima, Arif, Sekar, Tari, Nathan, dan Wildan. Sumber dan hasil cek ada di `SOURCE.md` tiap skill.
- **Model AI (wajah buatan)** (migrasi `20261215000032`): di halaman Karakter & Model AI, pemilik/admin meminta 1–4
  kandidat wajah model buatan AI dari gambaran teks (≈30 kredit/kandidat), membuat variasi sudut dari kandidat terpilih,
  lalu menjadikannya wajah karakter (atau memilih foto model sendiri dari Perpustakaan aset, jenis baru "Model / wajah").
  Saat video dirender, wajah karakter dikirim sebagai acuan ke tiap gambar scene supaya orangnya konsisten. Gerbang
  katalog fitur `studio.model_ai` (bawaan "segera"); RPC `model_generate` memakai job `library_image`; trigger menolak
  wajah dari aset tenant lain. Tes `97_model_ai_test.sql`. Butuh saldo generator gambar untuk benar-benar membuat wajah.
- **Skill UI/UX Pro Max untuk Claude** (tanpa migrasi, tanpa perubahan aplikasi): skill `ui-ux-pro-max` dari
  nextlevelbuilder (MIT, v2.15.0) masuk `.claude/skills/`, berisi data gaya UI, palet warna, pasangan font, dan
  aturan UX yang dibaca Claude saat membuat atau merapikan halaman serahin. Sumber dan hasil cek ada di `SOURCE.md`.
- **Karakter & narator** (tanpa migrasi): halaman baru `produksi/karakter` (menu "Karakter & narator") untuk membuat,
  mengubah, menyembunyikan, dan menghapus karakter Studio: nama, gaya/penampilan (dibaca Sekar saat menulis naskah), dan
  suara narator dari daftar suara TTS (dipakai saat render). Memakai tabel `studio_characters` yang sudah ada; hanya
  pemilik/admin yang mengubah (RLS). Racik Video punya tautan "+ Kelola karakter". Menu "Hasil produksi" berganti nama
  jadi "Ruang Video".
- **Ruang Video: dashboard Studio + keputusan massal** (tanpa migrasi): halaman Studio jadi Ruang Video dengan
  ringkasan kredit bulan ini, batas per video, jumlah yang menunggu keputusan (plus perkiraan kreditnya), dan konten
  tayang bulan ini. Tab mengikuti alur: Sedang diracik → Tunggu keputusan → Diproduksi → Siap tayang, plus Perlu
  tindakan. Di Tunggu keputusan, konten yang lolos cek Tari sudah tercentang: setujui atau tolak sekaligus, atau per
  kartu (Setujui, Revisi dengan catatan untuk Sekar, Tolak). Tanpa pilihan tab, halaman langsung membuka yang menunggu.
- **Racik Video: wizard 5 langkah** (tanpa migrasi): halaman Buat video diganti wizard Jenis video → Bahan →
  Gaya & narator → Resep konten → Racik!, dengan panel Resep video Anda dan perkiraan kredit yang ikut berubah. Langkah
  Resep konten menambah 8 strategi video, 3 tipe hook, 4 pola potongan, gaya bicara, dan CTA; pilihan ini dirangkai jadi
  arahan untuk Arif dan Sekar lewat `p_brief` yang sudah ada. `?mode=` memilih mode awal.
- **Studio: Gambar dari referensi** (migrasi `20261215000031`): di Perpustakaan aset, pilih 1–4 foto sebagai acuan +
  arahan + rasio + jumlah (1–4), Dimas membuat gambar baru lewat generator gambar dan menyimpannya kembali ke
  Perpustakaan aset dengan tanda "AI" (≈30 kredit/gambar). Foto referensi wajib milik tenant itu sendiri. Gerbang fitur
  `studio.gambar_referensi` (bawaan "segera"; nyalakan per tenant di Katalog fitur). Nama field referensi di API gambar
  bisa diganti lewat env `MEDIA_IMAGE_REF_FIELD` (bawaan `image_urls`) dan baru diverifikasi setelah saldo APIMart diisi.
- **Menu "Perpustakaan aset" di sidebar** (grup Konten, di bawah Hasil produksi), bisa diatur di Katalog fitur (`aset`).
  Sorotan menu kini memilih menu paling spesifik, jadi membuka Perpustakaan aset tidak ikut menyorot Hasil produksi. Tanpa migrasi.

- **Studio: Perpustakaan aset + Video dari foto** (migrasi `20261215000030`): halaman baru Produksi → Perpustakaan aset
  untuk mengunggah foto, sampul, logo milik tenant (gratis, tanpa kredit; file di `tenant-files/<tenant_id>/library/`).
  Mode Studio "Dari foto yang diunggah" (`studio.foto`) kini siap: pilih 1–10 foto, Arif/Sekar/Tari menulis naskah per
  scene yang cocok dengan fotonya, lalu Dimas menyusun video dengan gerak zoom pelan + suara narator + teks layar, tanpa
  gambar AI (≈5 kredit/scene, hanya suara). Bawaan tetap "segera": nyalakan per tenant di Pusat Kendali → Katalog fitur.
  Mode foto cukup memakai dokumen KB apa pun yang siap (misalnya naskah buku), tidak wajib Info produk.

- **Gemini sebagai AI teks cadangan**: penyedia `gemini` (Google AI Studio, endpoint kompatibel OpenAI) memakai key
  `GEMINI_API_KEY` yang sudah ada. Pasang rute `gemini:…` di Model & tarif → Model cadangan, maka riset, naskah, dan QC
  tetap jalan saat APIMart gagal atau saldonya habis. Tanpa migrasi.
- **Integrasi & API Key: fungsi tiap key dijelaskan**: setiap kartu key kini menampilkan "Dipakai untuk", karyawan AI
  yang memakainya, dan apa yang berhenti bila key kosong atau saldonya habis (`src/lib/admin/key-uses.ts`).

- **Hasil kerja AI mengikuti jenis bisnis tenant**: instruksi dan pesan kerja ke AI (riset topik, strategist, kit
  WhatsApp/DM, follow-up, pitch media, program komunitas, sumber kutipan) memakai kosakata tenant. Tenant Bisnis umum
  tidak lagi diminta menulis tentang buku, pembaca, penulis, bab, bookstagrammer, atau reading circle. Instruksi untuk
  tenant Penulis & buku identik kata per kata dengan sebelumnya (13/13 agen). `check:workforce` kini menolak istilah buku
  di instruksi Bisnis umum. Tanpa migrasi.

- **Kosakata per jenis bisnis** (satu tampilan untuk semua tenant, hanya istilahnya yang berbeda):
  - Jenis bisnis disimpan di `tenant_config.branding.business`: **Bisnis umum** (bawaan: produk, pelanggan, pemilik
    bisnis, dokumen bisnis) atau **Penulis & buku** (buku, pembaca, penulis, soft copy buku).
  - Teks karyawan AI (peran, tugas, cara kerja, status, aktivitas), sidebar Tim AI, Beranda, profil Tim AI, kit balasan,
    dan Pengaturan memakai kosakata tenant. Tenant tanpa pilihan memakai Bisnis umum.
  - Pemilik memilih jenis bisnis di **Pengaturan**; super-admin di **Pusat Kendali → tenant → Jenis bisnis**.
  - Migrasi `20261215000029_tenant_business_kind`: RPC `admin_tenant_business` / `admin_set_tenant_business`
    (hanya super-admin, nilai divalidasi). Tanpa tabel baru.
  - Belum termasuk: prompt agen AI, template klaim, playbook launch buku, halaman Brand & PR (PR lanjutan).

- **Dashboard tenant lebih mudah dipahami** (satu tampilan untuk semua tenant):
  - Sidebar menampilkan **Tim AI per divisi** (Riset & Strategi, Studio Produksi, Distribusi & Penjualan), hanya karyawan
    yang aktif di tenant itu, masing-masing dengan status **Bekerja / Menunggu Anda / Siaga / Segera**. Status diambil dari
    job yang sedang berjalan dan konten yang menunggu keputusan pemilik di tenant itu sendiri (tanpa simulasi).
  - Beranda: strip **Cara kerja** 4 langkah (Anda isi bahan → riset & menulis → Anda menyetujui → produksi & tayang) dengan
    angka nyata dan penanda langkah yang sedang menunggu Anda; tiap angka utama kini punya keterangan "apa artinya".
  - Pusat Kendali → tenant → **Lihat sebagai tenant** kini menampilkan sidebar divisi yang sama persis (komponen bersama).
  - Tautan ke menu yang dimatikan untuk tenant tidak ditampilkan. Tanpa migrasi database.

- Skill pengembangan untuk Claude Code di `.claude/skills/` (alat bantu tim pengembang, tidak tampil ke tenant):
  - **marketing-psychology** (coreyhaines31/marketingskills, MIT): model psikologi pembeli dan pemakaiannya yang etis,
    untuk tulisan dashboard, halaman harga, dan landing page. Disalin utuh dari satu commit.
  - **find-skills** (vercel-labs/skills, MIT): mencari skill lain. Diubah: hanya mengusulkan, membaca isi skill dulu,
    dan memasang hanya setelah ACC pemilik (tanpa `-y`).
  - `.claude/product-marketing.md`: konteks product marketing serahin (target klien, positioning, penawaran, nada,
    batas etika, metrik) yang dibaca skill marketing. Bagian bertanda [ISI] menunggu data dari pemilik.

- **Katalog fitur di Pusat Kendali** (`/admin/fitur`): satu daftar fitur untuk semua tenant, dipisah sejak awal antara
  yang tampil ke tenant dan yang khusus Pusat Kendali.
  - Tiap menu tenant dan tiap cara produksi video punya tahap: **Aktif** (semua tenant), **Beta** (hanya tenant yang
    dinyalakan), **Segera** (terlihat berlabel Segera), atau **Mati**. Beranda, Info bisnis, dan Pengaturan selalu aktif.
  - Cara produksi Studio yang terdaftar: Dari info produk, Naskah saja (aktif); Dari foto yang diunggah, Model AI,
    Remake video referensi, Gabungan (segera); Dari footage sendiri, Klip AI premium (mati). Yang mesinnya belum
    dibangun tetap berlabel Segera walau dinyalakan.
  - Halaman tiap tenant punya bagian **Fitur untuk tenant ini** (nyalakan/matikan per tenant) dan pratinjau
    **Lihat sebagai tenant** yang memakai fungsi menu yang sama dengan dashboard klien.
  - Fitur yang mati ditolak di server (halaman 404) dan cara produksi yang mati ditolak database
    (trigger `content_items`), bukan hanya disembunyikan dari menu.
  - Migrasi `000027_feature_catalog` dan `000028_tenant_features_grant` (hak tulis bawaan tabel dicabut, hanya baca). Sebelum migrasi diterapkan, semua fitur memakai tahap bawaan (sama seperti sekarang).

- Menu dashboard klien lebih sederhana: dikelompokkan **Hari ini** (Beranda, Persetujuan, Jawab pertanyaan tim),
  **Konten** (Hasil produksi, Kalender konten, Riset & ide), **Penjualan** (Leads & closing, Launch & pre-order,
  Brand & PR), dan **Bisnis & pengaturan** (Info bisnis & dokumen, Aturan klaim, Tim AI, Pengaturan). Tombol
  **+ Buat video** selalu terlihat di atas menu. "Launch & pre-order" hanya tampil bila tenant mengisi tanggal launch.
  Di HP menu menjadi satu baris geser. Alamat halaman tidak berubah.

- Beranda (Kantor tim) lebih mudah dipahami klien:
  - Kotak **"Perlu Anda lakukan"** paling atas: persetujuan (dengan estimasi kredit video), pilih angle, izin biaya,
    hasil gagal, pertanyaan penting, aturan klaim kosong, info produk kosong, dan kredit hampir habis. Satu tombol
    per tindakan; menyesuaikan peran (editor melihat info, bukan tombol putuskan). Bila kosong: "Semua beres".
  - Urutan baru: sapaan + angka utama → Perlu Anda lakukan → jalur produksi & aktivitas → tim AI → "Strategi & cara
    kerja tim" (dilipat). Kolom angka yang selalu "–" dihapus.
  - Teks netral untuk semua jenis bisnis: sapaan memakai nama dari branding (tanpa "Ibu"), "pembaca" menjadi
    "pelanggan", deskripsi kanal dan tahap tidak lagi khusus buku.
  - Riwayat kerja tim AI memakai bahasa sehari-hari (nama karyawan + kalimat tugas + status), termasuk job Studio.

- Tampilan Studio Video di Pusat Kendali dan dashboard tenant:
  - **Pusat Kendali → Ringkasan:** peringatan suara narator (merah bila belum ada key suara, kuning bila hanya Gemini
    = mode uji coba), peringatan video yang menunggu izin biaya, dan kolom "Video Studio / bln" di tabel tenant.
  - **Kredit & pemakaian:** tabel Studio Video per tenant (video bulan ini, sedang jalan, butuh izin, gagal, kredit
    gambar dan suara). **Integrasi:** baris Google Text-to-Speech dan Gemini di tabel status dan biaya.
  - **Kantor tim (semua tenant):** jalur Video Studio (pilih angle → naskah & cek → butuh izin → persetujuan →
    produksi → siap tayang) dengan tautan ke tindakan, dan label format yang mudah dibaca.
  - **Studio:** progres render per video (suara x/n, gambar x/n, menyusun video) yang diperbarui otomatis.
  - **Persetujuan:** kredit bulan ini, total estimasi video yang menunggu, peringatan bila melebihi sisa jatah, dan
    estimasi per video sebelum disetujui.
  - Fungsi baru `admin_studio_usage()` (super-admin saja, hanya angka). Migrasi `20261215000026_admin_studio_usage`.

- Studio Video: suara narator cadangan lewat **Gemini API (Google AI Studio)**. Slot kunci baru `GEMINI_API_KEY` di
  Pusat Kendali → Integrasi. Bila key Google Cloud Text-to-Speech ada, Chirp 3: HD tetap dipakai; bila belum, suara
  dibuat Gemini dengan nama suara yang sama (Aoede, Kore, Charon, ...). Kredit klien tidak berubah (5 per scene).
  Kuota gratis AI Studio terbatas dan data tier gratis dapat dipakai Google, jadi jalur ini untuk uji coba. Nama model
  bisa diganti tanpa deploy (`STUDIO_GEMINI_TTS_MODEL`). Migrasi `20261215000025_studio_tts_gemini`.

- Studio Video PR 4 (render hemat): video yang disetujui kini benar-benar diproduksi. Per scene: suara narator Google
  Cloud TTS Chirp 3: HD (bahasa Indonesia) + satu gambar 9:16, lalu worker menyusun MP4 720x1280 dengan teks layar
  (font Poppins) dan label "Dibuat dengan AI" bila diaktifkan tenant, kemudian masuk Jadwal. Jumlah scene dikunci sesuai
  durasi (15 dtk = 2, 30 = 4, 45 = 6, 60 = 8 scene); durasi baru **1 menit**. Biaya 35 kredit per scene (gambar 30 +
  suara 5): 70/140/210/280 kredit. Kunci `GOOGLE_TTS_API_KEY` milik serahin diisi sekali di Pusat Kendali → Integrasi,
  dengan panel "Uji suara narator Studio"; pilihan suara default di `STUDIO_TTS_VOICE`. Job berat `compose_video` hanya
  diambil fungsi `/api/worker` (satu-satunya yang membawa binary ffmpeg). Migrasi `20261215000024_studio_render`.

- Studio Video PR 3a (wizard + agen naskah): halaman baru **Buat video** (`/t/<slug>/produksi/buat`, tombol "+ Buat
  video" di Studio). Alur: tujuan (jualan/awareness/edukasi/cerita) → sumber (Dari produk atau Naskah saja; Remake dan
  Gabungan menyusul di PR 3b) → durasi 15/30/45 detik, platform, karakter → Arif mengusulkan 3 angle dari knowledge base
  → klien memilih → Sekar menulis naskah per scene (visual, voiceover, teks layar, sumber KB per scene, patuh Aturan
  klaim dan kamus pelafalan) → Tari memeriksa → Persetujuan dengan skor cek dan estimasi kredit (140 kredit per 30
  detik mode hemat). Estimasi di atas batas per video menjadi `butuh_izin` dan hanya owner/admin yang melepasnya. QC
  untuk semua format kini hanya memakai aturan yang diisi tenant (Aturan klaim + kata terlarang di Pengaturan) dan
  data pribadi, bukan penilaian AI sendiri; ada cek pasti frasa diblok, larangan sebut, teks layar wajib, kemiripan
  hook 60 hari, dan angka tanpa sumber. Prompt dasar dan prompt video teks tidak lagi khusus buku. Render video hemat
  menyusul di PR 4 (video yang disetujui menunggu di "Sedang dibuat"; Naskah saja langsung siap). Migrasi `000023`:
  kolom `content_items.studio`, status `pilih_angle`, RPC `studio_submit`/`studio_pick_angle`/`studio_allow_cost`,
  `app.match_kb_chunks_in`, `app.similar_hook`, pg_trgm, pengaman `butuh_izin`. Tes `80_studio_wizard_test.sql`;
  e2e lokal mencakup alur Studio.

- Studio Video PR 2 (knowledge base & bersih-bersih): halaman **Knowledge base** (menu "Isi buku" berganti nama) kini
  netral untuk semua kategori produk: form **Info produk cepat** (nama, link, 1-5 fakta), 4 kartu dokumen inti (Info
  produk, Bukti klaim, Gaya kreatif, Playbook konten) dengan upload atau tulis langsung, peringatan bila info produk
  belum ada, pratinjau isi, tombol Proses ulang untuk dokumen gagal/macet, dan Hapus (owner/admin). Dihapus: jalur
  insight Analisa Video ke KB tenant (KB klien hanya diisi klien sendiri; menu admin Analisa Video tetap ada),
  job `sample_video` beserta tombol dan kemampuannya, serta label AI di caption (kolom `tenant_config.ai_label_text`
  dibiarkan; kolom `ai_label` di ekspor kini menandai konten AI agar toggle AI platform dinyalakan saat upload).
  Migrasi `000022`: `drop function admin_apply_video_insight_kb`. Tes `40_video_analysis_test.sql` diperbarui.

- Studio Video PR 1 (fondasi): halaman baru **Aturan klaim** (`/t/<slug>/aturan`, Claim Library) yang diisi tenant
  sendiri: klaim yang boleh (+ sakelar "wajib dari daftar"), overclaim yang diblok, larangan sebut, teks layar wajib,
  kamus pelafalan, kategori produk, dan tombol "Pakai contoh" per kategori. Hanya owner/admin yang mengubah. Kantor tim
  menampilkan peringatan selama aturan kosong (produksi tidak diblok). Migrasi `000021`: tabel `claim_rules`,
  `reference_videos`, `studio_characters` (RLS per tenant), kolom Studio di `content_items`/`assets`/`tenant_config`,
  format `video_scenes`, status `butuh_izin`, jenis KB `product/claims/creative/playbook`, serta dua pengaman: job
  render (`produce`, `render_visuals`, `sample_video`) hanya oleh owner/admin/approver dan job Studio hanya lewat RPC;
  status `approved` hanya oleh owner/admin/approver. Tes `70_studio_test.sql`.
- Tim & kemampuan: setiap karyawan AI menampilkan fitur yang bisa dipakai. Kartu di Kantor tim memuat chip kemampuan
  berstatus Siap / Butuh data / Gangguan / Terkunci / Segera; panel profil memuat daftar lengkap dengan link ke halaman
  tempat memakainya. Menu baru `tim` (semua karyawan per tim, saran rekrut) dan profil `tim/<id>` (kemampuan, tugas 30
  hari, tingkat berhasil, kredit terpakai, alur serah terima, tombol rekrut via WhatsApp). Data di `CAPABILITIES`
  (`catalog.ts`), status dihitung dari data tenant (`capability-state.ts`), dicek oleh `npm run check:workforce`.
- Biaya provider tidak lagi terlihat klien: Kantor tim dan Riset menampilkan kredit, bukan rupiah. Migrasi `000020`
  mencabut hak baca kolom biaya (`agent_runs.cost_idr/cost_usd/model/token`, `research_cache.cost_usd`,
  `tenant_limits.monthly_cost_cap_idr`) dari anggota tenant dan menambah RPC `tenant_credits_used` serta
  `tenant_research_budget`. Pesan batas biaya di `jobs.last_error` tidak lagi memuat angka rupiah.
- Workspace dua pintu (tahap 1-2): menu klien dan Kantor tim hanya menampilkan fitur dan karyawan yang aktif di
  `tenant_employees`; fitur milik karyawan yang tidak aktif menjadi 404 di pintu klien. Registri fitur di
  `src/lib/workspace/features.ts`, konteks `loadWorkspace`/`loadFeature` di `src/lib/workspace/context.ts`, dan isi
  13 halaman tenant dipindah ke `src/features/workspace/` supaya bisa dipakai pintu Pusat Kendali (tahap 3).
  Tanpa migrasi.
- Dokumentasi: `AGENTS.md` berisi aturan proyek untuk Cursor, Codex, dan Claude Code; `docs/SCHEMA.md`
  (ringkasan database); changelog ini.
- PR #23 (terbuka): Laras tidak lagi membuat topik dari dokumen uji; `book_research` menolak jalan bila isi
  pengetahuan kurang dari 2.000 karakter.

## 13 Desember 2026

### #28 Integrasi & API Key, divisi karyawan AI, pesan kunci ditolak
- Menu dan judul menjadi "Integrasi & API Key". Setiap baris tabel status punya tombol "Isi kunci" / "Ganti kunci"
  yang melompat ke kartu layanannya; kunci kosong atau ditolak tampil paling atas dengan label merah dan alasan jelas.
- Karyawan AI dikelompokkan per divisi di sidebar dan halaman Karyawan AI (`division` dan `DIVISIONS` di `catalog.ts`).
- Migrasi `000019`: hanya teks deskripsi kunci SnapGen dan HeyGen.

### #27 Integrasi: kunci SnapGen dan mesin video per tenant
- Halaman `/admin/integrasi` (alamat lama dialihkan) dibuka dengan kartu kunci per layanan, termasuk SnapGen
  (tes gratis lewat daftar model).
- Kotak "Mesin video AI" per tenant: super-admin bisa memindah tenant dari APIMart (default, sekitar Rp5 ribu per
  klip 8 detik) ke SnapGen Seedance 2.0 (sekitar Rp12,5 ribu di 480p, Rp25 ribu di 720p).
- `src/lib/video/snapgen.ts` membaca kunci lewat `getSecret()`; video SnapGen disalin ke penyimpanan tenant atau
  di-stream lewat `/api/media/[id]`.
- Migrasi `000018`: slot `SNAPGEN_API_KEY`, `admin_tenant_video` / `admin_set_tenant_video`, `tenant_config.video`
  dijaga `app.guard_platform_config`. Tes `50_snapgen_video_engine_test.sql`.

### #25 Analisa link video di Pusat Kendali
- Halaman `/admin/analisa-video`: tempel sampai 5 link TikTok/Instagram/YouTube; AI (Gemini lewat APIMart) menonton
  video dan memetakannya ke ide jualan karyawan AI, paket layanan, produk digital, dan bahan knowledge base.
  Bahan KB bisa dikirim langsung ke tenant pilihan.
- Setiap analisa mencatat biaya asli dan setara kredit.
- TikTok/Instagram memakai Apify (`APIFY_TOKEN`). Migrasi `000017` (awalnya bernomor `000015`, diganti nomornya
  karena bentrok dengan #26). Tes `40_video_analysis_test.sql`.

### #26 Pusat Kendali: dashboard owner, kredit, karyawan AI live, permintaan perubahan
- Super-admin langsung masuk `/admin`: Ringkasan bisnis, Kredit & pemakaian, Karyawan AI (ubah arahan dan model
  dengan pratinjau, riwayat versi, pulihkan), Permintaan perubahan (dengan screenshot). Tenant biasa mendapat
  halaman workspace yang rapi.
- Kunci provider disimpan di Supabase Vault dan dibaca worker lewat `app.provider_secrets()` (env Vercel jadi cadangan).
- Harga kredit sebagai pengaturan yang bisa diubah: Rp100 per kredit, markup teks x3, 30 kredit per gambar,
  150 kredit per video; jatah kredit per tenant.
- Kuota, routing AI, AI Twin, dan riset dipindah dari pengaturan tenant ke Pusat Kendali; database menolak
  perubahan dari non-admin.
- Migrasi `000015`, `000016`. Tes `20_platform_admin_test.sql`, `30_owner_console_test.sql`.

### #24 Simpan gambar dan video lewat Edge Function Supabase
- Edge Function `media-persist` menyalin file APIMart (link kedaluwarsa sekitar 24 jam) ke bucket `tenant-files`
  memakai kunci bawaan Supabase, jadi `SUPABASE_SECRET_KEY` di Vercel tidak wajib.
- Migrasi `000014`: jadwal `media-persist-sweep` tiap 5 menit, hanya bila ada file yang belum tersimpan.
  39 dari 39 gambar Fight For It tersimpan (75 MB).

## 12 Desember 2026

### #22 Contoh video AI lewat APIMart Veo 3.1 Lite
- Owner/admin tenant bisa membuat contoh video AI 8 detik (9:16, 720p) dari brief di Studio, sekitar Rp5 ribu per klip.
  Klip muncul di Studio dan disalin permanen ke `tenant-files`. Tidak dipublikasikan otomatis.
- Halaman Riset menampilkan hasil riset otomatis terakhir, termasuk sumber yang dilewati karena kunci kosong.
- Job `sample_video` dan format `video_ai`; migrasi `000013` (`video_ai`, kolom `tenant_config.video`).

### #21 Gambar otomatis + Persetujuan dan Studio dengan preview dan unduh
- Dimas membuat gambar feed, carousel, dan Stories otomatis setelah naskah lolos QC (APIMart image,
  sekitar $0,0175 per gambar); approver menyetujui gambar jadi.
- Persetujuan: preview, filter format, caption per platform, buat ulang gambar, catatan revisi wajib.
  Studio: tab Siap tayang / Sedang dibuat / Perlu tindakan, unduh file.
- Migrasi `000012`: kolom `position`, `storage_path`, `expires_at` dan provider `apimart`/`snapgen` di `assets`.

### #18 sampai #20 Karyawan AI sebagai tim
- #18: satu agent Claude Code per karyawan AI (`.claude/agents/`), katalog tunggal `src/lib/workforce/catalog.ts`,
  rekrutmen per tenant (migrasi `000011`, `tenant_employees`), cek `npm run check:workforce` di CI.
- #19, #20: persona Reyhan (konsultan), Wildan (landing page), Niko (web & SEO), prinsip pembagian tim, dan
  nama-nama itu di landing page.

### Landing page publik (commit langsung ke `main`, sebelum #18)
- Halaman publik serahin.ai dengan kuis 3 jalur, kalkulator hemat, katalog karyawan AI, headline "tim AI all-in-one",
  Karyawan Meta Ads (Bayu) dan Google Ads (Galih). Testimoni contoh hanya tampil di Preview, tersembunyi di Production.

## Sebelum 12 Desember 2026

PR #1 sampai #17: fondasi multi-tenant (skema, RLS, role `agent_runtime`, worker, pipeline konten, HeyGen,
riset Apify/YouTube, kantor, kuesioner dan acara, Leads & Closing dengan Hazna, perbaikan gateway AI). Lihat
riwayat PR di GitHub untuk detail.
