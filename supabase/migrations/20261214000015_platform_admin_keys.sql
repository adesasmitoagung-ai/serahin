-- Pusat Kendali serahin: platform super-admin, central provider keys in Supabase Vault,
-- cross-tenant overview, and per-employee usage on agent_runs.
--
-- Tenants never see or enter provider keys. Only platform admins (app.platform_admins) can set,
-- clear or test them, and no RPC ever returns a key value to a signed-in user. The worker
-- (agent_runtime) reads the decrypted values through app.provider_secrets(); env vars stay as fallback.

-- ---------------------------------------------------------------- platform admins
create table if not exists app.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table app.platform_admins enable row level security;
revoke all on app.platform_admins from public, anon, authenticated;

-- Bootstrap: when nobody is admin yet and the platform has exactly one account (the owner, who
-- signed up before any client), that account becomes admin. With more accounts nothing is
-- guessed: add the admin by user id. No email in this public repo.
insert into app.platform_admins(user_id)
select id from auth.users
where not exists (select 1 from app.platform_admins)
  and (select count(*) from auth.users) = 1;

create or replace function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app.platform_admins where user_id = auth.uid());
$$;
revoke all on function app.is_platform_admin() from public, anon;
grant execute on function app.is_platform_admin() to authenticated;

-- Exposed to the app (PostgREST serves the public schema).
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_platform_admin();
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Only platform admins create tenants now (clients get their workspace from serahin).
create or replace function public.create_tenant(p_name text, p_slug text, p_code_prefix text default 'TK')
returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not app.is_platform_admin() then
    raise exception 'Workspace baru hanya dibuat oleh tim serahin.' using errcode = '42501';
  end if;
  insert into public.tenants(name, slug, code_prefix) values (p_name, p_slug, upper(p_code_prefix)) returning id into tid;
  insert into public.memberships(tenant_id, user_id, role) values (tid, auth.uid(), 'owner');
  insert into public.tenant_config(tenant_id) values (tid);
  return tid;
end $$;
revoke all on function public.create_tenant(text,text,text) from public, anon;
grant execute on function public.create_tenant(text,text,text) to authenticated;

-- ---------------------------------------------------------------- provider keys (Vault)
-- Allowlist of keys the code knows. The value lives encrypted in vault.secrets; this table keeps
-- only metadata: a 4-character hint, who changed it, and the last test result.
create table if not exists app.provider_keys (
  name text primary key check (name ~ '^[A-Z][A-Z0-9_]{2,40}$'),
  label text not null,
  purpose text not null,
  vault_id uuid,
  hint text,
  updated_at timestamptz,
  updated_by uuid,
  last_test_at timestamptz,
  last_test_ok boolean,
  last_error text
);
alter table app.provider_keys enable row level security;
revoke all on app.provider_keys from public, anon, authenticated;

insert into app.provider_keys(name, label, purpose) values
  ('APIMART_API_KEY', 'APIMart', 'Gateway utama: teks, gambar, dan video AI'),
  ('SUMOPOD_API_KEY', 'SumoPod', 'Model teks cadangan'),
  ('OPENROUTER_API_KEY', 'OpenRouter', 'Model teks cadangan'),
  ('APIFY_TOKEN', 'Apify', 'Riset TikTok dan Instagram'),
  ('YOUTUBE_API_KEY', 'YouTube Data API', 'Riset YouTube Shorts (gratis, kuota harian)'),
  ('HEYGEN_API_KEY', 'HeyGen', 'Video AI Twin (avatar)'),
  ('SUPABASE_SECRET_KEY', 'Supabase secret key', 'Menyimpan gambar dan video permanen di Storage')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

create or replace function app.assert_platform_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then
    raise exception 'Hanya super-admin serahin.' using errcode = '42501';
  end if;
end $$;
revoke all on function app.assert_platform_admin() from public, anon;
grant execute on function app.assert_platform_admin() to authenticated;

