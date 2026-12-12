-- Text-to-video through APIMart (Veo 3.1 Lite by default), beside HeyGen (AI Twin).
-- New content format `video_ai` (AI-generated footage, no avatar) and asset provider `apimart`.
alter table public.content_items drop constraint if exists content_items_format_check;
alter table public.content_items add constraint content_items_format_check
  check (format in ('video_avatar','video_ai','video_quote','carousel','image','story'));

alter table public.assets drop constraint if exists assets_provider_check;
alter table public.assets add constraint assets_provider_check
  check (provider in ('heygen','apimart','manual'));

-- Which video engine a tenant uses by default (APIMart until the author's AI Twin is ready).
alter table public.tenant_config
  add column if not exists video jsonb not null default '{"provider":"apimart","model":"veo3.1-lite","resolution":"720p"}';

-- Permanent copies of generated videos. APIMart result links expire (24-72h), so the worker
-- hands the `video-store` edge function a single-use ticket; the function redeems it with the
-- service key, downloads the file and writes tenant-files/<tenant_id>/video/<asset_id>.mp4.
-- The app keeps running as agent_runtime and never holds a service key.
create table if not exists app.video_store_tickets (
  token uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  source_url text not null check (source_url ~ '^https://'),
  expires_at timestamptz not null default now() + interval '30 minutes'
);
revoke all on app.video_store_tickets from public;

create or replace function app.issue_video_store_ticket(p_asset uuid, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare a_tenant uuid; t uuid;
begin
  select tenant_id into a_tenant from public.assets where id = p_asset and tenant_id = app.current_tenant();
  if a_tenant is null then raise exception 'asset not found in current tenant'; end if;
  if p_url is null or p_url !~ '^https://' then raise exception 'source url must be https'; end if;
  delete from app.video_store_tickets where expires_at < now();
  insert into app.video_store_tickets (asset_id, tenant_id, source_url)
  values (p_asset, a_tenant, p_url) returning token into t;
  return t;
end $$;
revoke all on function app.issue_video_store_ticket(uuid, text) from public;
grant execute on function app.issue_video_store_ticket(uuid, text) to agent_runtime;

-- Redeemed only by the edge function (service_role); single use.
create or replace function public.redeem_video_store_ticket(p_token uuid)
returns table (asset_id uuid, tenant_id uuid, source_url text)
language sql
security definer
set search_path = ''
as $$
  delete from app.video_store_tickets t
  where t.token = p_token and t.expires_at > now()
  returning t.asset_id, t.tenant_id, t.source_url;
$$;
revoke all on function public.redeem_video_store_ticket(uuid) from public, anon, authenticated;
grant execute on function public.redeem_video_store_ticket(uuid) to service_role;
