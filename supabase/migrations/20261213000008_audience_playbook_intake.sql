-- Core platform building blocks, reusable by every vertical (book launch is the first user):
--   intake_answers    : questions the platform asks a client's team, answered inside the dashboard
--   contacts          : one audience table (reader list, RSVP, early readers, media, corporate)
--   playbook_progress : done-state of playbook steps (the steps themselves live in code, per vertical)
--   tenant_invites    : the client's own team joins the workspace by email
-- plus two public RPCs for the event RSVP page (anon, validated, tenant resolved from slug).

-- ---------------------------------------------------------------- intake
create table if not exists public.intake_answers (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  question_key text not null check (question_key ~ '^[a-z0-9_]{2,60}$'),
  answer text not null default '' check (char_length(answer) <= 8000),
  answered_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, question_key)
);
create index if not exists intake_answers_answered_by_idx on public.intake_answers (answered_by);
create trigger intake_answers_touch before update on public.intake_answers
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- contacts
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  segment text not null check (segment ~ '^[a-z_]{2,30}$'),
  status text not null default 'new' check (status ~ '^[a-z_]{2,30}$'),
  name text not null check (char_length(name) between 1 and 120),
  phone text check (phone ~ '^[0-9]{8,16}$'),
  email text check (char_length(email) <= 200),
  wa_optin boolean not null default false,
  source text not null default 'manual' check (source ~ '^[a-z_]{2,30}$'),
  queue_no int,
  rating smallint check (rating between 1 and 5),
  quote text check (char_length(quote) <= 1000),
  review_url text check (char_length(review_url) <= 500),
  note text check (char_length(note) <= 2000),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists contacts_phone_uniq on public.contacts (tenant_id, segment, phone) where phone is not null;
create index if not exists contacts_tenant_segment_idx on public.contacts (tenant_id, segment, created_at desc);
create index if not exists contacts_created_by_idx on public.contacts (created_by);
create trigger contacts_touch before update on public.contacts
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- playbook progress
create table if not exists public.playbook_progress (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  step_key text not null check (step_key ~ '^[a-z0-9_]{2,60}$'),
  done boolean not null default true,
  done_by uuid references auth.users(id) default auth.uid(),
  done_at timestamptz not null default now(),
  primary key (tenant_id, step_key)
);
create index if not exists playbook_progress_done_by_idx on public.playbook_progress (done_by);

-- ---------------------------------------------------------------- invites
create table if not exists public.tenant_invites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null default 'editor' check (role in ('admin','editor','approver')),
  invited_by uuid references auth.users(id) default auth.uid(),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists tenant_invites_uniq on public.tenant_invites (tenant_id, lower(email));
create index if not exists tenant_invites_email_idx on public.tenant_invites (lower(email)) where accepted_at is null;
create index if not exists tenant_invites_invited_by_idx on public.tenant_invites (invited_by);

-- ---------------------------------------------------------------- RLS
alter table public.intake_answers enable row level security;
alter table public.contacts enable row level security;
alter table public.playbook_progress enable row level security;
alter table public.tenant_invites enable row level security;

-- The client's whole team (any member) answers questions, manages contacts and ticks steps.
do $$
declare t text;
begin
  foreach t in array array['intake_answers','contacts','playbook_progress'] loop
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(tenant_id))', t||'_m_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.is_member(tenant_id))', t||'_m_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.is_member(tenant_id)) with check (app.is_member(tenant_id))', t||'_m_upd', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('grant select, insert, update on public.%I to agent_runtime', t);
    execute format('create policy %I on public.%I for all to agent_runtime using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant())', t||'_agent', t);
  end loop;
end $$;
-- Unticking a step is a delete (any member); deleting a contact is owner & admin only.
create policy playbook_progress_m_del on public.playbook_progress for delete to authenticated using (app.is_member(tenant_id));
create policy contacts_a_del on public.contacts for delete to authenticated using (app.has_role(tenant_id, array['owner','admin']));
grant delete on public.playbook_progress, public.contacts to authenticated;

create policy tenant_invites_m_sel on public.tenant_invites for select to authenticated using (app.is_member(tenant_id));
create policy tenant_invites_a_ins on public.tenant_invites for insert to authenticated
  with check (app.has_role(tenant_id, array['owner','admin']));
create policy tenant_invites_a_del on public.tenant_invites for delete to authenticated
  using (app.has_role(tenant_id, array['owner','admin']));
grant select, insert, delete on public.tenant_invites to authenticated;

