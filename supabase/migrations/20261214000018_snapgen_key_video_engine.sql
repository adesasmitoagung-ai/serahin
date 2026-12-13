-- SnapGen as an optional video engine, keyed in Pusat Kendali (Integrasi).
-- 1) SNAPGEN_API_KEY joins the provider-key allowlist (value stays in Vault, as for the others).
-- 2) The tenant's video engine (tenant_config.video) is set by the super-admin only, like model routes:
--    a dearer engine is a cost decision. Default stays APIMart; SnapGen runs only where set here.

insert into app.provider_keys(name, label, purpose) values
  ('SNAPGEN_API_KEY', 'SnapGen', 'Video AI opsional (Seedance 2.0), dipakai tenant yang mesin videonya diatur ke SnapGen')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

create or replace function app.guard_platform_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.ai, new.research, new.avatar, new.quotas, new.video) is distinct from (old.ai, old.research, old.avatar, old.quotas, old.video)
     and not app.is_platform_admin() then
    raise exception 'Pengaturan model, riset, avatar, video, dan kuota diatur tim serahin di Pusat Kendali.' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.admin_tenant_video(p_tenant uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform app.assert_platform_admin();
  select c.video into v from public.tenant_config c where c.tenant_id = p_tenant;
  return coalesce(v, '{}'::jsonb);
end $$;

create or replace function public.admin_set_tenant_video(p_tenant uuid, p_provider text, p_model text, p_resolution text)
returns void language plpgsql security definer set search_path = '' as $$
declare m text := nullif(btrim(coalesce(p_model, '')), '');
begin
  perform app.assert_platform_admin();
  if p_provider not in ('apimart', 'snapgen') then raise exception 'Mesin video tidak dikenal.'; end if;
  if p_resolution not in ('480p', '720p', '1080p') then raise exception 'Resolusi tidak dikenal.'; end if;
  if p_provider = 'apimart' and p_resolution = '480p' then raise exception 'APIMart mulai dari 720p.'; end if;
  if m is not null and m !~ '^[a-z0-9][a-z0-9.\-]{1,60}$' then raise exception 'Nama model tidak valid.'; end if;
  update public.tenant_config
     set video = jsonb_strip_nulls(jsonb_build_object('provider', p_provider, 'model', m, 'resolution', p_resolution))
   where tenant_id = p_tenant;
  if not found then raise exception 'Tenant tidak ditemukan.'; end if;
end $$;

revoke all on function public.admin_tenant_video(uuid) from public, anon;
revoke all on function public.admin_set_tenant_video(uuid, text, text, text) from public, anon;
grant execute on function public.admin_tenant_video(uuid) to authenticated;
grant execute on function public.admin_set_tenant_video(uuid, text, text, text) to authenticated;
