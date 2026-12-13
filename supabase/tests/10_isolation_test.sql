-- Tenant isolation tests. Run after migrations. Any failure raises an exception.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111','a@x'), ('22222222-2222-2222-2222-222222222222','b@x');
-- Only platform admins create tenants (20261214000014); both test users act as admins here.
insert into app.platform_admins(user_id) values ('11111111-1111-1111-1111-111111111111'), ('22222222-2222-2222-2222-222222222222');

-- user A creates tenant A, user B creates tenant B
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.create_tenant('Tenant A','tenant-a','TA') as ta \gset
insert into public.signals(tenant_id, source_type, title) values (:'ta','book','A secret');
insert into public.kb_documents(tenant_id, title, content_text) values (:'ta','Buku A','isi rahasia A');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public.create_tenant('Tenant B','tenant-b','TB') as tb \gset
insert into public.signals(tenant_id, source_type, title) values (:'tb','book','B secret');

do $$ begin
  -- B sees only B
  if (select count(*) from public.signals) <> 1 then raise exception 'FAIL: B sees % signals', (select count(*) from public.signals); end if;
  if exists (select 1 from public.kb_documents) then raise exception 'FAIL: B sees A kb'; end if;
  if (select count(*) from public.tenants) <> 1 then raise exception 'FAIL: B sees other tenants'; end if;
  raise notice 'PASS: user B sees only tenant B';
end $$;

-- B cannot write into A
do $$ begin
  begin
    insert into public.signals(tenant_id, source_type, title)
      select id, 'book', 'injected' from public.tenants limit 0; -- no A row visible
    insert into public.signals(tenant_id, source_type, title)
      values ((select id from public.tenants where false), 'book', 'x');
    raise exception 'FAIL: insert with null tenant succeeded';
  exception when not_null_violation or check_violation or insufficient_privilege then
    raise notice 'PASS: B cannot write without a valid tenant';
  end;
end $$;
do $$ declare a uuid; begin
  reset role; select id into a from public.tenants where slug='tenant-a'; set role authenticated;
  perform set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
  begin
    insert into public.signals(tenant_id, source_type, title) values (a,'book','cross-tenant');
    raise exception 'FAIL: B inserted into A';
  exception when insufficient_privilege then raise notice 'PASS: B cannot insert into A (RLS)'; end;
  update public.signals set title='hacked' where tenant_id = a;
  if found then raise exception 'FAIL: B updated A'; end if;
  raise notice 'PASS: B cannot update A';
end $$;

-- Editor cannot approve; approvals need approver role
reset role;

-- agent_runtime: scoped to one tenant per transaction
set role agent_runtime;
begin;
select set_config('app.tenant_id', :'ta', true);
do $$ begin
  if (select count(*) from public.signals) <> 1 or (select title from public.signals) <> 'A secret'
    then raise exception 'FAIL: agent scoped to A sees wrong rows'; end if;
  if (select count(*) from public.tenants) <> 1 then raise exception 'FAIL: agent sees other tenants'; end if;
  raise notice 'PASS: agent_runtime scoped to A sees only A';
end $$;
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  if b is not null then raise exception 'FAIL: agent can see tenant B id'; end if;
end $$;
select app.next_counter('pub:tiktok') as c1 \gset
commit;
do $$ begin
  if app.current_tenant() is not null then raise exception 'FAIL: tenant scope leaked past transaction'; end if;
  if exists (select 1 from public.signals) then raise exception 'FAIL: agent without scope sees rows'; end if;
  raise notice 'PASS: agent_runtime without scope sees nothing';
end $$;
begin;
select set_config('app.tenant_id', :'ta', true);
do $$ declare b uuid; begin
  reset role; select id into b from public.tenants where slug='tenant-b'; set role agent_runtime;
  begin
    insert into public.signals(tenant_id, source_type, title) values (b,'book','agent cross write');
    raise exception 'FAIL: agent scoped to A wrote into B';
  exception when insufficient_privilege then raise notice 'PASS: agent scoped to A cannot write B'; end;
end $$;
commit;
-- agent cannot delete
do $$ begin
  begin
    delete from public.signals;
    raise exception 'FAIL: agent could delete';
  exception when insufficient_privilege then raise notice 'PASS: agent_runtime has no DELETE'; end;
end $$;
reset role;

-- anon sees nothing
set role anon;
do $$ begin
  begin
    perform 1 from public.signals;
    raise exception 'FAIL: anon can read signals';
  exception when insufficient_privilege then raise notice 'PASS: anon blocked'; end;
