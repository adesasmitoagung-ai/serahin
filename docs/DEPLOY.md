# Deploy ke Vercel (serahin.ai)

Urutan ini membawa PR #1 ke production. Semua rahasia diisi di dashboard, tidak pernah di repo.

## 1. Supabase (project `serahin`, ref `zbbvxwpcyyycwnimwago`)

1. SQL Editor → jalankan dengan password acak buatan sendiri:
   `alter role agent_runtime with login password '<PASSWORD_ACAK>';`
2. Settings → Database → Connection pooling: salin host pooler (port 6543). Bentuk `AGENT_DATABASE_URL`:
   `postgres://agent_runtime.zbbvxwpcyyycwnimwago:<PASSWORD_ACAK>@<host-pooler>:6543/postgres`
3. Authentication → Providers: Email aktif (magic link). URL Configuration:
   Site URL = `https://<domain>`, Redirect URL = `https://<domain>/auth/callback`.
4. Settings → API: salin Project URL dan publishable/anon key.

## 2. Vercel

1. New Project → Import `adesasmitoagung-ai/serahin` (framework Next.js, default build).
2. Environment Variables (Production + Preview), dari `.env.example`:
   - `NEXT_PUBLIC_BRAND_NAME=serahin.ai`
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `AGENT_DATABASE_URL` (langkah 1.2)
   - `HEYGEN_WEBHOOK_TOKEN` (string acak 32+ karakter)
   - `CRON_SECRET` tidak perlu: token worker diverifikasi ke Supabase Vault (`cron_secret`) lewat `app.verify_cron_token`
   - `APP_URL=https://<domain>`
   - `APIMART_API_KEY`, `SUMOPOD_API_KEY`, `AI_ROUTE_WRITER`, `AI_ROUTE_FAST`, `AI_ROUTE_EMBEDDING`, `AI_FALLBACK_ROUTES`
     (ID model persis seperti di katalog gateway), `MODEL_PRICES_JSON`, `USD_IDR`
   - `HEYGEN_API_KEY`
   - opsional: `APIFY_TOKEN`, `YOUTUBE_API_KEY`
3. Deploy. Domain: tambahkan `app.serahin.ai` (atau domain lain) di Settings → Domains.

## 3. Cron worker (Supabase pg_cron, tiap menit)

Database → Extensions: aktifkan `pg_cron` dan `pg_net`, lalu di SQL Editor:

```sql
-- secret dibuat di dalam Postgres, tidak pernah keluar dari database
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');
select cron.schedule('serahin-worker', '* * * * *', $$
  select net.http_post(
    url := 'https://<domain>/api/worker',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 5000)
$$);
```

### Simpan gambar dan video permanen (Edge Function `media-persist`)

Link APIMart kedaluwarsa sekitar 24 jam. Fungsi `supabase/functions/media-persist` menyalin file ke bucket `tenant-files` dengan kunci bawaan Edge Function, jadi `SUPABASE_SECRET_KEY` di Vercel tidak wajib. Deploy dengan `verify_jwt = false` (fungsi memeriksa `cron_secret` sendiri):

```bash
supabase functions deploy media-persist --no-verify-jwt
```

Migrasi `20261214000014_media_persist_sweep.sql` menjadwalkan `media-persist-sweep` tiap 5 menit, dan hanya memanggil fungsi kalau ada file yang belum tersimpan.

## 4. Smoke test (15 menit)

1. Buka `https://<domain>` → login email → "Tenant baru": nama Fight For It, slug `fight-for-it`, prefix `FFI`.
2. Pengaturan: isi `voice`, `offer` (buy_url, wa_number), `avatar` (avatar_id + voice_id HeyGen), `research` (hashtags/keywords, enabled).
3. Knowledge base: upload naskah → status jadi `ready`.
4. Riset: jalankan riset buku → sinyal muncul. Rencana: buat rencana 1 hari → item masuk Approval.
5. Approve 1 video → Produksi status `rendering` → `ready` (HeyGen) → Jadwal: kode `FFI-..-001` + export CSV.
6. Dashboard: cek biaya AI per konten dan tidak ada job `failed`.

## Pusat Kendali (dashboard owner)

Migrasi `20261214000015_platform_admin_keys.sql` dan `20261214000016_owner_console_credits_requests.sql`:

1. Terapkan keduanya (urut). `000015` menjadikan satu-satunya akun yang sudah ada sebagai super-admin; akun lain tidak melihat `/admin` (404).
2. Setelah itu kunci provider diisi di Pusat Kendali → Integrasi & API Key (disimpan di Supabase Vault). Env Vercel tetap jadi cadangan.
3. Harga kredit (Rp per kredit, markup teks, kredit per gambar/video) dan jatah kredit per tenant diatur di Pusat Kendali → Kredit & pemakaian. Angka awal adalah usulan cetak biru.
4. Arahan dan model tiap karyawan AI diubah di Pusat Kendali → Karyawan AI → nama karyawan. Setiap simpan membuat versi baru; versi lama bisa dipulihkan.
5. Pengaturan tenant tidak lagi memuat kuota, routing AI, AI Twin, dan riset otomatis; database menolak perubahan itu dari non-admin.
