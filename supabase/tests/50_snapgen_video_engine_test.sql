-- SnapGen key slot and super-admin-only video engine per tenant.
\set ON_ERROR_STOP on
select id as ta from public.tenants where slug = 'tenant-a' \gset
select set_config('test.ta', :'ta', false);
insert into app.platform_admins(user_id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;

do $$ begin
  if not exists (select 1 from app.provider_keys where name = 'SNAPGEN_API_KEY' and label = 'SnapGen') then
    raise exception 'FAIL: SNAPGEN_API_KEY slot missing';
  end if;
  raise notice 'PASS: SnapGen key slot listed';
end $$;

set role authenticated;
-- Non-admin (C, created in 20_platform_admin_test) cannot read or set the engine.
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
do $$ begin
  begin perform public.admin_set_tenant_video(current_setting('test.ta')::uuid, 'snapgen', null, '720p');
    raise exception 'FAIL: non-admin set video engine';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_tenant_video(current_setting('test.ta')::uuid); raise exception 'FAIL: non-admin read video engine';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: non-admin blocked from video engine';
end $$;

-- Admin A: set SnapGen, read it back, reject bad input, then back to APIMart.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare v jsonb; t uuid := current_setting('test.ta')::uuid; begin
  perform public.admin_set_provider_key('SNAPGEN_API_KEY', 'sk-snapgen-test-1234');
  perform public.admin_set_tenant_video(t, 'snapgen', 'seedance-2.0-t2v', '480p');
  v := public.admin_tenant_video(t);
  if v->>'provider' <> 'snapgen' or v->>'model' <> 'seedance-2.0-t2v' or v->>'resolution' <> '480p' then raise exception 'FAIL: video %', v; end if;
  begin perform public.admin_set_tenant_video(t, 'heygen', null, '720p'); raise exception 'FAIL: unknown engine accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.admin_set_tenant_video(t, 'apimart', null, '480p'); raise exception 'FAIL: apimart 480p accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin perform public.admin_set_tenant_video(t, 'snapgen', 'bad model; drop', '720p'); raise exception 'FAIL: bad model accepted';
  exception when raise_exception then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.admin_set_tenant_video(t, 'apimart', null, '720p');
  v := public.admin_tenant_video(t);
  if v ? 'model' or v->>'provider' <> 'apimart' then raise exception 'FAIL: reset %', v; end if;
  raise notice 'PASS: admin sets video engine';
end $$;

-- A tenant owner who is not a platform admin cannot switch their own engine by a direct update.
reset role;
delete from app.platform_admins where user_id = '11111111-1111-1111-1111-111111111111';
set role authenticated;
do $$ begin
  begin
    update public.tenant_config set video = '{"provider":"snapgen","resolution":"1080p"}' where true;
    raise exception 'FAIL: owner changed video engine';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant owners cannot change video engine';
end $$;
reset role;
insert into app.platform_admins(user_id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;
select 'SNAPGEN VIDEO ENGINE TESTS PASSED' as result;