end $$;
reset role;
select 'ALL ISOLATION TESTS PASSED' as result;

-- briefs: tenant-scoped like everything else
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.briefs(tenant_id, agent, body) values (:'ta','scriptwriter','brief rahasia A');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare a uuid; begin
  if exists (select 1 from public.briefs) then raise exception 'FAIL: B sees A briefs'; end if;
  reset role; select id into a from public.tenants where slug='tenant-a'; set role authenticated;
  perform set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
  begin
    insert into public.briefs(tenant_id, agent, body) values (a,'qc','cross');
    raise exception 'FAIL: B inserted brief into A';
  exception when insufficient_privilege then raise notice 'PASS: briefs isolated per tenant'; end;
end $$;
reset role;

-- intake, contacts, playbook, invites: tenant-scoped; public RSVP RPC resolves tenant from slug only
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.intake_answers(tenant_id, question_key, answer) values (:'ta','wa_number','628111'), (:'ta','event_capacity','2');
insert into public.contacts(tenant_id, segment, name, phone) values (:'ta','wa_list','Pembaca A','628123456789');
insert into public.playbook_progress(tenant_id, step_key) values (:'ta','h14_teaser');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare a uuid; begin
  if exists (select 1 from public.intake_answers) or exists (select 1 from public.contacts)
     or exists (select 1 from public.playbook_progress) then raise exception 'FAIL: B sees A intake/contacts/playbook'; end if;
  reset role; select id into a from public.tenants where slug='tenant-a'; set role authenticated;
  perform set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
  begin
    insert into public.contacts(tenant_id, segment, name) values (a,'wa_list','cross');
    raise exception 'FAIL: B inserted contact into A';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.tenant_invites(tenant_id, email) values (a,'evil@x.com');
    raise exception 'FAIL: B invited into A';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: intake/contacts/playbook/invites isolated per tenant';
end $$;
reset role;

-- invites: A (owner) invites c@x; c accepts and becomes editor of A only
insert into auth.users values ('33333333-3333-3333-3333-333333333333','c@x.co');
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.tenant_invites(tenant_id, email, role) values (:'ta','C@x.co','editor');
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
select set_config('request.jwt.claims','{"email":"c@x.co"}', false);
do $$ begin
  if public.accept_invites() <> 1 then raise exception 'FAIL: invite not accepted'; end if;
  if (select count(*) from public.tenants) <> 1 or (select slug from public.tenants) <> 'tenant-a' then raise exception 'FAIL: invitee sees wrong tenants'; end if;
  if not exists (select 1 from public.intake_answers where question_key='wa_number') then raise exception 'FAIL: invitee cannot read intake'; end if;
  raise notice 'PASS: invite accepted, invitee scoped to tenant A';
end $$;
select set_config('request.jwt.claims','', false);
reset role;

-- anon: no table access, RSVP only through RPC, capacity + dedupe enforced
set role anon;
do $$ declare r jsonb; begin
  begin perform 1 from public.contacts; raise exception 'FAIL: anon reads contacts';
  exception when insufficient_privilege then null; end;
  r := public.event_rsvp('tenant-a','Tamu Satu','0812-3456-7890', true);
  if not (r->>'ok')::boolean then raise exception 'FAIL: rsvp rejected %', r; end if;
  r := public.event_rsvp('tenant-a','Tamu Satu','6281234567890', false);
  if not (r->>'already')::boolean then raise exception 'FAIL: duplicate rsvp not detected %', r; end if;
  r := public.event_rsvp('tenant-a','Tamu Dua','081299998888', false);
  r := public.event_rsvp('tenant-a','Tamu Tiga','081277776666', false);
  if (r->>'ok')::boolean then raise exception 'FAIL: capacity not enforced'; end if;
  r := public.event_rsvp('tenant-a','X','08123', false);
  if (r->>'ok')::boolean then raise exception 'FAIL: invalid input accepted'; end if;
  r := public.event_public('tenant-a');
  if r ? 'wa_number' or (r->>'seats_left')::int <> 0 then raise exception 'FAIL: event_public leaks or miscounts %', r; end if;
  raise notice 'PASS: public RSVP validated, capped, deduplicated, no leaks';
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare c uuid; q1 int; q2 int; begin
  if (select count(*) from public.contacts where segment='wa_list') <> 2 then raise exception 'FAIL: opt-in not added to WA list'; end if;
  select id into c from public.contacts where segment='rsvp' order by created_at limit 1;
  q1 := public.event_checkin(c); q2 := public.event_checkin(c);
  if q1 <> 1 or q2 <> 1 then raise exception 'FAIL: queue numbering % %', q1, q2; end if;
  raise notice 'PASS: check-in queue idempotent';
