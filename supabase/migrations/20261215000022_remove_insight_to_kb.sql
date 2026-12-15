-- Insight hasil Analisa Video (riset platform milik tim serahin) tidak lagi bisa dikirim ke knowledge base tenant.
-- KB tenant hanya diisi tenant sendiri. Menu Analisa Video di Pusat Kendali tetap ada untuk riset internal.
-- Per 15 Des 2026 belum ada insight yang pernah dikirim ke KB tenant (applied_tenant kosong semua).
drop function if exists public.admin_apply_video_insight_kb(uuid, uuid);
