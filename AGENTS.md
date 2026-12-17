<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Aturan proyek serahin.ai (untuk Cursor, Codex, Claude Code)

Platform SaaS multi-tenant karyawan AI: Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage, Vault,
pg_cron) + Vercel (region `sin1`). Satu basis kode untuk semua tenant; tenant baru = baris data dan konfigurasi,
bukan kode baru. Teks UI, pesan commit, dan dokumentasi dalam Bahasa Indonesia (identifier kode boleh Inggris).

Bacaan pendukung: `README.md` (arsitektur, pipeline), `docs/WORKFORCE.md` (karyawan AI dan agent-nya),
`docs/SCHEMA.md` (ringkasan database), `docs/DEPLOY.md` (langkah produksi), `docs/INFRA-CHECKLIST.md`,
`CHANGELOG.md` (apa yang sudah live).

Sebelum merancang atau mengubah fitur: baca `docs/BLUEPRINT.md`. Arahan owner di sana adalah acuan baku;
tambahan baru dilebur ke blueprint, bukan dicatat terpisah.

## Aturan kerja owner (wajib)

Berlaku untuk setiap sesi dan setiap agen coding (Claude Code, Qwen Code, Hermes, Cursor, Codex). Ini aturan
dari Pak Ade sendiri. Kalau sebuah langkah terhalang atau ragu, berhenti dan tanyakan; jangan cari jalan lain.

1. **Diskusi bukan perintah eksekusi.** Sebelum coding atau menjalankan sesuatu, tulis rencananya dan tunggu
   persetujuan owner.
2. **Riset dulu.** Cek repo, halaman live, dan katalog yang sudah ada (`src/lib/workspace/features.ts`,
   `src/lib/workforce/catalog.ts`) sebelum mengusulkan. Beri satu rekomendasi, bukan banyak opsi.
3. **Audit atau perubahan UI wajib melihat tampilan live,** dengan screenshot sebelum dan sesudah (selain
   pratinjau lokal di aturan PR nomor 8). Cocokkan dengan peta menu yang disetujui owner.
4. **Jangan ganti metode tanpa izin owner** (contoh: dari melihat live ke membaca kode atau database). Kalau
   terhalang login, akses, atau kunci: berhenti, laporkan penghalangnya, dan tunggu.
5. **Cek di kode setiap klaim "fitur X butuh Y" sebelum disampaikan.** Persyaratan tiap langkah ditulis eksplisit;
   satu langkah tidak boleh dikunci oleh integrasi langkah lain. Contoh: generate gambar tidak butuh Instagram
   terhubung; Meta app hanya untuk auto-publish Instagram.
6. **Fitur yang sudah dibangun tidak disembunyikan karena integrasinya belum ada.** Tampilkan dengan status
   "Belum terhubung".
7. **Jangan pakai kredit API berbayar** (video, gambar, generasi) sebelum input lengkap dan owner setuju. Tekan biaya.
8. **Setiap PR yang mengubah fitur atau karyawan AI memperbarui katalog** (`features.ts` / `catalog.ts`).
9. **Tidak ada merge, migrasi produksi, atau run berbayar tanpa persetujuan owner.**
10. **Jangan serahkan ke owner langkah manual yang bisa dikerjakan sendiri,** dan jawab setiap pertanyaan owner.

## Arsitektur singkat

```
Browser ── Next.js (server actions, RLS sebagai user login) ── Supabase Auth (magic link)
                │
                └─ /api/worker (cron tiap menit dari pg_cron + dipicu setelah aksi)
                      └─ klaim job semua tenant → tiap job jalan dalam transaksi
                         `set local app.tenant_id` sebagai role `agent_runtime` (tanpa service_role, tanpa DELETE)
                            └─ agent = konfigurasi di satu runtime → gateway AI (APIMart / SumoPod / OpenRouter)
Supabase Edge Function `media-persist` (pg_cron tiap 5 menit) → salin gambar/video ke bucket `tenant-files`
```

- Dua area UI: **tenant** di `/t/<slug>/…` (klien hanya melihat karyawan AI yang direkrut) dan
  **Pusat Kendali** di `/admin/…` (hanya super-admin platform, akun lain dapat 404).
- Kunci provider dibaca lewat `getSecret()` (`src/lib/secrets.ts`): nilai di Pusat Kendali (Vault) lebih dulu,
  lalu env Vercel bernama sama, lalu default kode. Tenant tidak pernah melihat atau mengisi kunci.

## Struktur folder

