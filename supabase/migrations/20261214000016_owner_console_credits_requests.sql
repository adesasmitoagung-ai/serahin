-- Pusat Kendali part 2: editable credit pricing, credit usage per tenant, AI employee usage across
-- tenants, and "Permintaan perubahan" (layout/feature requests from the owner, with a screenshot).
--
-- Credit pricing is a proposal awaiting the owner's decision, so every value is a setting the
-- super-admin edits in Pusat Kendali, never a constant in code. Defaults below are the proposal
-- from the platform blueprint (Rp100/credit, text cost x3, image 30, video 150).

-- ---------------------------------------------------------------- credit settings
alter table app.platform_settings add column if not exists category text not null default 'model';
do $$ begin
  alter table app.platform_settings add constraint platform_settings_category_chk check (category in ('model', 'kredit'));
exception when duplicate_object then null; end $$;

insert into app.platform_settings(name, label, purpose, value, category) values
  ('CREDIT_PRICE_IDR', 'Harga 1 kredit (Rp)', 'Harga jual satu kredit ke tenant. Dipakai untuk menghitung nilai kredit terpakai dan margin.', '100', 'kredit'),
  ('CREDIT_TEXT_MARKUP', 'Pengali biaya teks dan riset', 'Kredit = biaya provider (Rp) x pengali ÷ harga kredit. Contoh 3 berarti harga jual 3 kali modal.', '3', 'kredit'),
  ('CREDIT_PER_IMAGE', 'Kredit per gambar', 'Harga tetap per gambar atau slide carousel yang berhasil dibuat.', '30', 'kredit'),
  ('CREDIT_PER_VIDEO', 'Kredit per klip video', 'Harga tetap per klip video AI yang berhasil dibuat.', '150', 'kredit')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;

