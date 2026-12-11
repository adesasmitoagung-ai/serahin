# Checklist infrastruktur (wajib sebelum deploy / tambah layanan)

Dibuat setelah insiden 11 Des 2026: fungsi Vercel berjalan di iad1 (AS) sementara Supabase di ap-southeast-1,
setiap halaman 2–3,4 detik. Setelah pindah ke sin1: 0,23–0,37 detik.

## 1. Lokasi (pengguna utama di Indonesia)
- [ ] Database, storage, dan fungsi server di region yang sama: Supabase `ap-southeast-1`, Vercel `sin1` (`vercel.json`).
- [ ] Cek header `x-vercel-id` di production: harus `sin1::sin1`.
- [ ] Layanan pihak ketiga yang dipanggil di jalur request user (bukan job async) harus punya endpoint Asia, atau dipindah ke job antrian.
  HeyGen, Apify, APIMart/SumoPod dipanggil dari worker async, jadi latensinya tidak terasa user.

## 2. Waktu respons
- [ ] Target: navigasi < 500 ms (warm), API < 300 ms. Ukur TTFB tiap route setelah deploy.
- [ ] Query di satu halaman berjalan paralel (`Promise.all`), lookup yang dipakai layout + page di-`cache()`.
- [ ] Setiap route group punya `loading.tsx`.
- [ ] Panggilan AI / scraping tidak pernah di jalur render; selalu lewat job queue.

## 3. Database
- [ ] Semua foreign key punya index; jalankan Supabase advisor (performance + security) setelah migrasi.
- [ ] Policy RLS memakai `(select auth.uid())`, bukan `auth.uid()` per baris; satu policy permisif per aksi.
- [ ] Koneksi worker lewat pooler transaksi (port 6543) dengan `prepare: false`; pool kecil per instance.
- [ ] Test isolasi tenant lulus di CI.

## 4. Skala & biaya per tenant
- [ ] Setiap pemanggilan AI/scraping dicatat di `agent_runs` dengan biaya IDR.
- [ ] Ada budget bulanan per tenant (riset) dan kuota konten per hari.
- [ ] Cron worker tiap menit = ±43 rb invocation/bln: aman di Hobby/Pro; worker selesai < 240 dtk dan memproses maks 4 job per tick.

## 5. Rahasia
- [ ] Rahasia tidak pernah di repo, chat, atau log. Secret Vercel bertipe "Secret".
- [ ] Rahasia yang hanya dipakai database (cron) disimpan di Supabase Vault.
- [ ] Password role DB diset lewat SCRAM verifier, bukan plaintext.

## 6. Sebelum klik deploy
- [ ] CI hijau (typecheck, lint, build, db-isolation).
- [ ] Env lengkap untuk Production (dan Preview bila perlu).
- [ ] Auth Site URL + redirect sesuai domain.
- [ ] Smoke test: login, dashboard, `/api/health` = `{ok:true, db:true}`, cron 200.