-- ---------------------------------------------------------------- RPCs
-- Join every workspace that invited the signed-in email. Called after login.
create or replace function public.accept_invites() returns int
language plpgsql security definer set search_path = '' as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', '')); n int;
begin
  if auth.uid() is null or em = '' then return 0; end if;
  insert into public.memberships (tenant_id, user_id, role)
    select i.tenant_id, auth.uid(), i.role from public.tenant_invites i
    where lower(i.email) = em and i.accepted_at is null
  on conflict (tenant_id, user_id) do nothing;
  update public.tenant_invites set accepted_at = now() where lower(email) = em and accepted_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.accept_invites() from public, anon;
grant execute on function public.accept_invites() to authenticated;

-- Give an RSVP guest the next signing-queue number (security invoker: RLS still applies).
create or replace function public.event_checkin(p_contact uuid) returns int
language plpgsql set search_path = '' as $$
declare tid uuid; q int;
begin
  select tenant_id, queue_no into tid, q from public.contacts where id = p_contact;
  if tid is null then raise exception 'contact not found'; end if;
  if q is not null then return q; end if;
  perform pg_advisory_xact_lock(hashtext('queue:' || tid::text));
  select coalesce(max(queue_no), 0) + 1 into q from public.contacts where tenant_id = tid and segment = 'rsvp';
  update public.contacts set queue_no = q, status = 'checked_in' where id = p_contact;
  return q;
end $$;
revoke all on function public.event_checkin(uuid) from public, anon;
grant execute on function public.event_checkin(uuid) to authenticated;

-- Public event info for the RSVP page: only whitelisted event_* answers leave the tenant.
create or replace function public.event_public(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare tid uuid; tname text; info jsonb; cap int; n int; b jsonb;
begin
  select id, name into tid, tname from public.tenants where slug = p_slug;
  if tid is null then return null; end if;
  select coalesce(jsonb_object_agg(question_key, answer), '{}') into info from public.intake_answers
    where tenant_id = tid and question_key in
      ('event_title','event_branch','event_address','event_date','event_time','event_program','event_bonus','event_capacity','book_title');
  cap := coalesce(nullif(regexp_replace(info ->> 'event_capacity', '[^0-9]', '', 'g'), '')::int, 300);
  select count(*) into n from public.contacts where tenant_id = tid and segment = 'rsvp';
  select coalesce(branding, '{}') into b from public.tenant_config where tenant_id = tid;
  return info - 'event_capacity' || jsonb_build_object('tenant', tname, 'seats_left', greatest(cap - n, 0), 'open', n < cap,
    'photo', b ->> 'author_photo_url', 'host', b ->> 'display_name');
end $$;
revoke all on function public.event_public(text) from public;
grant execute on function public.event_public(text) to anon, authenticated;

-- Public RSVP: validated, deduplicated per phone, capped by event capacity.
create or replace function public.event_rsvp(p_slug text, p_name text, p_phone text, p_optin boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare tid uuid; cap int; n int; ph text; nm text := btrim(coalesce(p_name, ''));
begin
  select id into tid from public.tenants where slug = p_slug;
  if tid is null then return jsonb_build_object('ok', false, 'error', 'Acara tidak ditemukan'); end if;
  if char_length(nm) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'Nama 2–80 huruf'); end if;
  ph := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  if ph like '0%' then ph := '62' || substr(ph, 2); end if;
  if ph !~ '^62[0-9]{8,13}$' then return jsonb_build_object('ok', false, 'error', 'Nomor WhatsApp tidak valid'); end if;
  cap := coalesce((select nullif(regexp_replace(answer, '[^0-9]', '', 'g'), '')::int from public.intake_answers
                   where tenant_id = tid and question_key = 'event_capacity'), 300);
  perform pg_advisory_xact_lock(hashtext('rsvp:' || tid::text));
  if exists (select 1 from public.contacts where tenant_id = tid and segment = 'rsvp' and phone = ph) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  select count(*) into n from public.contacts where tenant_id = tid and segment = 'rsvp';
  if n >= cap then return jsonb_build_object('ok', false, 'error', 'Kuota tempat sudah penuh'); end if;
  insert into public.contacts (tenant_id, segment, status, name, phone, wa_optin, source, created_by)
    values (tid, 'rsvp', 'confirmed', nm, ph, coalesce(p_optin, false), 'rsvp_page', null);
  if coalesce(p_optin, false) then
    insert into public.contacts (tenant_id, segment, status, name, phone, wa_optin, source, created_by)
      values (tid, 'wa_list', 'new', nm, ph, true, 'rsvp_page', null)
    on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'already', false);
end $$;
revoke all on function public.event_rsvp(text, text, text, boolean) from public;
grant execute on function public.event_rsvp(text, text, text, boolean) to anon, authenticated;