-- The settings list now says which page a row belongs to.
drop function if exists public.admin_platform_settings();
create function public.admin_platform_settings()
returns table (name text, label text, purpose text, value text, updated_at timestamptz, category text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query select s.name, s.label, s.purpose, s.value, s.updated_at, s.category from app.platform_settings s order by s.category, s.name;
end $$;
revoke all on function public.admin_platform_settings() from public, anon;
grant execute on function public.admin_platform_settings() to authenticated;

create or replace function public.admin_set_platform_setting(p_name text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(btrim(coalesce(p_value, '')), '');
  cat text;
begin
  perform app.assert_platform_admin();
  select category into cat from app.platform_settings where name = p_name for update;
  if not found then raise exception 'Pengaturan tidak dikenal: %', p_name; end if;
  if cat = 'kredit' and v is not null and (v !~ '^\d{1,7}(\.\d{1,2})?$' or v::numeric <= 0) then
    raise exception 'Isi dengan angka lebih dari 0.';
  end if;
  update app.platform_settings set value = v, updated_at = now(), updated_by = auth.uid() where name = p_name;
end $$;

-- Effective rates; an empty setting falls back to the proposal.
create or replace function app.credit_rates()
returns table (price_idr numeric, text_markup numeric, per_image numeric, per_video numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_PRICE_IDR'), 100),
         coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_TEXT_MARKUP'), 3),
         coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_PER_IMAGE'), 30),
         coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_PER_VIDEO'), 150);
$$;
revoke all on function app.credit_rates() from public, anon, authenticated;

-- Credits for one run. Only successful work is charged to the tenant; a failed run is serahin's cost.
create or replace function app.run_credits(p_agent text, p_ok boolean, p_cost_idr numeric,
                                           p_price numeric, p_markup numeric, p_image numeric, p_video numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when not p_ok then 0
    when p_agent = 'image_render' then p_image
    when p_agent = 'video_render' then p_video
    else round(coalesce(p_cost_idr, 0) * p_markup / nullif(p_price, 0), 1)
  end;
$$;

create or replace function app.run_kind(p_agent text) returns text
language sql immutable set search_path = '' as $$
  select case when p_agent = 'image_render' then 'gambar'
              when p_agent = 'video_render' then 'video'
              when p_agent like 'research:%' or p_agent in ('book_researcher', 'viral_scout') then 'riset'
              else 'teks' end;
$$;

-- ---------------------------------------------------------------- credit quota per tenant
alter table public.tenant_limits add column if not exists monthly_credit_quota int
  check (monthly_credit_quota is null or monthly_credit_quota >= 0);

create or replace function public.admin_set_tenant_credit_quota(p_tenant uuid, p_quota int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_quota is not null and (p_quota < 0 or p_quota > 10000000) then raise exception 'Jatah kredit tidak valid.'; end if;
  if not exists (select 1 from public.tenants where id = p_tenant) then raise exception 'Tenant tidak ditemukan.'; end if;
  insert into public.tenant_limits(tenant_id, monthly_credit_quota, updated_at, updated_by)
  values (p_tenant, p_quota, now(), auth.uid())
  on conflict (tenant_id) do update set monthly_credit_quota = excluded.monthly_credit_quota, updated_at = now(), updated_by = auth.uid();
end $$;
revoke all on function public.admin_set_tenant_credit_quota(uuid, int) from public, anon;
grant execute on function public.admin_set_tenant_credit_quota(uuid, int) to authenticated;

-- Credit use this calendar month (Asia/Jakarta) per tenant and per kind of work.
create or replace function public.admin_tenant_credits()
returns table (tenant_id uuid, quota int, credits_month numeric, credits_text numeric, credits_research numeric,
               credits_image numeric, credits_video numeric, cost_idr_month numeric, value_idr_month numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  m timestamptz := date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  k record;
begin
  perform app.assert_platform_admin();
  select * into k from app.credit_rates();
  return query
    with runs as (
      select r.tenant_id, app.run_kind(r.agent) as kind, coalesce(r.cost_idr, 0) as cost,
             app.run_credits(r.agent, r.ok, r.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video) as cr
      from public.agent_runs r where r.created_at >= m
    )
    select t.id, l.monthly_credit_quota,
           coalesce(sum(x.cr), 0),
           coalesce(sum(x.cr) filter (where x.kind = 'teks'), 0),
           coalesce(sum(x.cr) filter (where x.kind = 'riset'), 0),
           coalesce(sum(x.cr) filter (where x.kind = 'gambar'), 0),
           coalesce(sum(x.cr) filter (where x.kind = 'video'), 0),
           coalesce(sum(x.cost), 0),
           coalesce(sum(x.cr), 0) * k.price_idr
    from public.tenants t
    left join public.tenant_limits l on l.tenant_id = t.id
    left join runs x on x.tenant_id = t.id
    group by t.id, l.monthly_credit_quota
    order by 3 desc;
end $$;
revoke all on function public.admin_tenant_credits() from public, anon;
grant execute on function public.admin_tenant_credits() to authenticated;

-- What a tenant member may see about their own workspace: quota and credits used this month.
-- Never provider names, keys, or cost.
create or replace function public.tenant_credit_status(p_tenant uuid)
returns table (quota int, used numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  m timestamptz := date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  k record;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  select * into k from app.credit_rates();
  return query
    select (select l.monthly_credit_quota from public.tenant_limits l where l.tenant_id = p_tenant),
           coalesce((select sum(app.run_credits(r.agent, r.ok, r.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video))
                     from public.agent_runs r where r.tenant_id = p_tenant and r.created_at >= m), 0);
end $$;
revoke all on function public.tenant_credit_status(uuid) from public, anon;
grant execute on function public.tenant_credit_status(uuid) to authenticated;

-- ---------------------------------------------------------------- AI employees across tenants
create or replace function public.admin_employee_usage()
returns table (employee_id text, hired int, trial int, runs_30d int, failed_30d int, cost_idr_30d numeric, credits_30d numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare k record;
begin
  perform app.assert_platform_admin();
  select * into k from app.credit_rates();
  return query
    with h as (
      select e.employee_id as id, count(*) filter (where e.status = 'active')::int as hired,
             count(*) filter (where e.status = 'trial')::int as trial
      from public.tenant_employees e group by 1
    ), r as (
      select coalesce(x.employee_id, 'lainnya') as id, count(*)::int as runs, count(*) filter (where not x.ok)::int as failed,
             coalesce(sum(x.cost_idr), 0) as cost,
             coalesce(sum(app.run_credits(x.agent, x.ok, x.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video)), 0) as cr
      from public.agent_runs x where x.created_at >= now() - interval '30 days' group by 1
    )
    select coalesce(h.id, r.id), coalesce(h.hired, 0), coalesce(h.trial, 0), coalesce(r.runs, 0),
           coalesce(r.failed, 0), coalesce(r.cost, 0), coalesce(r.cr, 0)
    from h full join r on r.id = h.id;
end $$;
revoke all on function public.admin_employee_usage() from public, anon;
grant execute on function public.admin_employee_usage() to authenticated;

-- ---------------------------------------------------------------- change requests (Permintaan perubahan)
-- The owner writes what to change in the platform (layout, feature, fix), optionally with a
-- screenshot. Only platform admins read or write; the development team picks them up from here.
create table if not exists public.change_requests (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  area text not null check (length(btrim(area)) between 1 and 80),
  kind text not null check (kind in ('tata_letak', 'fitur', 'perbaikan', 'lainnya')),
  priority text not null default 'normal' check (priority in ('rendah', 'normal', 'tinggi')),
  title text not null check (length(btrim(title)) between 3 and 140),
  body text not null default '' check (length(body) <= 4000),
  page_url text check (page_url is null or length(page_url) <= 300),
  screenshot_path text check (screenshot_path is null or screenshot_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp)$'),
  status text not null default 'baru' check (status in ('baru', 'dikerjakan', 'selesai', 'ditolak')),
  response text check (response is null or length(response) <= 2000),
  updated_at timestamptz not null default now()
);
create index if not exists change_requests_status_idx on public.change_requests (status, created_at desc);
alter table public.change_requests enable row level security;
revoke all on public.change_requests from public, anon, authenticated;
grant select, insert, update on public.change_requests to authenticated;
drop policy if exists change_requests_admin_sel on public.change_requests;
create policy change_requests_admin_sel on public.change_requests for select to authenticated using (app.is_platform_admin());
drop policy if exists change_requests_admin_ins on public.change_requests;
create policy change_requests_admin_ins on public.change_requests for insert to authenticated
  with check (app.is_platform_admin() and created_by = auth.uid() and status = 'baru' and response is null);
drop policy if exists change_requests_admin_upd on public.change_requests;
create policy change_requests_admin_upd on public.change_requests for update to authenticated
  using (app.is_platform_admin()) with check (app.is_platform_admin());

create or replace function app.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists change_requests_touch on public.change_requests;
create trigger change_requests_touch before update on public.change_requests
  for each row execute function app.touch_updated_at();

-- Private bucket for request screenshots: <user id>/<uuid>.png, admins only.
insert into storage.buckets (id, name, public) values ('platform-requests', 'platform-requests', false)
on conflict (id) do nothing;
drop policy if exists platform_requests_read on storage.objects;
create policy platform_requests_read on storage.objects for select to authenticated
  using (bucket_id = 'platform-requests' and app.is_platform_admin());
drop policy if exists platform_requests_write on storage.objects;
create policy platform_requests_write on storage.objects for insert to authenticated
  with check (bucket_id = 'platform-requests' and app.is_platform_admin()
              and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------- live settings per AI employee
-- What the owner can change live for one AI employee without new code: extra instructions added to
-- its prompt, and the text model it uses. Append-only: every save is a new version; rolling back
-- saves an older version again, so the history stays complete. tenant_id null = all tenants;
-- a tenant row overrides the global one for that tenant only.
create table if not exists public.employee_versions (
  id uuid primary key default gen_random_uuid(),
  employee_id text not null check (employee_id ~ '^[a-z][a-z0-9_-]{1,39}$'),
  tenant_id uuid references public.tenants(id) on delete cascade,
  version int not null,
  instructions text not null default '' check (length(instructions) <= 4000),
  model_route text check (model_route is null or model_route ~ '^(apimart|sumopod|openrouter):[A-Za-z0-9_.\-/]{2,80}$'),
  note text check (note is null or length(note) <= 300),
  restored_from int,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists employee_versions_scope_version_uq
  on public.employee_versions (employee_id, coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), version);
alter table public.employee_versions enable row level security;
revoke all on public.employee_versions from public, anon, authenticated;
grant select on public.employee_versions to authenticated;
drop policy if exists employee_versions_admin_sel on public.employee_versions;
create policy employee_versions_admin_sel on public.employee_versions for select to authenticated using (app.is_platform_admin());

create or replace function public.admin_save_employee_version(p_employee text, p_tenant uuid, p_instructions text,
                                                              p_model_route text, p_note text, p_restore_from int default null)
returns int language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  perform app.assert_platform_admin();
  if p_tenant is not null and not exists (select 1 from public.tenants where id = p_tenant) then
    raise exception 'Tenant tidak ditemukan.';
  end if;
  -- Serialize saves for one scope so two tabs cannot write the same version number.
  perform pg_advisory_xact_lock(hashtext('employee_versions:' || p_employee || ':' || coalesce(p_tenant::text, '*')));
  select coalesce(max(e.version), 0) + 1 into v from public.employee_versions e
   where e.employee_id = p_employee and e.tenant_id is not distinct from p_tenant;
  insert into public.employee_versions(employee_id, tenant_id, version, instructions, model_route, note, restored_from)
  values (p_employee, p_tenant, v, btrim(coalesce(p_instructions, '')), nullif(btrim(coalesce(p_model_route, '')), ''),
          nullif(btrim(coalesce(p_note, '')), ''), p_restore_from);
  return v;
end $$;
revoke all on function public.admin_save_employee_version(text, uuid, text, text, text, int) from public, anon;
grant execute on function public.admin_save_employee_version(text, uuid, text, text, text, int) to authenticated;

-- For the worker, scoped to the tenant it is running for: the latest global and tenant version.
create or replace function app.employee_overrides(p_employee text)
returns table (scope text, instructions text, model_route text)
language sql stable security definer set search_path = '' as $$
  select 'global', g.instructions, g.model_route from (
    select e.instructions, e.model_route from public.employee_versions e
    where e.employee_id = p_employee and e.tenant_id is null order by e.version desc limit 1) g
  union all
  select 'tenant', t.instructions, t.model_route from (
    select e.instructions, e.model_route from public.employee_versions e
    where e.employee_id = p_employee and e.tenant_id = app.current_tenant() order by e.version desc limit 1) t;
$$;
revoke all on function app.employee_overrides(text) from public, anon, authenticated;
grant execute on function app.employee_overrides(text) to agent_runtime;

-- Recent work of one AI employee across tenants, for its page in Pusat Kendali.
create or replace function public.admin_employee_runs(p_employee text, p_limit int default 20)
returns table (created_at timestamptz, tenant_id uuid, tenant_name text, agent text, model text, ok boolean,
               cost_idr numeric, credits numeric, duration_ms int, error text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare k record;
begin
  perform app.assert_platform_admin();
  select * into k from app.credit_rates();
  return query
    select r.created_at, r.tenant_id, t.name, r.agent, r.model, r.ok, r.cost_idr,
           app.run_credits(r.agent, r.ok, r.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video),
           r.duration_ms, left(r.error, 300)
    from public.agent_runs r join public.tenants t on t.id = r.tenant_id
    where r.employee_id = p_employee
    order by r.created_at desc limit least(greatest(p_limit, 1), 100);
end $$;
revoke all on function public.admin_employee_runs(text, int) from public, anon;
grant execute on function public.admin_employee_runs(text, int) to authenticated;

-- Which tenants hired this employee, and in what state.
create or replace function public.admin_employee_hires(p_employee text)
returns table (tenant_id uuid, tenant_name text, slug text, status text, source text, starts_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select t.id, t.name, t.slug, e.status, e.source, e.starts_at
    from public.tenant_employees e join public.tenants t on t.id = e.tenant_id
    where e.employee_id = p_employee order by t.name;
end $$;
revoke all on function public.admin_employee_hires(text) from public, anon;
grant execute on function public.admin_employee_hires(text) to authenticated;
