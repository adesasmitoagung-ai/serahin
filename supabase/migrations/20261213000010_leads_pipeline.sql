-- Leads & Closing: a lead pipeline on top of contacts (segment = 'lead').
--   contacts.stage            : cold / warm / hot / customer, set by the AI closer (Hazna) or by the team
--   lead_messages             : chat history per lead (pasted or imported WhatsApp/DM export; later the WA/IG APIs)
-- Same isolation model as every tenant table: members read/write their tenant, agent_runtime only in its scoped tenant.

alter table public.contacts
  add column if not exists stage text check (stage in ('cold','warm','hot','customer')),
  add column if not exists score smallint check (score between 0 and 100),
  add column if not exists stage_reason text check (char_length(stage_reason) <= 400),
  add column if not exists next_action text check (char_length(next_action) <= 300),
  add column if not exists reply_draft text check (char_length(reply_draft) <= 1500),
  add column if not exists stage_by text check (stage_by in ('ai','team')),
  add column if not exists stage_at timestamptz,
  add column if not exists last_message_at timestamptz;

create index if not exists contacts_lead_stage_idx on public.contacts (tenant_id, stage, last_message_at desc) where segment = 'lead';

create table if not exists public.lead_messages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  contact_id uuid not null references public.contacts(id) on delete cascade,
  direction text not null check (direction in ('in','out')),
  sender text check (char_length(sender) <= 120),
  body text not null check (char_length(body) between 1 and 4000),
  sent_at timestamptz,
  source text not null default 'paste' check (source ~ '^[a-z_]{2,30}$'),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists lead_messages_contact_idx on public.lead_messages (tenant_id, contact_id, sent_at);
create index if not exists lead_messages_created_by_idx on public.lead_messages (created_by);

alter table public.lead_messages enable row level security;
create policy lead_messages_m_sel on public.lead_messages for select to authenticated using (app.is_member(tenant_id));
create policy lead_messages_m_ins on public.lead_messages for insert to authenticated with check (app.is_member(tenant_id));
create policy lead_messages_a_del on public.lead_messages for delete to authenticated using (app.has_role(tenant_id, array['owner','admin']));
grant select, insert, delete on public.lead_messages to authenticated;
grant select on public.lead_messages to agent_runtime;
create policy lead_messages_agent on public.lead_messages for select to agent_runtime using (tenant_id = app.current_tenant());
