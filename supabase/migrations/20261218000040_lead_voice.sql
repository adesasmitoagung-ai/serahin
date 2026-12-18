-- Hazna: pesan suara balasan lead + Qwen sebagai vendor suara (Alibaba Cloud Model Studio, region Singapura).
--   contacts.reply_audio_path : file suara di tenant-files/<tenant_id>/leads/..., hanya di folder tenant itu sendiri
--   contacts.reply_audio_at   : kapan suara dibuat; dikosongkan saat draf balasan berubah (di worker)
--   QWEN_WORKSPACE_ID, QWEN_TTS_MODEL : setelan platform di Pusat Kendali (Model bawaan), bukan rahasia
-- Isolasi sama dengan kolom contacts lain (RLS member + agent_runtime per tenant). Aditif dan idempoten.

alter table public.contacts
  add column if not exists reply_audio_path text,
  add column if not exists reply_audio_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'contacts_reply_audio_path_own') then
    alter table public.contacts add constraint contacts_reply_audio_path_own
      check (reply_audio_path is null or (reply_audio_path like tenant_id::text || '/leads/%' and reply_audio_path not like '%..%'));
  end if;
end $$;

insert into app.platform_settings(name, label, purpose, category) values
  ('QWEN_WORKSPACE_ID', 'Workspace ID Qwen (suara)', 'Workspace ID Alibaba Cloud Model Studio region Singapura. Bersama key Qwen, mengaktifkan suara Qwen untuk narator Studio dan pesan suara balasan lead.', 'model'),
  ('QWEN_TTS_MODEL', 'Model suara Qwen', 'Model Qwen-Audio-TTS, mis. qwen-audio-3.1-tts-flash (ditagih per token) atau qwen-audio-3.1-tts-plus (per karakter).', 'model')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;

update app.provider_keys
   set purpose = 'Model Qwen lewat Alibaba Cloud Model Studio (region Singapura): AI teks bila rute qwen:<model> dipasang, dan suara (narator Studio, pesan suara lead) bila Workspace ID Qwen diisi di Model bawaan.'
 where name = 'QWEN_API_KEY';
