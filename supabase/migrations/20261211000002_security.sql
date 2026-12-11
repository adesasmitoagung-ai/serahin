-- Row Level Security, the agent_runtime role and RPCs.

-- ---------------------------------------------------------------- agent_runtime role
-- NOLOGIN here; enable login with a password set OUTSIDE the repo:
--   alter role agent_runtime with login password '<secret>';
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'agent_runtime') then
    create role agent_runtime nologin noinherit;
  end if;
end $$;
grant usage on schema public, app, extensions to agent_runtime;
grant execute on function app.current_tenant() to agent_runtime;

-- ---------------------------------------------------------------- enable RLS everywhere
do $$
declare t text;
begin
  foreach t in array array['tenants','memberships','tenant_config','channels','kb_documents','kb_chunks',
    'signals','content_items','assets','publications','approvals','jobs','agent_runs','counters']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- human (authenticated) policies
create policy tenants_member_read on public.tenants for select to authenticated
  using (app.is_member(id));
create policy tenants_admin_update on public.tenants for update to authenticated
  using (app.has_role(id, array['owner','admin']));

create policy memberships_read on public.memberships for select to authenticated
  using (app.is_member(tenant_id));
create policy memberships_admin_write on public.memberships for all to authenticated
  using (app.has_role(tenant_id, array['owner','admin']))
  with check (app.has_role(tenant_id, array['owner','admin']));

-- Generic tenant-scoped tables: members read/insert/update, admins delete.
do $$
declare t text;
begin
  foreach t in array array['tenant_config','channels','kb_documents','kb_chunks','signals',
    'content_items','assets','publications','jobs']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(tenant_id))', t||'_m_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.is_member(tenant_id))', t||'_m_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.is_member(tenant_id)) with check (app.is_member(tenant_id))', t||'_m_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (app.has_role(tenant_id, array[''owner'',''admin'']))', t||'_a_del', t);
  end loop;
end $$;

-- Approvals: only approver-capable roles can write; everyone in tenant can read.
create policy approvals_read on public.approvals for select to authenticated using (app.is_member(tenant_id));
create policy approvals_write on public.approvals for insert to authenticated
  with check (app.has_role(tenant_id, array['owner','admin','approver']) and approver = auth.uid());

-- Cost log: read-only for members.
create policy agent_runs_read on public.agent_runs for select to authenticated using (app.is_member(tenant_id));

-- ---------------------------------------------------------------- agent_runtime policies (one tenant per tx)
do $$
declare t text;
begin
  foreach t in array array['tenant_config','channels','kb_documents','kb_chunks','signals',
    'content_items','assets','publications','jobs','agent_runs','counters','approvals']
  loop
    execute format('grant select, insert, update on public.%I to agent_runtime', t);
    execute format('create policy %I on public.%I for all to agent_runtime using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant())', t||'_agent', t);
  end loop;
end $$;
grant select on public.tenants to agent_runtime;
create policy tenants_agent on public.tenants for select to agent_runtime using (id = app.current_tenant());

-- ---------------------------------------------------------------- RPCs
-- Create a tenant and make the caller its owner (onboarding).
create or replace function public.create_tenant(p_name text, p_slug text, p_code_prefix text default 'TK')
returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.tenants(name, slug, code_prefix) values (p_name, p_slug, upper(p_code_prefix)) returning id into tid;
  insert into public.memberships(tenant_id, user_id, role) values (tid, auth.uid(), 'owner');
  insert into public.tenant_config(tenant_id) values (tid);
  return tid;
end $$;
revoke all on function public.create_tenant(text,text,text) from public, anon;
grant execute on function public.create_tenant(text,text,text) to authenticated;

-- Claim due jobs across tenants for the worker. Returns only ids + tenant ids;
-- the worker then processes each job inside a transaction scoped to that tenant.
create or replace function app.claim_jobs(p_limit int default 5)
returns table (id uuid, tenant_id uuid, kind text, payload jsonb, attempts int)
language sql security definer set search_path = '' as $$
  update public.jobs j set status = 'running', locked_at = now(), attempts = j.attempts + 1
  where j.id in (
    select id from public.jobs
    where (status = 'queued' and run_after <= now())
       or (status = 'running' and locked_at < now() - interval '10 minutes' and attempts < max_attempts)
    order by run_after
    for update skip locked
    limit p_limit
  )
  returning j.id, j.tenant_id, j.kind, j.payload, j.attempts;
$$;
revoke all on function app.claim_jobs(int) from public, anon, authenticated;
grant execute on function app.claim_jobs(int) to agent_runtime;

-- Next value of a per-tenant counter (attribution codes). Runs under caller's RLS.
create or replace function app.next_counter(p_name text) returns int
language sql as $$
  insert into public.counters(tenant_id, name, value) values (app.current_tenant(), p_name, 1)
  on conflict (tenant_id, name) do update set value = public.counters.value + 1
  returning value;
$$;
grant execute on function app.next_counter(text) to agent_runtime;

-- Vector search restricted to the scoped tenant (RLS still applies: invoker rights).
create or replace function app.match_kb_chunks(p_embedding extensions.vector(1536), p_k int default 8)
returns table (id uuid, document_id uuid, content text, source_ref text, similarity float)
language sql stable set search_path = '' as $$
  select c.id, c.document_id, c.content, c.source_ref,
         1 - (c.embedding operator(extensions.<=>) p_embedding) as similarity
  from public.kb_chunks c
  where c.tenant_id = app.current_tenant() and c.embedding is not null
  order by c.embedding operator(extensions.<=>) p_embedding
  limit p_k;
$$;
grant execute on function app.match_kb_chunks(extensions.vector, int) to agent_runtime;

-- ---------------------------------------------------------------- storage: tenant-scoped paths
-- Objects live under "<tenant_id>/..." in the private bucket "tenant-files".
insert into storage.buckets (id, name, public) values ('tenant-files', 'tenant-files', false)
  on conflict (id) do nothing;

create policy tenant_files_read on storage.objects for select to authenticated
  using (bucket_id = 'tenant-files' and app.is_member(((storage.foldername(name))[1])::uuid));
create policy tenant_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'tenant-files' and app.is_member(((storage.foldername(name))[1])::uuid));
create policy tenant_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tenant-files' and app.has_role(((storage.foldername(name))[1])::uuid, array['owner','admin']));

grant usage on schema app to authenticated;
grant execute on function app.is_member(uuid), app.has_role(uuid, text[]) to authenticated;
