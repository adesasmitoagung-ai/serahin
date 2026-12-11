-- "Kantor tim AI": per-tenant branding + briefs (instructions a client gives one AI employee).

-- Branding lives with the rest of the tenant config: theme colours, display name, author photo.
-- Shape: {"preset":"book","primary":"#c2186f","accent":"#e8a400","display_name":"Bu Siwi",
--         "author_photo_path":"<tenant_id>/branding/author.jpg","author_photo_url":"<signed url>"}
alter table public.tenant_config add column if not exists branding jsonb not null default '{}';

-- Index the remaining FK the advisor flagged.
create index if not exists approvals_content_item_id_idx on public.approvals (content_item_id);

create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  agent text not null check (agent ~ '^[a-z_]{2,40}$'),
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'new' check (status in ('new','done')),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists briefs_tenant_created_idx on public.briefs (tenant_id, created_at desc);
create index if not exists briefs_created_by_idx on public.briefs (created_by);
alter table public.briefs enable row level security;

create policy briefs_m_sel on public.briefs for select to authenticated
  using (app.is_member(tenant_id));
create policy briefs_m_ins on public.briefs for insert to authenticated
  with check (app.is_member(tenant_id) and created_by = (select auth.uid()));
create policy briefs_a_upd on public.briefs for update to authenticated
  using (app.has_role(tenant_id, array['owner','admin'])) with check (app.has_role(tenant_id, array['owner','admin']));
create policy briefs_a_del on public.briefs for delete to authenticated
  using (app.has_role(tenant_id, array['owner','admin']));
grant select, insert, update, delete on public.briefs to authenticated;

grant select, insert, update on public.briefs to agent_runtime;
create policy briefs_agent on public.briefs for all to agent_runtime
  using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant());
