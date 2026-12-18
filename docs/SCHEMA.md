# Ringkasan skema database serahin.ai

Ringkasan dari `supabase/migrations/` sampai `20261214000019`. Sumber kebenaran tetap file migrasi; perbarui
dokumen ini di PR yang sama setiap kali menambah tabel, kolom penting, atau RPC. Semua 19 migrasi sudah
diterapkan di produksi (dicek 15 Des 2026, dicocokkan berdasarkan nama).

## Model keamanan

| Siapa | Cara masuk | Yang terlihat |
| --- | --- | --- |
| Anggota tenant | Supabase Auth (magic link), role `authenticated` | Baris dengan `app.is_member(tenant_id)`; hapus/approval butuh `app.has_role(tenant_id, …)` (owner, admin, editor, approver) |
| Worker | Role Postgres `agent_runtime` lewat `AGENT_DATABASE_URL` | Hanya baris `tenant_id = app.current_tenant()` (diset per transaksi lewat `set local app.tenant_id`); SELECT/INSERT/UPDATE, tanpa DELETE |
| Super-admin platform | `authenticated` + baris di `app.platform_admins` | Pusat Kendali; semua RPC `admin_*` memanggil `app.assert_platform_admin()` |
| Anonim | Hanya RPC publik acara (`event_public`, `event_rsvp`) | Tidak ada tabel |

Fungsi pembantu: `app.is_member`, `app.has_role`, `app.current_tenant`, `app.is_platform_admin`
(juga `public.is_platform_admin`), `app.assert_platform_admin`, `app.verify_cron_token` (token cron di Vault),
`app.touch_updated_at`.

## Tabel per tenant (semuanya punya `tenant_id` + RLS)

### Inti dan konfigurasi
| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `tenants` | `slug` (URL), `name`, `code_prefix` (kode atribusi, mis. `FFI`) | 001 |
| `memberships` | user ↔ tenant + `role` | 001 |
| `tenant_config` | jsonb: `voice`, `offer`, `approval_policy`, `quotas`, `slots`, `avatar`, `ai`, `branding`, `research` (hashtag, kata kunci, anggaran riset otomatis), `video` (mesin video: provider, model, resolusi) | 001, 004, 007, 013 |
| `tenant_employees` | Karyawan AI yang direkrut per tenant (`employee_id`, `status`, `quota`, masa berlaku). Worker menolak job karyawan yang tidak aktif (`app.employee_active`). Super-admin merekrut/menjeda/melepas lewat `admin_set_tenant_employee` (038) | 011, 038 |
| `tenant_limits` | Batas biaya bulanan dan `monthly_credit_quota` (hanya super-admin yang menulis) | 015, 016 |
| `tenant_invites` | Undangan anggota tim lewat email (`accept_invites()`) | 008 |
| `channels` | Akun sosial/WA tenant; `token_ref` hanya penunjuk ke Vault. 034: status koneksi, username, scopes, masa token; diisi lewat RPC `connect_instagram_channel` (owner/admin), bukan insert langsung | 001, 034 |
| `counters` | Penomoran per tenant (`app.next_counter`) | 001 |

### Pengetahuan dan riset
| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `kb_documents`, `kb_chunks` | Dokumen pengetahuan dan potongan ber-embedding (pgvector 1536, HNSW). Pencarian: `app.match_kb_chunks` | 001 |
| `signals` | Bahan ide dari buku, format viral, percakapan | 001 |
| `research_cache` | Cache 24 jam hasil Apify/YouTube per kueri, dengan biaya | 004 |
| `claim_rules` | Claim Library milik tenant: `rule_type` (`allowed`, `blocked`, `forbidden_mention`, `required_text`, `pronunciation`), `value`, `detail`, `active`. Tulis hanya owner/admin; worker baca saja | 021 |
| `intake_answers` | Jawaban kuesioner onboarding per pertanyaan | 008 |
| `playbook_progress` | Centang langkah playbook peluncuran | 008 |

### Konten dan produksi
| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `content_items` | Satu konten: tanggal, `format` (`video_avatar`, `video_ai`, `video_quote`, `video_scenes`, `carousel`, `image`, `story`), status alur dari `idea` sampai `published` (+ `pilih_angle` di Studio dan `butuh_izin` bila estimasi kredit melewati batas per video; keluar dari `butuh_izin` hanya owner/admin), naskah dan hasil QC (jsonb), kolom Studio (`goal`, `source_mode`, `kb_scope`, `reference_id`, `preset`, `character_id`, `credit_estimate`, `qc_score`, `studio` jsonb: durasi, brief, angle, sumber). Status `approved` hanya bisa diset owner/admin/approver | 001, 013, 021, 023 |
| `approvals` | Keputusan approve/reject manusia | 001 |
| `assets` | File hasil produksi; `provider` (`heygen`, `snapgen`, `apimart`, `manual`), `position` (urutan slide), `scene_index`, `storage_path` setelah disalin permanen, `expires_at` link provider; provider `tts`/`compose` dan kind `audio` untuk Studio | 001, 012, 021 |
| `publications` | Jadwal tayang per platform, `attribution_code` unik (mis. `FFI-TT-012`), UTM, metrik. 034: `publish_state`, container Instagram, permalink, galat posting | 001, 034 |
| `briefs` | Brief dari tim untuk agent | 007 |
| `agent_outputs` | Hasil kerja agent yang bukan konten (laporan, kit) | 009 |
| `reference_videos` | Video referensi milik tenant untuk mode Remake (terpisah dari `video_analyses` admin); `analysis` diisi worker | 021 |
| `studio_characters` | Karakter AI per tenant (deskripsi, suara) untuk Studio; tulis hanya owner/admin | 021 |
| `media_library` | Perpustakaan aset (foto, sampul, logo, referensi) di `tenant-files/<tenant_id>/library/`; anggota unggah (`source='upload'`), hapus hanya owner/admin, worker baca saja (sejak 031 worker boleh menambah hasil `source='ai'` untuk tenant job) | 030 |
| `tenant_features` | Nyala/mati fitur per tenant (pengecualian Katalog fitur). Baca: anggota tenant sendiri dan worker; tulis hanya super-admin lewat `admin_set_tenant_feature`. Tahap global ada di `app.feature_stages` (hanya super-admin). Cara produksi Studio dicek trigger `app.guard_studio_mode` | 027 |

