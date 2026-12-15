-- Studio Video: suara narator cadangan lewat Gemini API (Google AI Studio).
-- Dipakai hanya bila key Google Cloud Text-to-Speech belum diisi. Key platform (Pusat Kendali); tenant tidak pernah melihat.
-- Model TTS Gemini masih preview, jadi namanya bisa diganti super-admin tanpa deploy (STUDIO_GEMINI_TTS_MODEL).
-- Aditif dan idempoten.

insert into app.provider_keys(name, label, purpose) values
  ('GEMINI_API_KEY', 'Gemini (Google AI Studio)', 'Suara narator cadangan video Studio bila key Google Text-to-Speech belum ada. Kuota gratis terbatas; untuk uji coba.')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

insert into app.platform_settings(name, label, purpose, category) values
  ('STUDIO_GEMINI_TTS_MODEL', 'Model suara Gemini', 'Model TTS Gemini untuk suara cadangan, mis. gemini-2.5-flash-preview-tts.', 'model')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;
