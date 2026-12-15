-- Katalog fitur: Pusat Kendali menentukan fitur mana yang aktif untuk semua tenant, plus pengecualian per tenant.
-- Daftar fiturnya (key, label, kelompok, tenant atau internal, tahap bawaan) ada di kode:
-- src/lib/workspace/features.ts. Database hanya menyimpan keputusan super-admin:
--   1) app.feature_stages      : tahap global per fitur (aktif / beta / segera / mati), menimpa tahap bawaan kode.
--   2) public.tenant_features  : nyala/mati per tenant. Hanya super-admin yang menulis (lewat RPC).
-- Aturan: mati = tidak ada untuk siapa pun; aktif = nyala kecuali tenant dimatikan;
--         beta dan segera = mati kecuali tenant dinyalakan (segera tetap terlihat berlabel "Segera").
-- Cara produksi Studio juga dicek di database (trigger content_items), bukan hanya disembunyikan di menu.
-- Aditif dan idempoten.

create table if not exists app.feature_stages (
  key text primary key check (key ~ '^[a-z][a-z0-9_.-]{0,60}$'),
  stage text not null check (stage in ('aktif', 'beta', 'segera', 'mati')),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
revoke all on app.feature_stages from public, anon, authenticated;

create table if not exists public.tenant_features (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_.-]{0,60}$'),
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (tenant_id, key)
);
alter table public.tenant_features enable row level security;
-- Supabase memberi hak penuh ke tabel baru secara bawaan: dicabut, lalu hanya baca yang diberikan.
revoke all on public.tenant_features from public, anon, authenticated, agent_runtime;
grant select on public.tenant_features to authenticated;
grant select on public.tenant_features to agent_runtime;
-- Anggota hanya membaca milik tenant sendiri. Tidak ada kebijakan tulis untuk authenticated: hanya lewat RPC admin.
drop policy if exists tenant_features_m_sel on public.tenant_features;
create policy tenant_features_m_sel on public.tenant_features for select to authenticated
  using (app.is_member(tenant_id) or app.is_platform_admin());
drop policy if exists tenant_features_agent on public.tenant_features;
create policy tenant_features_agent on public.tenant_features for select to agent_runtime
  using (tenant_id = app.current_tenant());

-- ---------------------------------------------------------------- nyala/mati satu fitur untuk satu tenant
create or replace function app.feature_on(p_tenant uuid, p_key text, p_default text default 'aktif')
returns boolean language sql stable security definer set search_path = '' as $$
  select case coalesce((select s.stage from app.feature_stages s where s.key = p_key), p_default)
    when 'mati' then false
    when 'aktif' then coalesce((select f.enabled from public.tenant_features f where f.tenant_id = p_tenant and f.key = p_key), true)
    else coalesce((select f.enabled from public.tenant_features f where f.tenant_id = p_tenant and f.key = p_key), false)
  end;