-- Status list for the Kunci Provider page. Never returns a value.
create or replace function public.admin_provider_keys()
returns table (name text, label text, purpose text, configured boolean, hint text, updated_at timestamptz,
               last_test_at timestamptz, last_test_ok boolean, last_error text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select k.name, k.label, k.purpose, k.vault_id is not null, k.hint, k.updated_at,
           k.last_test_at, k.last_test_ok, k.last_error
    from app.provider_keys k order by k.name;
end $$;

create or replace function public.admin_set_provider_key(p_name text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v text := btrim(coalesce(p_value, ''));
  vid uuid;
begin
  perform app.assert_platform_admin();
  select vault_id into vid from app.provider_keys where name = p_name for update;
  if not found then raise exception 'Key tidak dikenal: %', p_name; end if;
  if length(v) < 8 or length(v) > 4000 or v ~ '\s' then raise exception 'Isi key tidak valid.'; end if;
  if vid is null then
    select id into vid from vault.secrets where name = 'provider:' || p_name;
  end if;
  if vid is null then
    vid := vault.create_secret(v, 'provider:' || p_name, 'serahin provider key (Pusat Kendali)');
  else
    perform vault.update_secret(vid, v);
  end if;
  update app.provider_keys
     set vault_id = vid, hint = right(v, 4), updated_at = now(), updated_by = auth.uid(),
         last_test_at = null, last_test_ok = null, last_error = null
   where name = p_name;
end $$;

create or replace function public.admin_clear_provider_key(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare vid uuid;
begin
  perform app.assert_platform_admin();
  select vault_id into vid from app.provider_keys where name = p_name for update;
  if not found then raise exception 'Key tidak dikenal: %', p_name; end if;
  if vid is not null then delete from vault.secrets where id = vid; end if;
  update app.provider_keys
     set vault_id = null, hint = null, updated_at = now(), updated_by = auth.uid(),
         last_test_at = null, last_test_ok = null, last_error = null
   where name = p_name;
end $$;

create or replace function public.admin_record_provider_test(p_name text, p_ok boolean, p_error text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  update app.provider_keys
     set last_test_at = now(), last_test_ok = p_ok, last_error = left(p_error, 500)
   where name = p_name;
  if not found then raise exception 'Key tidak dikenal: %', p_name; end if;
end $$;

revoke all on function public.admin_provider_keys() from public, anon;
revoke all on function public.admin_set_provider_key(text, text) from public, anon;
revoke all on function public.admin_clear_provider_key(text) from public, anon;
revoke all on function public.admin_record_provider_test(text, boolean, text) from public, anon;
grant execute on function public.admin_provider_keys() to authenticated;
grant execute on function public.admin_set_provider_key(text, text) to authenticated;
grant execute on function public.admin_clear_provider_key(text) to authenticated;
grant execute on function public.admin_record_provider_test(text, boolean, text) to authenticated;

-- Decrypted values for the server-side worker only (src/lib/secrets.ts). Not for signed-in users.
create or replace function app.provider_secrets() returns table (name text, value text)
language sql stable security definer set search_path = '' as $$
  select k.name, s.decrypted_secret
  from app.provider_keys k join vault.decrypted_secrets s on s.id = k.vault_id;
$$;
revoke all on function app.provider_secrets() from public, anon, authenticated;
grant execute on function app.provider_secrets() to agent_runtime;

-- ---------------------------------------------------------------- usage per AI employee
alter table public.agent_runs add column if not exists employee_id text;
create index if not exists agent_runs_tenant_employee_idx on public.agent_runs (tenant_id, employee_id, created_at);

-- Backfill from the workforce catalog as of this migration; new rows are filled by the code.
update public.agent_runs r set employee_id = m.employee_id
from (values
  ('conversation_miner', 'nadia'), ('closer', 'hazna'), ('lead_scorer', 'hazna'), ('follow_up', 'aiza'),
  ('book_researcher', 'laras'), ('viral_scout', 'bima'), ('strategist', 'arif'), ('scriptwriter', 'sekar'),
  ('qc', 'tari'), ('outreach', 'citra'), ('community', 'wulan'),
  ('image_render', 'dimas'), ('video_render', 'dimas')
) as m(agent, employee_id)
where r.employee_id is null and r.agent = m.agent;
update public.agent_runs set employee_id = 'bima' where employee_id is null and agent like 'research:%';

-- ---------------------------------------------------------------- cross-tenant overview
create or replace function public.admin_tenants()
returns table (id uuid, name text, slug text, created_at timestamptz, members int, employees_active int,
               runs_30d int, cost_idr_30d numeric, cost_idr_month numeric, cost_idr_total numeric, last_run_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select t.id, t.name, t.slug, t.created_at,
      (select count(*)::int from public.memberships m where m.tenant_id = t.id),
      (select count(*)::int from public.tenant_employees e where e.tenant_id = t.id and e.status in ('active','trial')),
      (select count(*)::int from public.agent_runs r where r.tenant_id = t.id and r.created_at >= now() - interval '30 days'),
      (select coalesce(sum(r.cost_idr), 0) from public.agent_runs r where r.tenant_id = t.id and r.created_at >= now() - interval '30 days'),
      (select coalesce(sum(r.cost_idr), 0) from public.agent_runs r where r.tenant_id = t.id
         and r.created_at >= date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'),
      (select coalesce(sum(r.cost_idr), 0) from public.agent_runs r where r.tenant_id = t.id),
      (select max(r.created_at) from public.agent_runs r where r.tenant_id = t.id)
    from public.tenants t order by t.created_at;
end $$;

-- Cost per AI employee for one tenant over the last p_days days.
create or replace function public.admin_tenant_usage(p_tenant uuid, p_days int default 30)
returns table (employee_id text, runs int, failed int, cost_idr numeric, last_run_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select coalesce(r.employee_id, 'lainnya'), count(*)::int, count(*) filter (where not r.ok)::int,
           coalesce(sum(r.cost_idr), 0), max(r.created_at)
    from public.agent_runs r
    where r.tenant_id = p_tenant and r.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 366))
    group by 1 order by 4 desc;
end $$;

revoke all on function public.admin_tenants() from public, anon;
revoke all on function public.admin_tenant_usage(uuid, int) from public, anon;
grant execute on function public.admin_tenants() to authenticated;
grant execute on function public.admin_tenant_usage(uuid, int) to authenticated;

-- ---------------------------------------------------------------- platform defaults (models)
-- Non-secret platform-wide defaults the super-admin sets once for every tenant. Empty value means
-- "use the env var or the code default". Per-tenant overrides stay in tenant_config.ai.
create table if not exists app.platform_settings (
  name text primary key check (name ~ '^[A-Z][A-Z0-9_]{2,40}$'),
  label text not null,
  purpose text not null,
  value text,
  updated_at timestamptz,
  updated_by uuid
);
alter table app.platform_settings enable row level security;
revoke all on app.platform_settings from public, anon, authenticated;

insert into app.platform_settings(name, label, purpose) values
  ('AI_ROUTE_WRITER', 'Model teks utama (penulis)', 'Naskah, strategi, closing. Format provider:model'),
  ('AI_ROUTE_FAST', 'Model teks cepat', 'QC, klasifikasi, tugas ringan. Format provider:model'),
  ('AI_FALLBACK_ROUTES', 'Model cadangan', 'Dicoba berurutan bila model utama gagal, pisahkan dengan koma'),
  ('AI_ROUTE_EMBEDDING', 'Model embedding', 'Pencarian di pengetahuan bisnis. Format provider:model'),
  ('MEDIA_IMAGE_MODEL', 'Model gambar', 'Model APIMart untuk gambar dan carousel'),
  ('APIMART_VIDEO_MODEL', 'Model video AI', 'Model APIMart untuk klip video 8 detik')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

create or replace function public.admin_platform_settings()
returns table (name text, label text, purpose text, value text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query select s.name, s.label, s.purpose, s.value, s.updated_at from app.platform_settings s order by s.name;
end $$;

create or replace function public.admin_set_platform_setting(p_name text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  update app.platform_settings
     set value = nullif(btrim(coalesce(p_value, '')), ''), updated_at = now(), updated_by = auth.uid()
   where name = p_name;
  if not found then raise exception 'Pengaturan tidak dikenal: %', p_name; end if;
end $$;

revoke all on function public.admin_platform_settings() from public, anon;
revoke all on function public.admin_set_platform_setting(text, text) from public, anon;
grant execute on function public.admin_platform_settings() to authenticated;
grant execute on function public.admin_set_platform_setting(text, text) to authenticated;

create or replace function app.platform_setting_values() returns table (name text, value text)
language sql stable security definer set search_path = '' as $$
  select s.name, s.value from app.platform_settings s where s.value is not null;
$$;
revoke all on function app.platform_setting_values() from public, anon, authenticated;
grant execute on function app.platform_setting_values() to agent_runtime;

-- ---------------------------------------------------------------- per-tenant limits
-- Set only by the super-admin. Members may read their own row; the worker checks the cap
-- before each job. The credit wallet (stage 2) will live here too.
create table if not exists public.tenant_limits (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  monthly_cost_cap_idr numeric check (monthly_cost_cap_idr is null or monthly_cost_cap_idr >= 0),
  note text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.tenant_limits enable row level security;
revoke all on public.tenant_limits from public, anon, authenticated;
grant select on public.tenant_limits to authenticated;
drop policy if exists tenant_limits_m_sel on public.tenant_limits;
create policy tenant_limits_m_sel on public.tenant_limits for select to authenticated using (app.is_member(tenant_id));
grant select on public.tenant_limits to agent_runtime;
drop policy if exists tenant_limits_agent on public.tenant_limits;
create policy tenant_limits_agent on public.tenant_limits for select to agent_runtime using (tenant_id = app.current_tenant());

-- Spend this calendar month (Asia/Jakarta) against the cap, for the scoped tenant.
create or replace function app.tenant_cost_status()
returns table (cap_idr numeric, spent_idr numeric)
language sql stable security definer set search_path = '' as $$
  select (select l.monthly_cost_cap_idr from public.tenant_limits l where l.tenant_id = app.current_tenant()),
         (select coalesce(sum(r.cost_idr), 0) from public.agent_runs r
           where r.tenant_id = app.current_tenant()
             and r.created_at >= date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');
$$;
revoke all on function app.tenant_cost_status() from public, anon, authenticated;
grant execute on function app.tenant_cost_status() to agent_runtime;

-- ---------------------------------------------------------------- tenant settings owned by serahin
-- Model routing, research, AI Twin avatar and daily content quotas drive provider cost, so only
-- the super-admin changes them (Pusat Kendali). Tenant owners keep voice, offer, slots, branding.
-- Not security definer: it must see the caller's role (admin RPCs run as the owner and pass).
create or replace function app.guard_platform_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.ai, new.research, new.avatar, new.quotas) is distinct from (old.ai, old.research, old.avatar, old.quotas)
     and not app.is_platform_admin() then
    raise exception 'Pengaturan model, riset, avatar, dan kuota diatur tim serahin di Pusat Kendali.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tenant_config_platform_guard on public.tenant_config;
create trigger tenant_config_platform_guard before update on public.tenant_config
  for each row execute function app.guard_platform_config();

create or replace function public.admin_tenant_config(p_tenant uuid)
returns table (ai jsonb, research jsonb, avatar jsonb, quotas jsonb, monthly_cost_cap_idr numeric, note text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select c.ai, c.research, c.avatar, c.quotas, l.monthly_cost_cap_idr, l.note
    from public.tenant_config c left join public.tenant_limits l on l.tenant_id = c.tenant_id
    where c.tenant_id = p_tenant;
end $$;

create or replace function public.admin_set_tenant_config(p_tenant uuid, p_ai jsonb, p_research jsonb, p_avatar jsonb, p_quotas jsonb,
                                                          p_cap_idr numeric, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if jsonb_typeof(p_ai) <> 'object' or jsonb_typeof(p_research) <> 'object'
     or jsonb_typeof(p_avatar) <> 'object' or jsonb_typeof(p_quotas) <> 'object' then
    raise exception 'Setiap pengaturan harus berupa objek JSON.';
  end if;
  update public.tenant_config set ai = p_ai, research = p_research, avatar = p_avatar, quotas = p_quotas
   where tenant_id = p_tenant;
  if not found then raise exception 'Tenant tidak ditemukan.'; end if;
  insert into public.tenant_limits(tenant_id, monthly_cost_cap_idr, note, updated_at, updated_by)
  values (p_tenant, p_cap_idr, nullif(btrim(coalesce(p_note, '')), ''), now(), auth.uid())
  on conflict (tenant_id) do update
    set monthly_cost_cap_idr = excluded.monthly_cost_cap_idr, note = excluded.note,
        updated_at = now(), updated_by = auth.uid();
end $$;

revoke all on function public.admin_tenant_config(uuid) from public, anon;
revoke all on function public.admin_set_tenant_config(uuid, jsonb, jsonb, jsonb, jsonb, numeric, text) from public, anon;
grant execute on function public.admin_tenant_config(uuid) to authenticated;
grant execute on function public.admin_set_tenant_config(uuid, jsonb, jsonb, jsonb, jsonb, numeric, text) to authenticated;

-- ---------------------------------------------------------------- owner console: provider cost and health
-- Provider is the prefix of agent_runs.model (apimart:..., sumopod:...); research runs log the Apify actor
-- (owner~name) or youtube-data-api.
create or replace function public.admin_provider_costs()
returns table (provider text, runs_month int, failed_month int, cost_idr_month numeric, cost_idr_30d numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m timestamptz := date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
begin
  perform app.assert_platform_admin();
  return query
    select case when r.model like 'youtube%' then 'youtube'
                when r.model like '%~%' then 'apify'
                else split_part(r.model, ':', 1) end,
           count(*) filter (where r.created_at >= m)::int,
           count(*) filter (where r.created_at >= m and not r.ok)::int,
           coalesce(sum(r.cost_idr) filter (where r.created_at >= m), 0),
           coalesce(sum(r.cost_idr) filter (where r.created_at >= now() - interval '30 days'), 0)
    from public.agent_runs r
    where r.created_at >= least(m, now() - interval '30 days')
    group by 1 order by 4 desc;
end $$;

-- Jobs that need a look: failed in the last 7 days, or queued and overdue by 30 minutes.
create or replace function public.admin_health()
returns table (tenant_id uuid, tenant_name text, failed_7d int, stuck int, last_error text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query
    select t.id, t.name,
           count(*) filter (where j.status = 'failed' and j.created_at >= now() - interval '7 days')::int,
           count(*) filter (where j.status = 'queued' and j.run_after < now() - interval '30 minutes')::int,
           (array_agg(left(j.last_error, 200) order by j.created_at desc)
              filter (where j.status = 'failed' and j.last_error is not null))[1]
    from public.tenants t
    join public.jobs j on j.tenant_id = t.id
    where j.created_at >= now() - interval '7 days' or j.status = 'queued'
    group by t.id, t.name
    having count(*) filter (where j.status = 'failed' and j.created_at >= now() - interval '7 days') > 0
        or count(*) filter (where j.status = 'queued' and j.run_after < now() - interval '30 minutes') > 0
    order by 3 desc, 4 desc;
end $$;

revoke all on function public.admin_provider_costs() from public, anon;
revoke all on function public.admin_health() from public, anon;
grant execute on function public.admin_provider_costs() to authenticated;
grant execute on function public.admin_health() to authenticated;
