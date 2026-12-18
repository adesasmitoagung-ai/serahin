-- Pusat Kendali: slot API key Qwen (Alibaba Cloud Model Studio, endpoint kompatibel OpenAI).
-- Key platform, disimpan terenkripsi di Vault seperti key lain; tenant tidak pernah melihat.
-- Dipakai hanya bila rute qwen:<model> dipasang di Model bawaan, rute cadangan, atau override tenant.
-- Aditif dan idempoten.

insert into app.provider_keys(name, label, purpose) values
  ('QWEN_API_KEY', 'Qwen (Alibaba Cloud)', 'AI teks model Qwen lewat Alibaba Cloud Model Studio (region Singapura). Aktif bila rute qwen:<model> dipasang di Model bawaan.')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;
