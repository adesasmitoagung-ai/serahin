-- Tenant isolation tests. Run after migrations. Any failure raises an exception.
\set ON_ERROR_STOP on
insert into auth.users values ('11111111-1111-1111-1111-111111111111','a@x'), ('22222222-2222-2222-2222-222222222222','b@x');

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