| Path | Isi |
| --- | --- |
| `src/app/page.tsx`, `src/components/landing/` | Landing page publik |
| `src/app/t/[slug]/` | Dashboard tenant (riset, rencana, approval, produksi, jadwal, kb, leads, pengaturan, …) |
| `src/app/admin/` | Pusat Kendali: ringkasan, kredit, karyawan AI, integrasi & API key, analisa video, permintaan |
| `src/app/api/worker`, `api/webhooks`, `api/media`, `api/health` | Worker cron, webhook HeyGen, stream media, health check |
| `src/proxy.ts` | Middleware Next 16: refresh sesi, wajib login untuk `/t`, `/onboarding`, `/admin` |
| `src/lib/agents/` | Registry agent, kontrak zod, `runAgent` |
| `src/lib/jobs/` | Antrian, worker, handler pipeline |
| `src/lib/ai/` | Gateway AI, fallback, biaya dalam IDR |
| `src/lib/workforce/` | Katalog karyawan (`catalog.ts`, sumber kebenaran) dan rekrutmen per tenant |
| `src/lib/video/`, `src/lib/media/`, `src/lib/video-analysis/` | HeyGen, APIMart, SnapGen, simpan media, analisa link video |
| `src/lib/db/agent.ts`, `src/lib/supabase/server.ts` | Koneksi `agent_runtime` (worker) dan klien Supabase per user |
| `supabase/migrations/` | Skema, RLS, RPC (urut, lihat di bawah) |
| `supabase/tests/` | Tes isolasi tenant dan admin (`npm run test:db`) |
| `supabase/functions/` | Edge Function Deno (dikecualikan dari tsc dan eslint) |
| `.claude/agents/<id>.md` | Satu agent pengembangan per karyawan AI |
| `scripts/` | `check-workforce.ts`, worker lokal, e2e dengan provider tiruan |

## Isolasi tenant (wajib)

- Setiap tabel bisnis punya `tenant_id` dan RLS. Manusia: `app.is_member(tenant_id)`; hapus dan approval butuh
  peran (`app.has_role`). Worker: kebijakan `tenant_id = app.current_tenant()` untuk `agent_runtime`.
- `tenant_id` untuk penulisan selalu dari server (slug URL → tenant yang lolos RLS), tidak pernah dari input form.
- Tabel baru wajib: `tenant_id uuid not null references public.tenants(id) on delete cascade`, `enable row level
  security`, kebijakan member + kebijakan `agent_runtime`, dan kasus uji di `supabase/tests/`.
- Data khusus platform (kunci, pengaturan, admin) di skema `app` atau dengan kebijakan `app.is_platform_admin()`.
  Setiap RPC admin memanggil `app.assert_platform_admin()` di baris pertama.
- Pengaturan yang memengaruhi biaya (routing AI, kuota, riset, avatar, mesin video) hanya boleh diubah super-admin;
  trigger `app.guard_platform_config` menjaga ini. Jangan melonggarkannya.
- Storage: objek di `tenant-files/<tenant_id>/…`; jangan buat bucket publik.
- Jangan pernah memakai `service_role` di kode aplikasi atau worker.

## Migrasi Supabase

- Nama file: `YYYYMMDD` + nomor urut 6 digit yang terus naik di seluruh repo + `_nama_singkat.sql`,
  contoh `20261214000019_snapgen_purpose_text.sql`. Nomor berikutnya = nomor terbesar di `main` + 1.
