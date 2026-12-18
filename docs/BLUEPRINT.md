# Blueprint serahin.ai (acuan baku owner)

Diperbarui: 17 Des 2026 · Pemilik: Pak Ade (owner). Salinan repo dari Doc
[Blueprint serahin.ai](https://claude.ai/artifact/2v5bcWmFUCTrHuQVrAE725) (rev 18).

## Cara memakai file ini

- Baca file ini sebelum merancang atau mengubah fitur, bersama `AGENTS.md` dan `docs/WORKFORCE.md`.
  Berlaku untuk semua agen coding: Claude Code, Qwen Code, Hermes, Cursor, Codex.
- Arahan owner di sini adalah acuan baku. Arahan baru dari Pak Ade tidak dicatat sebagai catatan samping:
  dilebur ke bagian yang relevan di file ini lewat PR yang Pak Ade setujui, dan dicatat di Log keputusan owner.
- Kalau kode atau permintaan bertentangan dengan file ini, berhenti dan tanyakan ke Pak Ade sebelum membangun.
- Angka yang ditandai disetujui adalah keputusan owner. Angka lain (KPI, target) adalah titik awal yang
  boleh direvisi dari data nyata.
- Data per tenant (info bisnis, isi buku, aturan klaim) tidak ditulis di sini; tempatnya di database tenant.

## Prinsip yang tidak boleh dilanggar

- Satu codebase; tenant baru = baris data dan konfigurasi, bukan kode baru. Tidak ada yang spesifik klien di kode.
- Katalog karyawan (`src/lib/workforce/catalog.ts`) adalah sumber kebenaran karyawan, kemampuan dan penawaran.
- Semua yang tayang ke publik atau memakai uang menunggu persetujuan manusia.
- Afiliasi: komisi hanya dari penjualan yang dibayar, maksimal 2 tier, tanpa biaya daftar, tier 2 hanya dari
  penjualan langsung rekrutan, total komisi per transaksi paling tinggi 40% (pagar Permendag 70/2019).
- Agen coding bekerja lewat PR dengan pratinjau Vercel; hanya Pak Ade yang merge dan menerapkan migrasi.
  Agen tidak memegang kunci service Supabase production.
- Fitur yang sudah dibangun tidak disembunyikan karena integrasinya belum tersambung: tampilkan dengan status
  "belum tersambung" supaya terlihat apa yang perlu dikerjakan berikutnya.

## Log keputusan owner

| Tanggal | Keputusan |
| --- | --- |
| 15 Des 2026 | Semua arahan owner jadi acuan baku; tambahan dilebur ke blueprint ini, bukan catatan samping. |
| 15 Des 2026 | Fight For It didahulukan sampai launch buku 27 Des 2026; target dipakai Bu Siwi paling lambat 24 Des. |
| 15 Des 2026 | Target pasar diperluas: afiliator, penjual online, UMKM, bisnis jasa, kreator produk digital, agensi. |
| 15 Des 2026 | Angka afiliasi dan paket harga disetujui (lihat Skema afiliasi lengkap dan Target pasar per segmen). |
| 17 Des 2026 | Pusat Tahap 3 (halaman fitur tenant dan tab Karyawan di Pusat) disetujui untuk dikerjakan. |
| 17 Des 2026 | docs/BLUEPRINT.md ditulis ke repo sebagai memori semua agen coding. |
| 17 Des 2026 | Semua sosmed dikelola dari satu grup sidebar "Kanal & Publikasi" milik Nathan (Kalender, Antrean tayang, Akun terhubung, Kinerja), menggantikan menu Kalender & jadwal tayang dan menu Instagram terpisah. Platform = akun yang disambung, bukan menu sendiri. |
| 17 Des 2026 | Sambungan posting otomatis campuran: setiap platform bisa lewat jalur resmi (aplikasi milik serahin) atau layanan perantara. Sampai tersedia, platform lain tetap ekspor manual. |
| 17 Des 2026 | Kanal v1 dibangun sekarang tanpa migrasi dan tanpa biaya API; navigasi dashboard didesain ulang (PR #70). |

## Yang sengaja tidak dibangun

- Komisi dari biaya daftar atau rekrutmen, dan afiliasi lebih dari 2 tier.
- Login ke akun marketplace klien (Shopee, TikTok Shop) dengan password klien; hanya lewat API partner resmi.
- Posting otomatis untuk format yang belum lolos 30 hari tanpa koreksi besar, atau tanpa izin API platform.
- Deploy atau migrasi production tanpa review Pak Ade.

## Visi owner sebagai acuan baku

serahin.ai adalah marketplace karyawan AI untuk pasar Indonesia yang memangkas biaya operasional, dan sekaligus membuktikan dirinya dengan memasarkan dirinya sendiri. Semua arahan Pak Ade di bawah ini adalah acuan tetap; tambahan baru dilebur ke rancangan ini, bukan ditempel sebagai catatan samping.

### Pilar 1. Marketplace karyawan AI

- Target: afiliator, penjual online (kosmetik, kecantikan, kesehatan, produk digital), UMKM konvensional, bisnis jasa, penulis dan kreator produk digital, serta agensi marketing. Rinciannya ada di bagian Target pasar per segmen.
- Klien memilih karyawan AI di dashboard; serahin merekomendasikan karyawan berikutnya sesuai progres tenant.
- Onboarding 3 jalur: produk fisik per kategori, produk digital yang sudah ada, atau belum punya produk (tim AI membuat dan menjualkan produknya).
- Karyawan AI tidak hanya dijual, tapi menghasilkan output nyata lewat otomasi.
- Bahasa dan konteks Indonesia di semua layar.

### Pilar 2. Affiliate sejak hari pertama

- Setiap klien, termasuk yang baru trial, melihat semua fitur karyawan dan boleh menjual produk serahin: ebook, video tutorial, skill, karyawan AI.
- Komisi 2 tier saja. Ada setelan default; persentase bisa custom per afiliator sesuai perjanjian, dan afiliator khusus bisa dapat komisi lebih besar.

### Pilar 3. Pusat Kendali (dashboard owner)

- Semua karyawan yang pernah dibangun tampil di pusat, bukan hanya di dashboard tenant.
- Tiap karyawan bisa dibuka, diedit, ditambah fitur, direvisi dan dites langsung, seperti sidebar agen dan artifact di Claude.
- Pusat menampilkan fitur yang sama dengan tenant (termasuk knowledge base) dan bisa mengatur semua karyawan dan setelan tiap tenant. Dashboard tenant /t/\[slug\] = tampilan klien dengan karyawan aktifnya saja.
- Integrasi GitHub dan Supabase. Pengeditan kode tidak terkunci ke Claude: agen coding lain (Qwen, Hermes) juga bisa bekerja di repo yang sama.

### Pilar 4. Landing page per karyawan dan divisi

- Tiap karyawan AI dan tiap divisi punya landing page sendiri. Contoh divisi Marketing Strategik: tim riset, tim konten, tim produksi video, tim publisher.

### Pilar 5. Marketing otonom dari Pusat Kendali

- Pusat menjalankan marketing serahin sendiri: TOFU/MOFU/BOFU, mengelola semua akun sosmed, membangun awareness.
- Dimulai dengan 1-2 karyawan atau produk digital siap jual; hasilnya menjadi studi kasus terbukti untuk dijual ke klien.
- serahin juga menjual produk digitalnya sendiri sebagai pemasukan kedua, dengan perencanaan, pembuatan, marketing dan keuangan di satu dashboard.

### Pilar 6. Model bisnis tenant custom

- Tenant custom (Fight For It, Jangkar) dibahas langsung dengan Pak Ade dan dihargai terpisah dari harga publik. Fight For It Rp40 juta (20/10/10 selama 3 bulan); Jangkar sekitar Rp50 juta 3 bulan pertama, lalu bagi hasil 40% Pak Ade dan 60% pemilik Jangkar dari pendapatan sistem dikurangi biaya.
- Bulan ke-4 dan seterusnya: harga per output atau per jumlah karyawan AI, dan bisa dipakai ulang untuk produk klien lainnya.
- Rencana lanjutan: koneksi Shopee dan TikTok Shop untuk audit toko, dengan Vemora Manjakani sebagai tenant pertama.

### Fokus sekarang

Tenant Fight For It didahulukan. Buku Bu Siwi launching 27 Desember 2026, dan klien harus bisa memakai serahin secara live sebelum itu.


## Peta kelayakan

Dari 16 bagian visi, 6 bisa dibangun sekarang dengan mesin yang ada, 6 bisa dengan syarat, dan 4 belum realistis atau tidak disarankan. Yang belum realistis kebanyakan karena aturan hukum atau aturan platform, bukan karena teknologinya.

| Bagian visi | Kelayakan | Alasan singkat |
| --- | --- | --- |
| Fight For It dipakai live oleh klien sebelum 27 Des | Bisa sekarang | Semua menu yang dibutuhkan sudah live. Yang kurang adalah data (akun Bu Siwi, info bisnis, isi buku, aturan klaim) dan satu putaran konten nyata. |
| Pusat menampilkan fitur tenant dan mengatur karyawan per tenant | Bisa sekarang | Sudah dirancang (Tahap 3 audit): halaman fitur tenant di Pusat, tab Karyawan, 2 migrasi. Disetujui Pak Ade 17 Des 2026, sedang dikerjakan. |
| Semua karyawan tampil di Pusat dengan arahan, versi dan rollback | Bisa sekarang | Daftar karyawan dan arahan live sudah ada; tinggal ditambah tenant pemakai dan status kemampuan per karyawan. |
| Landing page per karyawan dan per divisi | Bisa sekarang | Satu template yang dibangkitkan dari katalog (nama, tugas, kemampuan, harga). Karyawan baru otomatis punya halaman. |
| Afiliasi 2 tier dengan komisi default dan custom | Bisa sekarang | Tabel dan logika standar. Syaratnya satu: komisi hanya dari penjualan yang dibayar. |
| Agen coding lain (Qwen, Hermes) bekerja di repo | Bisa sekarang | AGENTS.md sudah dibaca Cursor, Codex dan Claude Code. Qwen Code punya GitHub Action resmi; Hermes Agent open source dan bisa jalan di VPS. |
| Uji coba karyawan langsung dari Pusat seperti artifact | Bisa dengan syarat | Bisa untuk arahan dan prompt (jalan di data contoh, biaya terlihat). Mengubah tampilan atau fitur tetap lewat kode, jadi alurnya Minta perubahan → PR → pratinjau Vercel → Pak Ade merge. |
| Trial bisa melihat semua fitur dan langsung berjualan | Bisa dengan syarat | Syarat: kuota kredit trial dibatasi supaya biaya AI tidak bocor, dan komisi baru cair setelah pembeli membayar. |
| Pembayaran dan langganan otomatis | Bisa dengan syarat | Syarat: akun merchant Mayar aktif (rencana 13 Des), pindah ke Xendit saat perlu bagi hasil otomatis. Afiliasi bergantung pada ini. |
| Marketing otonom serahin (TOFU, MOFU, BOFU) | Bisa dengan syarat | Riset, naskah, video dan jadwal bisa otomatis. Posting otomatis butuh izin platform: Instagram hanya akun bisnis atau kreator, maksimal 50 post per 24 jam; TikTok sebelum lulus audit hanya bisa posting privat. |
| Komisi khusus lebih besar untuk afiliator tertentu | Bisa dengan syarat | Syarat: perjanjian tertulis per afiliator dan PPh 21 dipotong saat komisi dibayar. |
| Koneksi Shopee dan TikTok Shop untuk audit toko | Bisa dengan syarat | Syarat: API partner resmi dengan registrasi perusahaan. Bukan untuk bulan ini. |
| Komisi dari biaya daftar atau rekrutmen, atau lebih dari 2 tier | Belum realistis | Dilarang: Permendag 70/2019 Pasal 30 menyebut komisi dari iuran atau rekrutmen sebagai skema piramida. Rancangan ini tidak membangunnya. |
| Marketing 100% tanpa manusia di semua akun sosmed | Belum realistis | Akun pribadi tidak punya API resmi, TikTok publik butuh audit, dan agen AI rata-rata masih gagal 1 dari 3 tugas kompleks. Persetujuan manusia untuk posting tetap dipakai. |
| Agen coding mengubah production tanpa review | Belum realistis | Satu kesalahan bisa memutus semua tenant. Semua agen bekerja lewat PR, cek otomatis dan pratinjau, lalu Pak Ade yang merge dan menerapkan migrasi. |
| Semua karyawan Growth (iklan Meta dan Google, landing page Wildan) aktif untuk FFI sebelum 27 Des | Belum realistis | Tujuh karyawan Growth masih berstatus segera (belum dibangun). Dua belas hari tidak cukup tanpa mengorbankan kualitas launch. |

Catatan hukum: ini rangkuman aturan dari sumber resmi, bukan nasihat hukum. Sebelum program afiliasi dibuka untuk publik, wajib satu sesi dengan konsultan hukum.


## Prioritas berurutan

Urutannya satu jalur: Fight For It live dan dipakai Bu Siwi paling lambat 24 Des, lalu Pusat Kendali lengkap, lalu afiliasi bersama pembayaran, lalu landing page per karyawan, lalu marketing otonom dengan serahin sebagai tenant sendiri. Tiap tahap memakai ulang hasil tahap sebelumnya, jadi tidak ada kode yang dibuang.

### Prioritas 0. Fight For It live (16 sampai 24 Des)

Target: 24 Des Bu Siwi memakai dashboardnya sendiri, dan konten launch H-3 sampai H+3 sudah disetujui dan terjadwal. Tiga hari sebelum 27 Des jadi cadangan untuk perbaikan.

1. **Akun klien (16 Des):** Bu Siwi diundang lewat Pengaturan sebagai anggota tenant. Ini langkah Pak Ade, karena undangan terkirim ke email Bu Siwi.
2. **Bahan bisnis (16-18 Des):** jawaban kuesioner Google Form Bu Siwi diimpor ke info bisnis (target 17 dari 17) dan ke knowledge base; aturan klaim dasar diisi supaya Tari punya pegangan.
3. **Satu putaran konten nyata (18-20 Des):** riset Laras, rencana Arif, naskah Sekar, QC Tari, persetujuan Bu Siwi, video mode hemat Dimas, jadwal Nathan, ekspor CSV. Setiap bug yang muncul diperbaiki di putaran ini.
4. **Kalender launch (20-22 Des):** konten H-7 sampai H+3 (sekitar 10 konten) disetujui dan terjadwal; tayang lewat ekspor CSV atau diunggah manual, tanpa menunggu API sosmed.
5. **Penjualan siap (20-22 Des):** kit WhatsApp Hazna dan urutan follow-up Aiza untuk pembeli buku; halaman acara dan RSVP dicek; nomor WhatsApp dipasang di tombol WA.
6. **Pusat Tahap 3 (21-23 Des):** halaman fitur tenant dan tab Karyawan di Pusat, supaya Pak Ade mengoperasikan Fight For It dari Pusat. Ini bukan penghalang launch, karena Pak Ade sudah pemilik di /t/fight-for-it.
7. **Uji terima (24 Des):** Bu Siwi masuk, melihat hanya karyawannya, menyetujui satu konten, dan menerima satu video jadi.

Yang sengaja tidak dikerjakan sebelum 27 Des: iklan Meta dan Google, tayang otomatis, afiliasi, pembayaran. Semuanya tidak dibutuhkan untuk launch buku dan bisa merusak fokus.

### Prioritas 1. Pusat Kendali lengkap dan alur multi-agen (28 Des sampai 9 Jan)

- Ruang karyawan di Pusat: profil, arahan dengan versi, kemampuan, tenant pemakai, dan uji coba di data contoh.
- Tombol Minta perubahan yang membuat issue GitHub; Claude Code, Qwen Code atau Hermes mengerjakan lewat PR dengan pratinjau Vercel; Pak Ade merge.
- File docs/BLUEPRINT.md di repo sebagai memori semua agen coding (file ini, 17 Des).
- Mulai 2 Jan: tenant serahin dibuat dan konten organik tingkat L1 berjalan (1 video per hari, Pak Ade setujui), supaya bukti kerja dan bahan kit afiliator sudah terkumpul saat landing page dan afiliasi dibuka.

### Prioritas 2. Pembayaran, trial dan afiliasi 2 tier (Jan minggu 2-3)

- Pembayaran Mayar untuk paket Starter, Divisi dan produk digital; coba gratis 14 hari dengan 300 kredit dan pendaftaran mandiri.
- Afiliasi v1 sesuai Skema afiliasi lengkap: kode otomatis untuk semua akun termasuk coba gratis, atribusi 60 hari yang terkunci saat daftar, buku besar komisi, pencairan bulanan dengan PPh 21, dan kit promosi mingguan.
- Studi kasus Fight For It jadi bahan jualan pertama para afiliator.

### Prioritas 3. Landing page per karyawan dan divisi (Jan minggu 4)

- Satu template dari katalog untuk 4 jenis halaman: /karyawan/\[id\], /divisi/\[tim\], /fitur/\[kemampuan\] dan /untuk/\[segmen\], ditambah konsultan rekrutmen AI gratis sebagai lead magnet. Setiap halaman membawa kode afiliasi dan tombol coba gratis atau WhatsApp.

### Prioritas 4. Marketing otonom serahin (Feb)

- serahin menjadi tenant ketiga dengan divisi Marketing Strategik, memakai karyawan yang sama dengan klien.
- Mulai dari draf otomatis dengan persetujuan Pak Ade, naik ke jadwal otomatis setelah 30 hari tanpa koreksi besar.

### Sesudahnya

Tenant JOS (naik ke depan begitu kontrak Jangkar diteken, karena itu pendapatan berulang), karyawan Growth (Wildan, Bayu, Galih, Brham, Niko), lalu koneksi Shopee dan TikTok Shop lewat API partner dengan Vemora sebagai tenant pertama.


## Target pasar per segmen

Pasarnya besar dan belum tergarap: Indonesia punya sekitar 64,2 juta UMKM dan 25 juta di antaranya sudah berjualan di e-commerce (Kementerian UMKM, Nov 2025), tapi menurut Menteri UMKM lebih dari 90% belum memakai AI secara optimal (Jul 2026). Survei UKMIndonesia (204 responden, 2025) menunjukkan yang sudah memakai AI paling banyak untuk ide, gambar promosi dan video promosi, dengan hambatan utama tidak bisa menulis prompt dan biaya langganan. Itu persis celah serahin: klien tidak perlu belajar prompt, karyawan AI yang bekerja dan klien cukup menyetujui.

Pesaing lokal menjual alat, bukan hasil kerja. TanyAIku (Rp99rb per bulan, Nov 2026) dan Redpumpkin (mulai Rp200rb) fokus membalas chat; SleekFlow Pro Rp1,8 juta per bulan untuk agen chat. serahin menjual satu tim yang menghasilkan konten, video, jadwal tayang dan closing WhatsApp, jadi posisinya adalah pengganti biaya staf, bukan aplikasi tambahan.

**Paket yang dipakai semua segmen** (disetujui Pak Ade 15 Des 2026, satu struktur untuk semua):

- **Coba gratis:** 14 hari, 300 kredit, tanpa kartu. Semua karyawan terlihat, dan akun langsung punya tautan afiliasi.
- **Starter, Rp299rb per bulan:** 1 karyawan aktif dan 3.000 kredit (setara harga kredit Rp100).
- **Divisi, Rp999rb per bulan:** satu tim lengkap (3 sampai 5 karyawan dalam satu divisi) dan 10.000 kredit.
- **Dikerjakan bersama:** harga lewat meeting dengan Pak Ade, contohnya Fight For It Rp40 juta untuk 3 bulan. Harga ini tidak ditampilkan di landing page.

| Segmen | Masalah utama | Karyawan atau divisi | Paket awal | Pesan jualan | Saluran utama | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Afiliator Shopee dan TikTok Shop | Harus mengunggah banyak video setiap hari; ide, naskah dan edit memakan waktu | Laras (riset tren), Sekar (naskah), Dimas (video), Nathan (jadwal) | Starter, naik ke Divisi Konten | "Konten affiliate setiap hari tanpa begadang edit" | TikTok, grup dan komunitas affiliate, sesama afiliator serahin | Bisa sekarang (tayang lewat ekspor CSV atau unggah manual) |
| Penjual online kecantikan, kesehatan, produk digital | Konten, iklan dan chat closing dikerjakan sendiri; risiko klaim berlebihan | Divisi Konten (Arif, Sekar, Tari untuk cek klaim, Dimas) dan Divisi Closing (Hazna, Aiza) | Divisi | "Satu tim marketing dan closing, gajinya kurang dari satu admin" | Meta Ads, TikTok, komunitas seller | Konten dan closing bisa sekarang; iklan bisa dengan syarat (Bayu dan Galih masih segera) |
| UMKM konvensional (kuliner, toko, retail offline) | Tidak punya waktu dan keahlian media sosial; tidak bisa prompt | Arif (rencana), Sekar (naskah), Dimas (video), Hazna (balasan WA) | Starter | "Tidak perlu belajar AI. Karyawan AI yang kerja, Anda cukup setuju" | Facebook, WhatsApp, komunitas dan program pendampingan UMKM | Bisa dengan syarat: onboarding harus disederhanakan untuk pemilik yang awam |
| Bisnis jasa (klinik, terapi, salon, kursus, konsultan, travel) | Chat calon pelanggan lambat dibalas, tidak di-follow up, konten edukasi tidak konsisten | Divisi Closing (Nadia, Hazna, Aiza), Sekar untuk konten edukasi, Tari untuk cek klaim kesehatan | Divisi | "Tidak ada calon pelanggan yang lupa di-follow up" | Google, Instagram, WhatsApp, rekomendasi | Draf balasan dan follow-up bisa sekarang; balasan WA otomatis bisa dengan syarat (WhatsApp Business API) |
| Penulis, kreator kursus dan produk digital | Launch butuh konten, halaman acara dan follow-up pembeli dalam waktu singkat | Rantai lengkap seperti Fight For It, termasuk halaman acara dan RSVP | Dikerjakan bersama, lalu Divisi | "Launch buku atau kelas Anda dijalankan satu tim AI" | Studi kasus Fight For It, komunitas penulis dan kreator | Bisa sekarang (terbukti di Fight For It) |
| Agensi dan freelancer marketing | Ingin menambah klien tanpa menambah orang | Semua divisi, dipakai untuk klien mereka | Mulai sebagai afiliator khusus, lalu paket agensi | "Layani 3 kali lebih banyak klien dengan tim yang sama" | LinkedIn, komunitas digital marketer | Bisa dengan syarat: butuh banyak tenant per agensi di Pusat (setelah P1) |

**Rekomendasi:** segmen pertama yang dikejar setelah Fight For It adalah penjual online kecantikan, kesehatan dan produk digital, karena butuhnya konten plus closing (harga Divisi), uangnya ada untuk iklan, dan studi kasus Fight For It paling dekat dengan mereka. Afiliator diperlakukan dua arah: pembeli paket Starter sekaligus saluran penjualan untuk semua segmen lain. Bisnis jasa masuk berikutnya, dengan Rumah Terapi Ummi Fitri sebagai calon studi kasus jasa.

## Skema afiliasi lengkap

Semua angka di bagian ini disetujui Pak Ade pada 15 Des 2026 dan menjadi acuan saat afiliasi dibangun di P2. Aturan inti yang tidak boleh berubah, supaya serahin tidak dianggap money game: komisi hanya dari pembayaran nyata atas produk serahin, tidak ada biaya daftar, paling banyak 2 tier, tier 2 hanya dari penjualan langsung rekrutan (bukan dari merekrut), dan total komisi per transaksi paling tinggi 40% dari nilai penjualan, mengikuti batas Permendag 70/2019 Pasal 17 sebagai pagar aman.

### Alur daftar

1. Siapa pun yang mendaftar, termasuk akun coba gratis, otomatis punya kode afiliasi dan menu Afiliasi di dashboard.
2. Tautan utama berbentuk serahin.ai/?ref=KODE, dan setiap landing page punya tautan sendiri dengan kode yang sama.
3. Afiliator langsung mendapat kit promosi siap pakai (lihat di bawah) tanpa persetujuan admin.
4. Komisi mulai tercatat saat pembeli membayar. Data pencairan (rekening atau e-wallet, NIK atau NPWP) baru diminta saat saldo pertama mencapai batas pencairan.
5. Afiliator yang ingin merekrut memakai tautan rekrut serahin.ai/mitra?ref=KODE; rekrutan langsung menjadi tier 2 di bawahnya.

### Komisi default per produk

| Produk | Tier 1 | Tier 2 | Berulang atau sekali | Contoh komisi tier 1 |
| --- | --- | --- | --- | --- |
| Langganan Starter dan Divisi | 25% | 5% | Berulang selama 12 bulan pertama pelanggan | Starter Rp299rb: Rp74.750 per bulan, sekitar Rp897rb per pelanggan per tahun |
| Produk digital (ebook, video tutorial, paket skill) | 35% | 5% | Sekali per pembelian | Produk Rp199rb: Rp69.650 |
| Top-up kredit | 10% | 0% | Setiap top-up dalam 12 bulan pertama pelanggan | Top-up Rp500rb: Rp50rb |
| Paket dikerjakan bersama (harga meeting) | 10% | 2% | Per termin yang dibayar | Rp40 juta: Rp4 juta |
| Coba gratis tanpa pembayaran | 0% | 0% | Tidak ada komisi per pendaftar, supaya tidak ada pendaftaran palsu | - |

Angka 25% berulang ada di tengah kisaran program SaaS dua tier (20-30% untuk tier 1, 5-10% untuk tier 2). Systeme.io memberi 60% seumur hidup, tapi itu ditopang margin perangkat lunak murni; serahin punya biaya AI per output, jadi 12 bulan lebih aman. Produk digital diberi angka lebih tinggi karena marginnya paling besar, dan 35% + 5% pas di batas 40%.

### Komisi khusus dari Pak Ade

- Pak Ade bisa memberi persentase khusus per afiliator di Pusat (misalnya mitra besar atau agensi), lengkap dengan tanggal mulai dan berakhir.
- Komisi berulang seumur hidup hanya lewat persentase khusus, tidak pernah sebagai default.
- Sistem menolak setelan apa pun yang membuat tier 1 + tier 2 lebih dari 40% pada satu transaksi.

### Atribusi

- Klik tautan menyimpan kode selama 60 hari, dan klik terakhir yang menang.
- Begitu pengunjung mendaftar coba gratis, akunnya terkunci ke afiliator itu dan tidak bisa ditimpa klik lain. Ini menghargai afiliator yang membawa orang sampai mendaftar, walaupun pembayarannya terjadi bulan depan.
- Pendaftaran tanpa tautan tetap bisa diisi kode afiliasi secara manual dalam 7 hari pertama.

### Tahan, refund dan pencairan

- Komisi tertahan 30 hari sejak pembayaran. Refund langganan berlaku 7 hari, jadi masa tahan menutupnya dengan aman.
- Refund atau chargeback di masa tahan membatalkan komisi. Jika sudah cair, jumlahnya dipotong dari saldo berikutnya.
- Pencairan setiap tanggal 10 untuk saldo yang sudah lewat masa tahan, minimal Rp100rb. Versi pertama dibayar manual setelah Pak Ade menyetujui di Pusat; transfer otomatis lewat Xendit menyusul.
- PPh 21 komisi bukan pegawai dipotong saat dibayar: tarif Pasal 17 dikali 50% bruto, jadi sekitar 2,5% untuk lapisan penghasilan pertama. Bukti potong tersedia di dashboard.
- Komisi tier 2 hanya dibayar jika perekrutnya masih aktif menjual (minimal satu penjualan langsung dalam 90 hari terakhir). Ini menegaskan bahwa uang datang dari penjualan, bukan dari jaringan.

### Dashboard afiliator

- Angka utama: klik, pendaftar coba gratis, pembeli, komisi tertahan, siap cair dan sudah dibayar.
- Tautan per halaman dan per karyawan, dengan tombol salin dan QR.
- Daftar rekrutan tier 2 dengan nama dan penjualan mereka saja.
- Kit promosi dan riwayat pencairan beserta bukti potong.

Di Pusat, Pak Ade melihat semua afiliator, rencana komisi default, persentase khusus, antrian persetujuan pencairan, dan tanda kecurangan.

### Anti-curang

- Rujuk diri sendiri ditolak (email, nomor HP atau metode bayar yang sama).
- Satu identitas satu akun afiliasi, dicek dengan NIK saat pencairan pertama.
- Afiliator dilarang memasang iklan dengan kata kunci merek serahin dan dilarang menjanjikan penghasilan.
- Pola refund tinggi dari satu afiliator otomatis menahan saldonya untuk ditinjau.

### Kit promosi

Kit ini dibuat oleh karyawan serahin sendiri, jadi sekaligus bukti produk. Isinya per produk: 20 hook, 10 caption, 5 naskah video pendek, 3 video demo, banner feed dan story, template pesan WhatsApp, FAQ dan daftar klaim yang dilarang, serta studi kasus Fight For It. Kit diperbarui setiap minggu dari konten terbaik serahin.

### Data yang dibutuhkan

Tabel baru: affiliates, affiliate\_relations, commission\_plans, affiliate\_overrides, referral\_touches, orders, commissions (buku besar dengan status tertahan, siap, dibayar, batal) dan payouts. Semuanya dibangun bersama pembayaran Mayar di P2, karena komisi tidak bisa dihitung tanpa data pembayaran.

**Status:** alur daftar, kode, atribusi, buku besar dan dashboard bisa dibangun begitu pembayaran Mayar jalan. Pencairan otomatis bisa dengan syarat (akun Xendit). Syarat dan ketentuan afiliasi sebaiknya dibaca konsultan hukum sebelum dibuka ke publik.

## Landing page per fitur, karyawan, divisi dan segmen

Satu template, empat jenis halaman, semuanya dibangkitkan dari katalog karyawan yang sudah ada (EMPLOYEES, CAPABILITIES, OFFERS). Menambah karyawan baru otomatis menambah halamannya, jadi tidak ada halaman yang dibuat tangan.

| Jenis halaman | Rute | Untuk siapa | Sumber data |
| --- | --- | --- | --- |
| Karyawan | /karyawan/\[id\] | Pengunjung yang mencari satu tugas, misalnya "pembuat video jualan" | Satu karyawan di katalog |
| Divisi | /divisi/\[tim\] | Pemilik yang ingin satu tim lengkap | Semua karyawan dalam satu tim |
| Fitur | /fitur/\[kemampuan\] | Pencarian Google untuk satu kemampuan, misalnya "jadwal posting otomatis" | Satu kemampuan di katalog |
| Segmen | /untuk/\[segmen\] | Iklan dan afiliator yang menyasar satu segmen | Pesan, masalah dan karyawan dari tabel segmen di atas |

### Struktur baku setiap halaman

1. **Hook:** satu kalimat hasil yang diinginkan pembeli, dengan subjudul siapa yang mengerjakan.
2. **Keresahan:** tiga masalah yang dikenali pembeli, dalam kata-kata mereka.
3. **Solusi:** apa yang dikerjakan karyawan atau divisi ini setiap hari, sebagai daftar tugas, bukan fitur.
4. **Cara kerja:** tiga langkah (pilih karyawan, isi info bisnis, setujui hasil).
5. **Contoh hasil:** naskah, video atau rencana nyata yang dibuat karyawan itu.
6. **Bukti:** studi kasus Fight For It dan angka nyata. Testimoni contoh tetap disembunyikan di halaman live sampai ada testimoni asli.
7. **Harga:** dari OFFERS, dengan perbandingan biaya staf.
8. **Pengurang risiko:** coba gratis 14 hari tanpa kartu.
9. **FAQ dan keberatan:** keamanan data, siapa yang menyetujui sebelum tayang, cara berhenti.
10. **Ajakan:** tombol Coba gratis dan WhatsApp, menempel di bawah layar di HP.

Karyawan berstatus segera (Reyhan, Wildan, Bayu, Galih, Brham, Niko) tetap punya halaman, tapi tombolnya menjadi Daftar tunggu. Daftar tunggu itu mengukur permintaan sebelum dibangun.

### Teknis bersama

- Struktur dan desain ada di kode (satu komponen), sedangkan teks hook, keresahan dan FAQ disimpan per halaman dan bisa diedit di Pusat. Draf teksnya ditulis Sekar dan dicek Tari, lalu Pak Ade setujui.
- Setiap halaman membaca ?ref= lalu menyimpannya 60 hari, dan semua tombol membawa kode itu ke pendaftaran. Dashboard afiliator membuat tautan untuk setiap halaman.
- UTM dan pixel Meta serta Google dipasang sekali di template, jadi data iklan per halaman langsung terbaca nanti oleh Bayu dan Galih.
- Halaman statis supaya cepat di HP, dengan judul dan deskripsi SEO per halaman.

### Contoh: Divisi Marketing Strategik

- **Hook:** "Satu divisi marketing lengkap yang riset, menulis, membuat video dan menjadwalkan konten Anda setiap hari."
- **Keresahan:** konten tidak konsisten karena pemiliknya sibuk; menggaji tim konten, editor dan admin terlalu mahal; ide habis dan tidak tahu konten mana yang laku.
- **Tim dan tugasnya:** Riset (Laras dan Bima) mencari tren dan pertanyaan pembeli; Konten (Arif membuat rencana, Sekar menulis naskah, Tari mengecek klaim); Produksi Video (Dimas); Publisher (Nathan menjadwalkan); Pengukuran (Brham, segera) membaca hasil.
- **Contoh hasil:** satu minggu konten Fight For It, dari riset sampai video jadi.
- **Harga:** paket Divisi Rp999rb per bulan, dibandingkan gaji beberapa staf konten.
- **Ajakan:** Coba gratis 14 hari, atau tanya lewat WhatsApp. Kode ?ref= afiliator ikut di kedua tombol.

**Status:** template dan halaman karyawan, divisi dan fitur bisa dibangun sekarang (P3). Halaman segmen bisa sekarang untuk teksnya, tapi baru bernilai penuh setelah iklan jalan. Tombol coba gratis bisa dengan syarat: butuh alur daftar mandiri dan kuota kredit trial (P2).

## Skema serahin memasarkan dirinya sendiri

serahin dibuat sebagai tenant sendiri dengan Divisi Marketing Strategik dan Divisi Closing, memakai karyawan, dashboard dan aturan persetujuan yang sama dengan klien. Semua yang berhasil di tenant serahin menjadi bukti di landing page dan bahan kit afiliator; semua bug yang ditemukan diperbaiki sebelum klien merasakannya.

### Funnel dan pemilik tugas

| Tahap | Tujuan | Isi | Karyawan pemilik |
| --- | --- | --- | --- |
| TOFU | Dikenal oleh pemilik bisnis dan afiliator | Video pendek edukasi: biaya staf vs karyawan AI, "tanpa perlu prompt", di balik layar Fight For It, satu tugas bisnis yang bisa diserahkan per video | Laras (riset tren), Arif (rencana), Sekar (naskah), Dimas (video), Nathan (jadwal) |
| MOFU | Mengubah penonton menjadi kontak | Konsultan rekrutmen AI gratis, ebook gratis, studi kasus, live demo bulanan | Reyhan (pintu masuk, segera; sementara formulir), Sekar untuk ebook dan studi kasus |
| BOFU | Mengubah kontak menjadi pembeli | Coba gratis 14 hari, balasan WhatsApp, follow-up terjadwal, penawaran sebelum trial habis | Hazna (balasan dan closing WA), Aiza (follow-up) |
| Setelah bayar | Pelanggan bertahan dan menambah karyawan | Laporan bulanan, rekomendasi karyawan berikutnya sesuai progres, ajakan menjadi afiliator | Citra dan Wulan (Growth), Brham (pengukuran, segera) |

### Ritme konten per saluran

- **TikTok, Instagram Reels, YouTube Shorts:** 1 video per hari. Satu video yang sama dipakai di tiga saluran.
- **Instagram feed:** 3 carousel per minggu (studi kasus, perbandingan biaya, daftar tugas yang bisa diserahkan).
- **Facebook:** 3 posting per minggu, untuk menjangkau pemilik UMKM yang lebih banyak di Facebook.
- **LinkedIn akun Pak Ade:** 2 posting per minggu, untuk agensi dan bisnis jasa.
- **YouTube panjang:** 1 demo setiap 2 minggu, sekaligus bahan untuk dipotong menjadi video pendek.
- **WhatsApp:** 1 pesan per minggu ke daftar kontak yang setuju menerima, berisi tips dan studi kasus.

Semua dimulai di tingkat otonomi L1: karyawan membuat draf, Pak Ade menyetujui di dashboard, lalu diunggah lewat ekspor CSV atau manual. Waktu persetujuan Pak Ade ditargetkan paling lama 20 menit per hari.

### Lead magnet

Lead magnet utama adalah **konsultan rekrutmen AI gratis**: pengunjung menjawab 5 pertanyaan soal bisnisnya, lalu mendapat rekomendasi karyawan AI, perkiraan hemat biaya per bulan dan tautan coba gratis dengan karyawan itu sudah dipilih. Pendamping keduanya adalah ebook "30 Tugas Bisnis yang Bisa Diserahkan ke Karyawan AI", yang versi lengkapnya juga bisa dijual sebagai produk digital afiliasi.

### Dari coba gratis ke bayar

1. Hari 0: daftar, pilih karyawan dari hasil konsultan, isi info bisnis singkat.
2. Hari 1: karyawan menghasilkan output pertama (rencana dan satu naskah) supaya klien langsung melihat kerja nyata.
3. Hari 3: Aiza mengirim pesan berisi hasil yang sudah dibuat dan satu tips.
4. Hari 7: ajakan live demo atau panggilan singkat dengan Hazna.
5. Hari 12: penawaran bonus 1.000 kredit jika membayar sebelum trial berakhir.
6. Hari 14: trial berakhir; hasil kerja tetap tersimpan 30 hari supaya klien tidak kehilangan apa pun saat membayar belakangan.

### Peran afiliator

Afiliator adalah saluran distribusi utama di luar konten serahin sendiri. Setiap minggu mereka menerima kit promosi baru dari konten terbaik serahin, ada live khusus afiliator setiap bulan, dan papan peringkat penjualan. Target awal: 50 afiliator aktif (minimal satu penjualan) dalam 90 hari setelah afiliasi dibuka.

### KPI (usulan, dihitung di dashboard tenant serahin)

| Ukuran | Target 90 hari pertama |
| --- | --- |
| Kontak dari konsultan dan ebook | 100 per minggu |
| Pendaftar coba gratis | 40 per minggu |
| Coba gratis menjadi bayar | 15% atau lebih |
| Pelanggan berhenti di bulan pertama | Di bawah 10% |
| Penjualan lewat afiliator | 40% dari pelanggan baru |
| Draf yang disetujui tanpa koreksi besar | 80% atau lebih (syarat naik ke L2 dan L3) |

Angka ini titik awal, bukan janji. Setelah 30 hari berjalan, target direvisi dari data nyata.

### Jalan ke studi kasus terbukti

1. Catat angka awal sebelum mulai: berapa jam dan biaya untuk konten per bulan, jumlah konten, kontak dan penjualan.
2. Jalankan karyawan AI selama 30 hari tanpa mengubah cara ukur.
3. Bandingkan: jumlah konten, biaya per konten, kontak, penjualan, jam kerja pemilik yang hemat.
4. Minta izin klien, lalu Sekar menulis studi kasus dan Dimas membuat video ceritanya.
5. Studi kasus masuk ke blok Bukti di landing page dan ke kit afiliator.

Studi kasus pertama adalah Fight For It (launch 27 Des). Yang kedua adalah serahin sendiri: "serahin dipasarkan oleh karyawan AI-nya sendiri, sekian konten, sekian pendaftar, dengan biaya sekian."

**Status:** konten organik L1 dan follow-up WhatsApp bisa sekarang dengan karyawan yang sudah live. Konsultan rekrutmen dan coba gratis bisa dengan syarat (alur daftar mandiri di P2, halaman di P3). Posting otomatis bisa dengan syarat: Instagram mengizinkan lewat API, TikTok baru publik setelah aplikasi lolos audit. Iklan berbayar menunggu Bayu dan Galih live dan persetujuan anggaran dari Pak Ade.


## Rancangan per modul

Semua modul di bawah memakai satu sumber kebenaran yang sudah ada, yaitu katalog karyawan di kode, ditambah data per tenant di database. Tidak ada codebase baru.

### Pusat Kendali sebagai ruang karyawan

- **Daftar semua karyawan** dari katalog, termasuk yang belum dibangun, dengan tenant yang memakainya.
- **Ruang per karyawan:** Profil, Arahan (versi dan rollback, sudah ada), Kemampuan (status per fitur), Tenant, Uji coba, Riwayat biaya.
- **Uji coba:** jalankan agen karyawan pada data contoh atau tenant pilihan tanpa menerbitkan apa pun; hasil, durasi dan biaya rupiah tampil berdampingan dengan versi arahan sebelumnya.
- **Minta perubahan:** form di Pusat membuat issue GitHub berlabel agen yang dipilih. Agen membuka PR, Vercel membuat pratinjau, tautannya kembali ke Pusat, Pak Ade menyetujui dan merge.
- **Fitur tenant di Pusat:** satu modul, dua pintu, seperti audit 15 Des (Tahap 3).

### Agen coding selain Claude

- **Satu aturan untuk semua:** AGENTS.md tetap jadi aturan utama; CLAUDE.md sudah mengimpornya; QWEN.md cukup berisi rujukan ke AGENTS.md dan docs/BLUEPRINT.md.
- **Qwen Code:** GitHub Action resmi qwen-code-action dipicu komentar @qwencoder di issue atau PR, memakai QWEN\_API\_KEY dari DashScope.
- **Hermes Agent:** jalan di VPS kecil atau Docker, model lewat OpenRouter, bekerja di clone repo dan membuka PR dengan token GitHub terbatas. Pesan perintah bisa lewat Telegram.
- **Pagar yang sama untuk semua agen:** cabang terlindung, CI wajib (typecheck, lint, check:workforce, test:db), pratinjau Vercel, hanya Pak Ade yang merge, migrasi diterapkan Pak Ade. Agen tidak pernah memegang kunci service Supabase production.

## Sumber

- [Permendag 70/2019 tentang Distribusi Barang secara Langsung](https://www.peraturan.go.id/files/bn1006-2019.pdf): definisi skema piramida (Pasal 1 dan 30), komisi dari penjualan barang, batas 40% omzet (Pasal 17).
- [Hukumonline: Sistem skema piramida, analisis UU Perdagangan](https://www.hukumonline.com/berita/a/sistem-skema-piramida--analisis-uu-perdagangan-dan-contoh-kasus-lt686ea45b61257): UU 7/2014 Pasal 9.
- [DDTC: Afiliator e-commerce dapat komisi, siapa yang potong pajaknya](https://news.ddtc.co.id/berita/daerah/1811488/afiliator-e-commerce-dapat-komisi-jualan-siapa-yang-potong-pajaknya): PPh 21 atas komisi.
- [Reditus: Two-tier affiliate program](https://getreditus.com/resources/glossary/two-tier-affiliate-program): kisaran komisi tier 1 dan tier 2 di SaaS.
- [Qwen Code: GitHub Action](https://qwenlm.github.io/qwen-code-docs/en/users/integration-github-action/): pemicu @qwencoder, QWEN\_API\_KEY, QWEN.md.
- [Hermes Agent di GitHub](https://github.com/nousresearch/hermes-agent): agen open source MIT, gateway Telegram, model lewat OpenRouter.
- [Instagram API: batas publikasi konten](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit): 50 post per 24 jam.
- [TikTok: Content Sharing Guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines): klien belum diaudit hanya bisa posting privat.
- [Rework: AI agents for social media 2026](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026): tugas yang aman otomatis dan yang tetap disetujui manusia.
- Audit internal: repo adesasmitoagung-ai/serahin (main, commit 4fb868e), database Supabase serahin, dan [Audit fitur tenant vs Pusat Kendali](https://claude.ai/artifact/WQt4E1Dzai8ypd6wk1uRzR).
- [Metro TV: 25 juta UMKM sudah masuk e-commerce](https://www.metrotvnews.com/read/kWDCn0LV-perluas-akses-pasar-digital-25-juta-umkm-kini-sudah-masuk-e-commerce): 64,2 juta UMKM, data Kementerian UMKM, Nov 2025.
- [BCA Sekuritas: lebih dari 90% UMKM belum manfaatkan AI](https://bcasekuritas.co.id/en/latest-news/news/menteri-umkm-lebih-dari-90-persen-umkm-belum-manfaatkan-ai): pernyataan Menteri UMKM, Jul 2026.
- [UKMIndonesia: survei penggunaan AI oleh UMKM](https://ukmindonesia.id/baca-deskripsi-posts/laporan-survey-penggunaan-artificial-intelligence-ai-oleh-umkm-pemanfaatan-ai-belum-dioptimalkan-untuk-dongkrak-produktivitas-usaha): pemakaian dan hambatan, 204 responden, 2025.
- [Bisnis.com: adopsi AI UMKM terhambat literasi](https://ekonomi.bisnis.com/read/20260709/9/1987298/adopsi-ai-umkm-masih-terhambat-literasi-digital-finansial): Jul 2026.
- [Gizmologi: transaksi video affiliate Tokopedia dan TikTok Shop tumbuh 102%](https://gizmologi.id/news/transaksi-affiliate-video-tokopedia-dan-tiktok-shop-tumbuh-102-persen/amp/): Nov 2026.
- [Quasa: TanyAIku Rp99.000 per bulan](https://quasa.io/id/media/tanyaiku-meluncur-rp99000-per-bulan-tetapi-dampaknya-belum-teruji): pesaing lokal, Nov 2026.
- [SleekFlow: harga paket](https://sleekflow.io/id-id/pricing): Pro Rp1,8 juta per bulan.
- [JPNN: Redpumpkin mulai Rp200 ribu](https://www.jpnn.com/news/cukup-rp-200-ribu-redpumpkin-generative-ai-siap-jaga-data-umkm): pesaing lokal.
- [Systeme.io: program afiliasi](https://systeme.io/id/affiliate-program): 60% berulang seumur hidup, atribusi permanen.
