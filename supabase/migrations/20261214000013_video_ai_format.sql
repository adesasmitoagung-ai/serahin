-- Text-to-video through APIMart (Veo 3.1 Lite by default), beside HeyGen (AI Twin).
-- New content format `video_ai`: AI-generated footage, no avatar. Assets use provider 'apimart'
-- and the storage columns added in 20261214000012_visual_assets.sql.
alter table public.content_items drop constraint if exists content_items_format_check;
alter table public.content_items add constraint content_items_format_check
  check (format in ('video_avatar','video_ai','video_quote','carousel','image','story'));

-- Which video engine a tenant uses by default (APIMart until the author's AI Twin is ready).
alter table public.tenant_config
  add column if not exists video jsonb not null default '{"provider":"apimart","model":"veo3.1-lite","resolution":"720p"}';
