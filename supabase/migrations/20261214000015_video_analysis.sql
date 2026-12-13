-- Analisa Video (Pusat Kendali): the serahin owner pastes a TikTok / Instagram / YouTube link,
-- the worker reads the video with Gemini and maps it to what serahin can sell or learn from:
-- AI employees to pitch, services, digital product ideas, and knowledge-base entries.
--
-- This is platform data, not tenant data: only platform admins can read or write it. The worker
-- (agent_runtime, which normally sees one tenant at a time) never gets table access; it goes through
-- the three security definer functions below. A KB insight reaches a tenant only when an admin
-- pushes it with admin_apply_video_insight_kb(), which writes a normal kb_documents row + kb_embed job.

-- ---------------------------------------------------------------- platform admins
-- Same definitions as the Pusat Kendali migration (feat/platform-admin-keys), written idempotently
-- so either migration can land first.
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

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_platform_admin();
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- ---------------------------------------------------------------- analyses
create table if not exists public.video_analyses (
  id uuid primary key default gen_random_uuid(),
  url text not null check (char_length(url) between 10 and 600),
  platform text not null check (platform in ('youtube','tiktok','instagram')),
  -- Owner's note: what he wants to learn from this video (optional, steers the mapping).
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts int not null default 0,
  max_attempts int not null default 2,
  locked_at timestamptz,
  -- Caption, author, duration, views... whatever the platform gave us.
  source jsonb not null default '{}',
  -- How the video reached the model: youtube_url | inline | file_url (plus "+yt_download" when the YouTube fallback ran).
  route text,
  model text,
  analysis jsonb,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(10,5) not null default 0,
  cost_idr numeric(12,0) not null default 0,
  -- What this analysis would cost a tenant in serahin credits (Rp100/credit, provider cost x3).
  credits_equiv int not null default 0,
  error text,
  requested_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists video_analyses_created on public.video_analyses(created_at desc);
create index if not exists video_analyses_queue on public.video_analyses(status, created_at) where status in ('queued','running');

alter table public.video_analyses enable row level security;
revoke all on public.video_analyses from public, anon, authenticated;
grant select, insert on public.video_analyses to authenticated;
drop policy if exists video_analyses_admin_sel on public.video_analyses;
create policy video_analyses_admin_sel on public.video_analyses for select to authenticated using (app.is_platform_admin());
drop policy if exists video_analyses_admin_ins on public.video_analyses;
create policy video_analyses_admin_ins on public.video_analyses for insert to authenticated
  with check (app.is_platform_admin() and status = 'queued' and attempts = 0 and analysis is null);

-- ---------------------------------------------------------------- insights (one row per mapped item)
create table if not exists public.video_insights (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.video_analyses(id) on delete cascade,
  kind text not null check (kind in ('karyawan_ai','layanan','produk_digital','kb')),
  title text not null,
  detail jsonb not null default '{}',
  -- 0-100: how strongly the video supports this item.
  score int not null default 50 check (score between 0 and 100),
  status text not null default 'baru' check (status in ('baru','dipakai','diabaikan')),
  applied_tenant uuid references public.tenants(id) on delete set null,
  applied_ref uuid,
  applied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists video_insights_analysis on public.video_insights(analysis_id);
create index if not exists video_insights_kind on public.video_insights(kind, status, created_at desc);

alter table public.video_insights enable row level security;
revoke all on public.video_insights from public, anon, authenticated;
grant select on public.video_insights to authenticated;
drop policy if exists video_insights_admin_sel on public.video_insights;
create policy video_insights_admin_sel on public.video_insights for select to authenticated using (app.is_platform_admin());

-- ---------------------------------------------------------------- worker functions (agent_runtime)
-- Claim one due analysis. A run stuck for 10 minutes is retried until max_attempts.
create or replace function app.claim_video_analysis()
returns table (id uuid, url text, platform text, note text, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  -- A run stuck past its last attempt ends as failed instead of hanging in "running".
  update public.video_analyses a set status = 'failed', error = coalesce(a.error, 'Waktu habis'), finished_at = now()
  where a.status = 'running' and a.locked_at < now() - interval '10 minutes' and a.attempts >= a.max_attempts;
  return query
  update public.video_analyses v set status = 'running', locked_at = now(), attempts = v.attempts + 1
  where v.id = (
    select a.id from public.video_analyses a
    where a.status = 'queued'
       or (a.status = 'running' and a.locked_at < now() - interval '10 minutes' and a.attempts < a.max_attempts)
    order by a.created_at
    for update skip locked
    limit 1
  )
  returning v.id, v.url, v.platform, v.note, v.attempts;
end $$;
revoke all on function app.claim_video_analysis() from public, anon, authenticated;
grant execute on function app.claim_video_analysis() to agent_runtime;

-- Save the result and its insights in one step. p_insights: [{kind,title,detail,score}, ...]
create or replace function app.finish_video_analysis(
  p_id uuid, p_source jsonb, p_route text, p_model text, p_analysis jsonb, p_insights jsonb,
  p_input_tokens int, p_output_tokens int, p_cost_usd numeric, p_cost_idr numeric, p_credits int
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.video_analyses set
    status = 'done', source = coalesce(p_source, '{}'), route = p_route, model = p_model, analysis = p_analysis,
    input_tokens = coalesce(p_input_tokens, 0), output_tokens = coalesce(p_output_tokens, 0),
    cost_usd = coalesce(p_cost_usd, 0), cost_idr = coalesce(p_cost_idr, 0), credits_equiv = coalesce(p_credits, 0),
    error = null, finished_at = now()
  where id = p_id and status = 'running';
  if not found then raise exception 'analisa % tidak sedang berjalan', p_id; end if;
  delete from public.video_insights where analysis_id = p_id;
  insert into public.video_insights (analysis_id, kind, title, detail, score)
  select p_id, i->>'kind', left(i->>'title', 200), coalesce(i->'detail', '{}'),
         least(100, greatest(0, coalesce((i->>'score')::int, 50)))
  from jsonb_array_elements(coalesce(p_insights, '[]')) i
  where i->>'kind' in ('karyawan_ai','layanan','produk_digital','kb') and coalesce(i->>'title', '') <> '';
end $$;
revoke all on function app.finish_video_analysis(uuid, jsonb, text, text, jsonb, jsonb, int, int, numeric, numeric, int) from public, anon, authenticated;
grant execute on function app.finish_video_analysis(uuid, jsonb, text, text, jsonb, jsonb, int, int, numeric, numeric, int) to agent_runtime;

-- Record a failure: back to the queue while attempts remain, else failed. Spent cost is kept.
create or replace function app.fail_video_analysis(p_id uuid, p_error text, p_final boolean, p_source jsonb, p_cost_usd numeric, p_cost_idr numeric)
returns void
language sql security definer set search_path = '' as $$
  update public.video_analyses set
    status = case when p_final or attempts >= max_attempts then 'failed' else 'queued' end,
    error = left(p_error, 1000),
    source = case when p_source is null or p_source = '{}'::jsonb then source else p_source end,
    cost_usd = cost_usd + coalesce(p_cost_usd, 0), cost_idr = cost_idr + coalesce(p_cost_idr, 0),
    finished_at = case when p_final or attempts >= max_attempts then now() else null end
  where id = p_id and status = 'running';
$$;
revoke all on function app.fail_video_analysis(uuid, text, boolean, jsonb, numeric, numeric) from public, anon, authenticated;
grant execute on function app.fail_video_analysis(uuid, text, boolean, jsonb, numeric, numeric) to agent_runtime;

-- ---------------------------------------------------------------- admin actions
create or replace function public.admin_set_video_insight_status(p_insight uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then raise exception 'khusus admin serahin' using errcode = '42501'; end if;
  if p_status not in ('baru','dipakai','diabaikan') then raise exception 'status tidak dikenal'; end if;
  update public.video_insights set status = p_status,
    applied_at = case when p_status = 'dipakai' then coalesce(applied_at, now()) else applied_at end
  where id = p_insight;
end $$;
revoke all on function public.admin_set_video_insight_status(uuid, text) from public, anon;
grant execute on function public.admin_set_video_insight_status(uuid, text) to authenticated;

-- Push a KB insight into one tenant's knowledge base (embedded by the normal kb_embed job).
create or replace function public.admin_apply_video_insight_kb(p_insight uuid, p_tenant uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  ins public.video_insights;
  src text;
  body text;
  doc uuid;
begin
  if not app.is_platform_admin() then raise exception 'khusus admin serahin' using errcode = '42501'; end if;
  select * into ins from public.video_insights where id = p_insight;
  if ins.id is null or ins.kind <> 'kb' then raise exception 'insight KB tidak ditemukan'; end if;
  if not exists (select 1 from public.tenants where id = p_tenant) then raise exception 'tenant tidak ditemukan'; end if;
  select url into src from public.video_analyses where id = ins.analysis_id;
  body := coalesce(nullif(ins.detail->>'isi', ''), ins.title) || E'\n\nSumber: analisa video ' || coalesce(src, '');
  insert into public.kb_documents (tenant_id, title, kind, content_text, created_by)
  values (p_tenant, left('Video: ' || ins.title, 200), 'other', body, auth.uid())
  returning id into doc;
  insert into public.jobs (tenant_id, kind, payload) values (p_tenant, 'kb_embed', jsonb_build_object('document_id', doc));
  update public.video_insights set status = 'dipakai', applied_tenant = p_tenant, applied_ref = doc, applied_at = now()
  where id = p_insight;
  return doc;
end $$;
revoke all on function public.admin_apply_video_insight_kb(uuid, uuid) from public, anon;
grant execute on function public.admin_apply_video_insight_kb(uuid, uuid) to authenticated;

-- Tenant list for the KB target picker (admins see every tenant; nobody else gets rows).
create or replace function public.admin_tenant_options() returns table (id uuid, name text, slug text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_platform_admin() then raise exception 'khusus admin serahin' using errcode = '42501'; end if;
  return query select t.id, t.name, t.slug from public.tenants t order by t.name;
end $$;
revoke all on function public.admin_tenant_options() from public, anon;
grant execute on function public.admin_tenant_options() to authenticated;