- Sebelum membuka PR, sinkronkan dengan `main` dan cek nomor tidak bentrok dengan PR lain yang terbuka
  (PR #25 pernah harus diganti nomornya).
- Tulis aditif dan idempoten (`if not exists`, `create or replace`, `drop constraint if exists` lalu tambah lagi).
  Jangan ubah file migrasi yang sudah di `main`; perbaiki dengan migrasi baru.
- Bagian yang butuh `pg_cron`/`pg_net` dibungkus supaya dilewati di Postgres CI (lihat `000014`).
- Fungsi `security definer` wajib `set search_path = ''` dan memakai nama skema lengkap.
- Jalankan `npm run test:db` (Postgres 16 + pgvector, user non-root) sebelum push.
- Produksi (project ref di `docs/DEPLOY.md`): migrasi diterapkan lewat Supabase (`apply_migration` atau SQL Editor),
  urut, dan baru setelah pemilik setuju. Versi di produksi memakai stempel waktu saat diterapkan, jadi cocokkan
  berdasarkan nama. Tulis di badan PR apakah migrasi harus diterapkan sebelum atau sesudah merge.

## Variabel lingkungan (nama saja)

Nilai tidak pernah masuk repo, chat, log, atau PR. Daftar lengkap dengan contoh format ada di `.env.example`;
setiap env baru wajib ditambahkan di sana (tanpa nilai asli).

- Wajib: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `AGENT_DATABASE_URL`, `APP_URL`,
  `NEXT_PUBLIC_BRAND_NAME`, `HEYGEN_WEBHOOK_TOKEN`.
- Kunci provider (sebaiknya diisi di Pusat Kendali, env jadi cadangan): `APIMART_API_KEY`, `SUMOPOD_API_KEY`,
  `OPENROUTER_API_KEY`, `APIFY_TOKEN`, `YOUTUBE_API_KEY`, `HEYGEN_API_KEY`, `SNAPGEN_API_KEY`, `SUPABASE_SECRET_KEY`.
- Pengaturan platform (bisa diubah di Pusat Kendali): `AI_ROUTE_WRITER`, `AI_ROUTE_FAST`, `AI_ROUTE_EMBEDDING`,
  `AI_FALLBACK_ROUTES`, `MEDIA_IMAGE_MODEL`, `APIMART_VIDEO_MODEL`.
- Biaya dan kredit: `MODEL_PRICES_JSON`, `USD_IDR`, `MEDIA_IMAGE_USD`, `MEDIA_VIDEO_USD`, `CREDIT_PRICE_IDR`, `CREDIT_MARKUP`.
- Opsional: `*_BASE_URL` per provider, `APIFY_ACTOR_*`, `APIFY_PRICE_*`, `VIDEO_ANALYSIS_*`, `SNAPGEN_VIDEO_MODEL`,
  `NEXT_PUBLIC_WA_NUMBER`, `NEXT_PUBLIC_BRAND_TAGLINE`, `CRON_SECRET` (cadangan; token cron diverifikasi ke Vault
  lewat `app.verify_cron_token`). Lokal saja: `ADMIN_DATABASE_URL` untuk `scripts/e2e-local.ts`.

## Alur deploy

- Repo terhubung ke Vercel lewat aplikasi GitHub Vercel. Setiap PR mendapat Preview Deployment; merge ke `main`
  = deploy Production otomatis (`serahin-pied.vercel.app`).
- Jangan push langsung ke `main`. Semua perubahan lewat PR yang di-*squash merge* di GitHub, supaya penulis commit
  di `main` adalah akun pemilik repo (repo privat di akun pribadi Vercel bisa menolak deploy dari penulis lain).
- Merge hanya setelah pemilik (Pak Ade) setuju secara eksplisit.
- Migrasi produksi dan Edge Function (`supabase functions deploy media-persist --no-verify-jwt`) diterapkan
  terpisah dari deploy Vercel; urutannya ditulis di PR.

## Aturan PR dan pengujian

1. Branch dari `main` terbaru dengan prefix `feat/`, `fix/`, `docs/`, `chore/`. Sinkronkan lagi sebelum PR.
2. Sebelum push jalankan: `npm run check:workforce && npm run typecheck && npm run lint && npm run build`,
   ditambah `npm run test:db` bila menyentuh `supabase/`. CI (`.github/workflows/ci.yml`) menjalankan semuanya;
   PR harus hijau.
3. Badan PR: paragraf **Before:** dan **After:** (apa yang dilihat pengguna), lalu **How**, migrasi yang perlu
   diterapkan, dan cek yang sudah dijalankan. Perbarui `CHANGELOG.md` di PR yang sama.
4. Tidak ada panggilan API berbayar (video, gambar, model, Apify) di tes atau CI; pakai `scripts/mock-providers.mjs`.
   Panggilan berbayar pertama di produksi butuh persetujuan pemilik. Bandingkan biaya sebelum memilih default.
5. Sebelum membangun fitur, cek kunci dan konfigurasi yang dibutuhkan sudah ada (Pusat Kendali > Integrasi & API
   Key atau `.env.example`), supaya fitur tidak live dalam keadaan setengah jalan.
6. Perubahan karyawan AI, agent, atau job kind: ikuti `docs/WORKFORCE.md` dan jalankan `npm run check:workforce`.
7. Fitur yang sudah dibangun tetap tampil di Production walau integrasinya belum ada: beri status "Belum terhubung"
   dan tombol nonaktif (aturan owner nomor 6). Yang disembunyikan di Production hanya isi contoh yang tidak boleh
   dilihat klien sebagai data asli, misalnya testimoni contoh (pakai `VERCEL_ENV`).
8. Perubahan tampilan klien: muat skill `.claude/skills/ui-ux-pro-max` sebelum menulis kode, pakai komponen bersama
   (`page-title`, `page-lead`, `section-title`, `src/components/media-frames.tsx`, ikon `lucide-react`), teks minimal
   12px, tanpa emoji sebagai ikon. Setiap fitur tampil dengan hasil visualnya, manfaat, perkiraan kredit, dan satu
   tombol. Jalankan pratinjau lokal (`scripts/preview/README.md`), foto di 1440px dan 390px, cek sendiri, dan
   lampirkan fotonya ke PR. Tampilan yang belum dilihat sendiri belum boleh diserahkan ke pemilik.