$$;
revoke all on function app.feature_on(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------- dibaca dashboard tenant
create or replace function public.feature_states(p_tenant uuid)
returns table (key text, stage text, enabled boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not (app.is_member(p_tenant) or app.is_platform_admin()) then
    raise exception 'Bukan anggota workspace ini.' using errcode = '42501';
  end if;
  return query
    select k.key, s.stage, f.enabled
    from (select s0.key from app.feature_stages s0
          union select f0.key from public.tenant_features f0 where f0.tenant_id = p_tenant) k
    left join app.feature_stages s on s.key = k.key
    left join public.tenant_features f on f.tenant_id = p_tenant and f.key = k.key;
end $$;
revoke all on function public.feature_states(uuid) from public, anon;
grant execute on function public.feature_states(uuid) to authenticated;

-- ---------------------------------------------------------------- RPC Pusat Kendali
create or replace function public.admin_feature_stages()
returns table (key text, stage text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query select s.key, s.stage, s.updated_at from app.feature_stages s order by s.key;
end $$;

create or replace function public.admin_set_feature_stage(p_key text, p_stage text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_key is null or p_key !~ '^[a-z][a-z0-9_.-]{0,60}$' then raise exception 'Kunci fitur tidak valid.' using errcode = '22023'; end if;
  if p_stage is null or p_stage = 'bawaan' then
    delete from app.feature_stages where key = p_key;
    return;
  end if;
  if p_stage not in ('aktif', 'beta', 'segera', 'mati') then raise exception 'Tahap fitur tidak dikenal.' using errcode = '22023'; end if;
  insert into app.feature_stages (key, stage, updated_at, updated_by) values (p_key, p_stage, now(), auth.uid())
  on conflict (key) do update set stage = excluded.stage, updated_at = now(), updated_by = auth.uid();
end $$;

create or replace function public.admin_tenant_features(p_tenant uuid)
returns table (key text, enabled boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query select f.key, f.enabled, f.updated_at from public.tenant_features f where f.tenant_id = p_tenant order by f.key;
end $$;

create or replace function public.admin_set_tenant_feature(p_tenant uuid, p_key text, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_key is null or p_key !~ '^[a-z][a-z0-9_.-]{0,60}$' then raise exception 'Kunci fitur tidak valid.' using errcode = '22023'; end if;
  if not exists (select 1 from public.tenants t where t.id = p_tenant) then raise exception 'Tenant tidak ditemukan.'; end if;
  if p_enabled is null then
    delete from public.tenant_features where tenant_id = p_tenant and key = p_key;
    return;
  end if;
  insert into public.tenant_features (tenant_id, key, enabled, updated_at, updated_by)
  values (p_tenant, p_key, p_enabled, now(), auth.uid())
  on conflict (tenant_id, key) do update set enabled = excluded.enabled, updated_at = now(), updated_by = auth.uid();
end $$;

revoke all on function public.admin_feature_stages() from public, anon;
revoke all on function public.admin_set_feature_stage(text, text) from public, anon;
revoke all on function public.admin_tenant_features(uuid) from public, anon;
revoke all on function public.admin_set_tenant_feature(uuid, text, boolean) from public, anon;
grant execute on function public.admin_feature_stages() to authenticated;
grant execute on function public.admin_set_feature_stage(text, text) to authenticated;
grant execute on function public.admin_tenant_features(uuid) to authenticated;
grant execute on function public.admin_set_tenant_feature(uuid, text, boolean) to authenticated;

-- Bahan pratinjau "Lihat sebagai tenant": karyawan aktif dan tanggal launch (menentukan menu yang muncul).
create or replace function public.admin_tenant_menu_inputs(p_tenant uuid)
returns table (employees text[], launch_date text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select array(select e.employee_id from public.tenant_employees e
                 where e.tenant_id = p_tenant and e.status in ('trial', 'active')
                   and e.starts_at <= now() and (e.ends_at is null or e.ends_at > now())
                 order by e.employee_id),
           (select c.branding->>'launch_date' from public.tenant_config c where c.tenant_id = p_tenant);
end $$;
revoke all on function public.admin_tenant_menu_inputs(uuid) from public, anon;
grant execute on function public.admin_tenant_menu_inputs(uuid) to authenticated;

-- ---------------------------------------------------------------- gerbang Studio di database
-- Video Studio baru hanya boleh dibuat bila menu Hasil produksi dan cara produksinya nyala untuk tenant itu.
-- Tahap bawaan sama dengan kode: produk dan naskah aktif, cara lain "segera".
create or replace function app.guard_studio_mode() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.format = 'video_scenes' and new.source_mode is not null then
    if not app.feature_on(new.tenant_id, 'produksi')
       or not app.feature_on(new.tenant_id, 'studio.' || new.source_mode,
                             case when new.source_mode in ('produk', 'naskah') then 'aktif' else 'segera' end) then
      raise exception 'Cara produksi ini sedang tidak tersedia untuk workspace Anda.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
revoke all on function app.guard_studio_mode() from public, anon, authenticated;
drop trigger if exists content_items_studio_mode on public.content_items;
create trigger content_items_studio_mode before insert on public.content_items
  for each row execute function app.guard_studio_mode();