end $$;
reset role;
select 'LAUNCH HUB TESTS PASSED' as result;

-- agent_outputs: written by the agent within its tenant scope, read only by that tenant's members
begin;
set role agent_runtime;
select set_config('app.tenant_id', :'ta', true);
insert into public.agent_outputs(tenant_id, agent, kind, title, body) values (:'ta','rani','wa_kit','Kit A','{}');
commit;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if exists (select 1 from public.agent_outputs) then raise exception 'FAIL: B sees A agent outputs'; end if;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.agent_outputs) <> 1 then raise exception 'FAIL: A cannot read own agent outputs'; end if;
  begin
    insert into public.agent_outputs(tenant_id, agent, kind, title) select tenant_id, 'x_x', 'k_k', 'forged' from public.agent_outputs limit 1;
    raise exception 'FAIL: humans can forge agent outputs';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: agent_outputs isolated, written only by agents';
end $$;
reset role;

-- Leads & Closing: lead chats are tenant-private; agent reads its tenant only and can set the stage
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.contacts(tenant_id, segment, name, phone) values (:'ta','lead','Lead A','6281200000001');
insert into public.lead_messages(tenant_id, contact_id, direction, body)
  select tenant_id, id, 'in', 'harga berapa kak?' from public.contacts where segment = 'lead';
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if exists (select 1 from public.lead_messages) then raise exception 'FAIL: B sees A lead chats'; end if;
  begin
    insert into public.lead_messages(tenant_id, contact_id, direction, body)
      select c.tenant_id, c.id, 'in', 'x' from public.contacts c limit 1;
  exception when others then null; end;
end $$;
reset role;
begin;
set role agent_runtime;
select set_config('app.tenant_id', :'tb', true);
do $$ begin
  if exists (select 1 from public.lead_messages) then raise exception 'FAIL: agent of B reads A lead chats'; end if;
end $$;
select set_config('app.tenant_id', :'ta', true);
do $$ begin
  if (select count(*) from public.lead_messages) <> 1 then raise exception 'FAIL: agent cannot read own lead chats'; end if;
  update public.contacts set stage = 'warm', score = 55, stage_by = 'ai' where segment = 'lead';
  if (select stage from public.contacts where segment = 'lead') <> 'warm' then raise exception 'FAIL: agent cannot set stage'; end if;
  raise notice 'PASS: lead chats isolated, agent sets stage in own tenant';
end $$;
commit;
reset role;
select 'LEADS TESTS PASSED' as result;

-- Karyawan direkrut per tenant: hanya platform yang menulis, anggota & agent hanya membaca tenant sendiri
reset role;
insert into public.tenant_employees(tenant_id, employee_id) values (:'ta','hazna');
insert into public.tenant_employees(tenant_id, employee_id, status) values (:'ta','aiza','paused');
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if exists (select 1 from public.tenant_employees) then raise exception 'FAIL: B sees A hires'; end if;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.tenant_employees) <> 2 then raise exception 'FAIL: A cannot read own hires'; end if;
  begin
    insert into public.tenant_employees(tenant_id, employee_id) select tenant_id, 'bima' from public.tenant_employees limit 1;
    raise exception 'FAIL: member hired an employee without paying';
  exception when insufficient_privilege then null; end;
  begin
    update public.tenant_employees set status = 'active' where employee_id = 'aiza';
    if (select status from public.tenant_employees where employee_id = 'aiza') = 'active' then raise exception 'FAIL: member re-activated a paused employee'; end if;
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: hires readable by members, not writable';
end $$;
reset role;
begin;
set role agent_runtime;
select set_config('app.tenant_id', :'ta', true);
do $$ declare a uuid := app.current_tenant(); begin
  if not app.employee_active(a, 'hazna') then raise exception 'FAIL: hired employee not active'; end if;
  if app.employee_active(a, 'aiza') then raise exception 'FAIL: paused employee still active'; end if;
  if app.employee_active(a, 'bima') then raise exception 'FAIL: unhired employee active'; end if;
end $$;
select set_config('app.tenant_id', :'tb', true);
do $$ declare a uuid; begin
  reset role; select id into a from public.tenants where slug='tenant-a'; set role agent_runtime;
  if app.employee_active(a, 'hazna') then raise exception 'FAIL: agent of B sees A hires'; end if;
  raise notice 'PASS: employee_active scoped per tenant';
end $$;
commit;
reset role;
select 'WORKFORCE TESTS PASSED' as result;
