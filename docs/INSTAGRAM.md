# Instagram tayang otomatis (Tahap 1, beta)

Nathan memposting konten yang **sudah disetujui** ke akun Instagram Bisnis atau Kreator milik tenant, sesuai jadwal,
lewat **Instagram API with Instagram Login** (graph.instagram.com). Tidak butuh Facebook Page.

## Alur di aplikasi

1. Owner/admin tenant membuka **Kalender konten → Jadwal tayang**, menekan **Hubungkan Instagram**, lalu login Instagram.
   Token jangka panjang (±60 hari) disimpan di Supabase Vault (`channel:<id>`), tidak pernah di tabel, log, atau browser.
2. Konten disetujui approver seperti biasa (tabel `approvals`, hanya bisa ditulis owner/admin/approver).
3. Owner/admin/approver menekan **Jadwalkan … (Instagram tayang otomatis)**. Publikasi Instagram masuk antrean
   (`publish_state = queued`) dan job `ig_publish` jalan pada jam `scheduled_at`.
4. Worker memeriksa ulang: status `scheduled`, keputusan approval terakhir `approved`, akun aktif. Lalu membuat container
   (foto JPEG, reels, carousel 2–10, atau story), menunggu Meta selesai memproses, dan menerbitkan. Permalink tersimpan.
5. Token diperpanjang otomatis tiap 30 hari (`ig_token_refresh`, job platform). Bila token dicabut, akun ditandai
   "izin habis" dan pemilik diminta hubungkan ulang. Posting yang gagal bisa diulang dengan **Coba lagi**.

Kredit: setiap posting yang berhasil tayang lewat API memotong 2 kredit (keputusan 16 Des 2026). Posting yang gagal
tidak dipotong. Tarifnya `CREDIT_PER_IG_POST` di Pusat Kendali → Kredit (migrasi `20261216000035`).

## Tahap 0: yang hanya bisa dikerjakan pemilik akun Meta

1. **Buat app** di developers.facebook.com → *Create app* → tipe **Business** → nama "serahin".
2. Tambahkan produk **Instagram** → **API setup with Instagram login**.
3. Di *Business login settings*, isi **OAuth redirect URI** persis:
   `https://<domain-production>/api/channels/instagram/callback` (sama dengan `APP_URL` di Vercel + path itu).
4. Isi **Privacy Policy URL** dan **Data deletion instructions URL** (halaman di situs serahin).
5. Selama app masih mode Development: tambahkan akun Instagram serahin dan Fight For It sebagai **Instagram testers**
   (App roles → Roles), lalu terima undangan dari aplikasi Instagram (Settings → Apps and websites → Tester invites).
6. Salin **Instagram app ID** dan **Instagram app secret**, tempel di **Pusat Kendali → Integrasi & API Key → Instagram**.
   Kartu Instagram selalu tampil di Beranda dan di Jadwal tayang; begitu keduanya terisi, tombol Hubungkan Instagram aktif untuk owner/admin tenant.
7. Agar semua tenant (bukan hanya tester) bisa terhubung: ajukan **App Review** untuk izin
   `instagram_business_basic` dan `instagram_business_content_publish` (Advanced Access) dan selesaikan **Business
   Verification**. Siapkan video demo alur di atas.

## Migrasi dan pengujian

- Migrasi `supabase/migrations/20261215000034_instagram_connect.sql` (aditif): kolom koneksi di `channels`, status posting
  di `publications`, RPC `connect_instagram_channel` / `disconnect_channel`, fungsi worker `app.channel_token` /
  `app.store_channel_token`, tabel `app.skills` (Skill Registry) + RPC admin. Diterapkan oleh pemilik, bukan otomatis.
- Tes isolasi: `supabase/tests/99_instagram_connect_test.sql` (`npm run test:db`).
- Uji ujung ke ujung tanpa jaringan: jalankan `node scripts/mock-providers.mjs`, lalu
  `npx tsx --conditions=react-server scripts/e2e-instagram.ts` dengan env di kepala file itu.
- Env opsional untuk tes: `INSTAGRAM_GRAPH_BASE`, `INSTAGRAM_API_BASE`, `INSTAGRAM_WWW_BASE`, `INSTAGRAM_GRAPH_VERSION` (bawaan `v25.0`).

## Batas Meta yang perlu diingat

- 100 posting API per akun per 24 jam (dicek sebelum membuat container; bila penuh, ditunda 1 jam).
- File harus bisa diunduh Meta lewat URL: dipakai link bertanda tangan 6 jam ke bucket privat `tenant-files`.
- Foto hanya JPEG (PNG/WebP diubah dengan ffmpeg). Container kedaluwarsa 24 jam (dibuat ulang otomatis).
- Rasio feed 4:5 sampai 1.91:1; story/reels 9:16.
