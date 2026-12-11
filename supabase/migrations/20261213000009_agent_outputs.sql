-- Deliverables an AI employee hands to the client team (message kits, pitches, session plans).
-- Generic across agents and verticals: `agent` = employee id, `kind` = deliverable type, `body` = validated JSON.
create table if not exists public.agent_outputs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  agent text not null check (agent ~ '^[a-z_]{2,40}$'),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  title text not null check (char_length(title) between 1 and 200),
  body jsonb not null default '{}',
  job_id uuid references public.jobs(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agent_outputs_tenant_agent_idx on public.agent_outputs (tenant_id, agent, created_at desc);
create index if not exists agent_outputs_job_id_idx on public.agent_outputs (job_id);
alter table public.agent_outputs enable row level security;

create policy agent_outputs_m_sel on public.agent_outputs for select to authenticated using (app.is_member(tenant_id));
create policy agent_outputs_a_del on public.agent_outputs for delete to authenticated using (app.has_role(tenant_id, array['owner','admin']));
grant select, delete on public.agent_outputs to authenticated;

grant select, insert on public.agent_outputs to agent_runtime;
create policy agent_outputs_agent on public.agent_outputs for all to agent_runtime
  using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant());
