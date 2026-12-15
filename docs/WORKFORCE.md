# Tenaga kerja AI serahin.ai: cara mengembangkan fitur per karyawan

serahin.ai adalah platform multi-tim karyawan AI. Satu definisi karyawan berlaku untuk **semua tenant**;
tenant hanya berbeda di konfigurasi (5 tuas: knowledge base, suara & aturan, channel, offer & CTA, approval)
dan di siapa yang sudah direkrut.

## Tiga lapis definisi (selalu selaras)

| Lapis | File | Untuk apa |
| --- | --- | --- |
| Katalog runtime | `src/lib/workforce/catalog.ts` | Sumber kebenaran: id, nama, tim, jobdesk, agent & job yang dimiliki, serah terima, integrasi, penawaran (SKU) |
| Agent Claude Code | `.claude/agents/<id>.md` | Spesialis pengembangan per karyawan: wilayah kode, kontrak, batas, backlog fitur |
| Rekrutmen per tenant | tabel `tenant_employees` + `src/lib/workforce/hires.ts` | Siapa aktif di tenant mana; worker menolak job karyawan yang belum direkrut |

`npm run check:workforce` (juga di CI) memastikan ketiganya tidak menyimpang: setiap agent di
`src/lib/agents/registry.ts` dan setiap job kind punya **tepat satu** pemilik, serah terima menunjuk karyawan
yang ada, dan setiap karyawan punya file agent.

## Peta tim

| Tim | Karyawan |
| --- | --- |
| Pintu masuk (gratis) | Reyhan (Konsultan Rekrutmen AI) |
| Tim Closing | Nadia (Conversation Miner), Hazna (CS & WhatsApp Closer), Aiza (Follow-up & Reaktivasi) |
| Tim Konten | Laras (Riset Topik), Bima (Viral Scout), Arif (Strategist), Sekar (Scriptwriter), Tari (QC), Dimas (Video AI Twin), Nathan (Publisher) |
| Tim Growth | Citra (Media & Creator Outreach), Wulan (Community Host), Wildan (Landing Page), Bayu (Meta Ads), Galih (Google Ads), Brham (Ads & Insight Analyst), Niko (Web & SEO) |

Rantai serah terima utama:
`Laras + Bima + Nadia → Arif → Sekar → Tari → [approval manusia] → Dimas → Nathan → Brham`
dan `Nadia → Hazna → Aiza`. Iklan: `Sekar/Dimas/Wildan → Bayu/Galih → Hazna`, hasil ke Brham.

Prinsip pembagian tim (dipakai untuk menempatkan karyawan baru):
- **Tim Konten** memproduksi aset di kanal milik tenant (riset → naskah → video → jadwal tayang).
- **Tim Growth** mendatangkan perhatian dan traffic baru dari luar kanal milik tenant: iklan berbayar
  (Bayu, Galih), media & creator (Citra), komunitas (Wulan), halaman jualan (Wildan), SEO (Niko), dan
  pengukuran hasilnya (Brham).
- **Tim Closing** mengubah orang yang sudah menghubungi menjadi pembeli dan pembeli berulang.

## Aturan wajib untuk setiap agent karyawan

1. **Zero-overlap, strict handoff.** Kerjakan hanya agent, job, dan file milik karyawan itu. Butuh sesuatu dari
   karyawan lain? Pakai output mereka (tabel `signals`, `content_items`, `agent_outputs`, `contacts`), jangan
   menulis ulang logikanya. Perubahan di wilayah karyawan lain = serahkan ke agent karyawan tersebut.
2. **File bersama** (`registry.ts`, `contracts.ts`, `jobs/handlers.ts`, `jobs/queue.ts`, `lib/team.ts`):
   ubah hanya entri milik sendiri. Kontrak yang dipakai bersama (mis. `MessageKit` dipakai Hazna, Aiza, Citra,
   Wulan) hanya boleh ditambah field opsional; perubahan yang memecah kontrak harus mengecek semua pemakai.
3. **Multi-tenant.** Semua tabel baru punya `tenant_id` + RLS (anggota baca/tulis tenant sendiri,
   `agent_runtime` hanya tenant yang di-scope, tanpa DELETE). `tenant_id` untuk tulis selalu dari scope atau
   URL yang lolos RLS, tidak pernah dari input form. Tambah test di `supabase/tests/10_isolation_test.sql`.
4. **Tidak ada yang khusus satu klien di kode.** Hal yang spesifik tenant (buku, Gramedia, harga) masuk
   konfigurasi tenant, `intake_answers`, atau playbook (`src/lib/playbooks`), bukan prompt atau komponen.
5. **AI & scraping hanya di job antrian**, tidak pernah di jalur render. Setiap panggilan lewat `runAgent`
   (kontrak zod + 1x perbaikan + biaya IDR di `agent_runs`).
6. **Produksi-grade.** Ikuti `docs/INFRA-CHECKLIST.md`: region sin1/ap-southeast-1, query paralel,
   `loading.tsx`, index untuk setiap FK, advisor Supabase setelah migrasi. Klik terasa instan (<100 ms),
   data <500 ms. Ukur sebelum melapor selesai.
7. **Persetujuan manusia** untuk semua yang keluar ke publik atau memakai uang (posting, pesan massal,
   perubahan budget iklan) sampai tenant melonggarkan kebijakan approval.
8. **Bahasa.** Teks UI dan prompt dalam Bahasa Indonesia yang natural. Jangan mengarang fakta klien:
   data kosong jadi `[placeholder]` dan dicatat di `needs`.
9. **Migrasi Supabase** ditulis sebagai file di `supabase/migrations`, diterapkan oleh Agung (butuh klik Allow).

## Menambah karyawan atau fitur baru

1. Tambah/ubah entri di `src/lib/workforce/catalog.ts` (status `soon` → `beta`/`live` saat job pertama jalan).
2. Agent LLM baru: entri di `src/lib/agents/registry.ts` + kontrak di `contracts.ts`.
3. Job baru: tambahkan ke `JobKind` di `src/lib/jobs/queue.ts` dan handler di `handlers.ts`.
4. Perbarui `.claude/agents/<id>.md` (wilayah kode, backlog).
5. Karyawan baru yang dijual: masukkan ke `OFFERS` di katalog.
6. Fitur yang dilihat klien: tambah/ubah entri di `CAPABILITIES` (katalog) dengan `status`, `route` (halaman
   `/t/<slug>/…` tempat dipakai), `job`, dan `needs` (data tenant yang wajib ada). Status per tenant dihitung di
   `src/lib/workforce/capability-state.ts` dan tampil di Kantor tim serta `/t/<slug>/tim`.
7. `npm run check:workforce && npm run typecheck && npm run lint`.

## Memakai agent di Claude Code

Sebut nama karyawannya, misalnya "pakai agent hazna untuk menambah template balasan ongkir", atau biarkan
Claude Code memilih otomatis dari deskripsi agent. Satu fitur = satu karyawan pemilik; fitur lintas karyawan
dipecah per pemilik dan disambung lewat kontrak serah terima.