### Audiens dan penjualan
| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `contacts` | Pembaca, peserta acara, lead. Kolom lead: `stage` (cold/warm/hot/customer), `score`, `next_action`, `reply_draft`, `reply_audio_path` (pesan suara, wajib di folder `<tenant>/leads/`), `stage_by` | 008, 010, 040 |
| `lead_messages` | Riwayat chat per lead (ditempel atau impor) | 010 |

### Antrian dan biaya
| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `jobs` | Antrian worker (`kind`, `payload`, `status`, percobaan, `run_after`). Klaim: `app.claim_jobs(limit)`; `app.claim_jobs(limit, skip kinds[])` (024) melewati job berat seperti `compose_video` di luar fungsi worker | 001 |
| `agent_runs` | Log setiap panggilan model/provider: token, `cost_usd`, `cost_idr`, `employee_id`, status | 001, 015 |

## Tabel platform (bukan milik tenant)

| Tabel | Isi | Migrasi |
| --- | --- | --- |
| `app.platform_admins` | Daftar super-admin | 015 |
| `app.provider_keys` | Slot kunci provider (nilai di Supabase Vault lewat `vault_id`), status tes terakhir. Dibaca worker lewat `app.provider_secrets()` | 015, 018, 019 |
| `app.platform_settings` | Rute model, model media, harga kredit (`CREDIT_PRICE_IDR`, `CREDIT_TEXT_MARKUP`, `CREDIT_PER_IMAGE`, `CREDIT_PER_VIDEO`, `CREDIT_PER_VOICE`, `CREDIT_PER_IG_POST`) | 015, 016, 024, 035 |
| `change_requests` | Permintaan perubahan tampilan/fitur dari Pusat Kendali (+ bucket privat `platform-requests`) | 016 |
| `employee_versions` | Arahan dan model karyawan AI per versi (global atau per tenant), append-only; dibaca lewat `app.employee_overrides()` | 016 |
| `video_analyses`, `video_insights` | Analisa link video dan ide turunannya; worker hanya lewat fungsi `app.claim_video_analysis`, `app.finish_video_analysis`, `app.fail_video_analysis` | 017 |

## RPC penting

- Tenant: `create_tenant`, `accept_invites`, `tenant_credit_status`, Studio (`studio_submit`, `studio_submit_foto` (030, foto wajib dari `media_library` tenant yang sama), `library_generate` (031, gambar dari referensi; job `library_image`), `studio_pick_angle`, `studio_allow_cost`; satu-satunya jalan membuat job Studio), acara (`event_public` dan `event_rsvp` untuk publik, `event_checkin` untuk anggota).
- Pusat Kendali (`admin_*`): kunci (`admin_provider_keys`, `admin_set_provider_key`, `admin_clear_provider_key`,
  `admin_record_provider_test`), tenant (`admin_tenants`, `admin_tenant_usage`, `admin_tenant_config`,
  `admin_set_tenant_config`, `admin_tenant_video`, `admin_set_tenant_video`, `admin_tenant_options`), kredit
  (`admin_tenant_credits`, `admin_set_tenant_credit_quota`, `admin_platform_settings`, `admin_set_platform_setting`),
  karyawan (`admin_employee_usage`, `admin_save_employee_version`, `admin_employee_runs`, `admin_employee_hires`),
  analisa video (`admin_set_video_insight_status`; `admin_apply_video_insight_kb` dihapus di `000022`), kesehatan (`admin_health`,
  `admin_provider_costs`).
- Worker: `app.match_kb_chunks` dan `app.match_kb_chunks_in` (dipersempit ke dokumen terpilih), `app.similar_hook` (anti-duplikasi, pg_trgm); semuanya terkunci ke `app.current_tenant()`.
- Kredit: `app.credit_rates`, `app.run_credits`, `app.run_kind`, `app.tenant_cost_status`. Sejak 024 `voice_render` (suara narator per scene) = `CREDIT_PER_VOICE` (default 5) dan dihitung jenis `video`; kunci `GOOGLE_TTS_API_KEY` dan setelan `STUDIO_TTS_VOICE` ada di `provider_keys`/`platform_settings`. Sejak 025: kunci cadangan `GEMINI_API_KEY` dan setelan `STUDIO_GEMINI_TTS_MODEL`. Sejak 026: `public.admin_studio_usage()` (super-admin) merangkum video Studio dan kredit gambar/suara Studio per tenant bulan ini. Sejak 035: `ig_publish` (satu baris per posting Instagram yang tayang) = `CREDIT_PER_IG_POST` (default 2), dihitung jenis `teks`.

## Storage dan jadwal

- Bucket privat `tenant-files`: objek di `<tenant_id>/…`, kebijakan memeriksa keanggotaan folder.
- Bucket privat `platform-requests`: screenshot permintaan perubahan, hanya super-admin.
- pg_cron: `serahin-worker` tiap menit (memanggil `/api/worker`, dipasang manual, lihat `docs/DEPLOY.md`) dan
  `media-persist-sweep` tiap 5 menit (dari migrasi 014, memanggil Edge Function `media-persist`).
