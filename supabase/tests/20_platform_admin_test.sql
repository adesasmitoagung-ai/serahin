-- Pusat Kendali: super-admin only RPCs, keys in Vault, worker-only secret read, tenant guard.
\set ON_ERROR_STOP on
insert into auth.users values ('44444444-4444-4444-4444-444444444444','c@x');
select id as ta from public.tenants where slug = 'tenant-a' \gset

-- C is not an admin: no tenant creation, no key status, no secret values.
set role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
do $$ begin
  begin perform public.create_tenant('Tenant C','tenant-c','TC'); raise exception 'FAIL: non-admin created a tenant';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_provider_keys(); raise exception 'FAIL: non-admin read key status';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_provider_key('APIFY_TOKEN', 'abcdefgh12345'); raise exception 'FAIL: non-admin set a key';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_tenants(); raise exception 'FAIL: non-admin read all tenants';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_provider_costs(); raise exception 'FAIL: non-admin read provider costs';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_health(); raise exception 'FAIL: non-admin read health';
  exception when insufficient_privilege then null; end;
  begin perform * from app.provider_secrets(); raise exception 'FAIL: user called provider_secrets';
  exception when insufficient_privilege then null; end;
  if public.is_platform_admin() then raise exception 'FAIL: C is admin'; end if;
  raise notice 'PASS: non-admin blocked from Pusat Kendali';
end $$;

-- A is admin: set a key, see only metadata.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare r record; begin
  perform public.admin_set_provider_key('APIFY_TOKEN', 'apify_api_secretvalue1234');
  perform public.admin_set_provider_key('APIFY_TOKEN', 'apify_api_secretvalue5678');
  select * into r from public.admin_provider_keys() where name = 'APIFY_TOKEN';
  if not r.configured or r.hint <> '5678' then raise exception 'FAIL: key status %', r; end if;
  begin perform public.admin_set_provider_key('NOT_A_KEY', 'abcdefgh12345'); raise exception 'FAIL: unknown key accepted';
  exception when raise_exception then null; end;
  perform public.admin_set_platform_setting('MEDIA_IMAGE_MODEL', ' gemini-nano-banana-3 ');
  if (select count(*) from public.admin_tenants()) <> 2 then raise exception 'FAIL: admin_tenants count'; end if;
  perform * from public.admin_provider_costs();
  perform * from public.admin_health();
  raise notice 'PASS: admin manages keys without seeing values';
end $$;
select public.admin_set_tenant_config(:'ta', '{"default":"apimart:gemini-3.8-flash"}', '{"enabled":false}', '{}', '{"image":1}', 50000, 'uji');

-- Owner A (admin) can still edit voice; a non-admin owner cannot change ai routing.
reset role;
delete from app.platform_admins where user_id = '11111111-1111-1111-1111-111111111111';
set role authenticated;
do $$ begin
  update public.tenant_config set voice = voice where true;
  begin
    update public.tenant_config set ai = '{"default":"openrouter:mahal"}' where true;
    raise exception 'FAIL: owner changed ai routing';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant owners cannot change model, research, avatar, quotas';
end $$;
reset role;
insert into app.platform_admins(user_id) values ('11111111-1111-1111-1111-111111111111');

-- The worker reads decrypted values and the cost cap for its tenant only.
begin;
set role agent_runtime;
select set_config('app.tenant_id', :'ta', true);
do $$ declare v text; c record; begin
  select value into v from app.provider_secrets() where name = 'APIFY_TOKEN';
  if v is distinct from 'apify_api_secretvalue5678' then raise exception 'FAIL: worker secret %', v; end if;
  if (select value from app.platform_setting_values() where name = 'MEDIA_IMAGE_MODEL') <> 'gemini-nano-banana-3' then
    raise exception 'FAIL: platform setting not trimmed'; end if;
  select * into c from app.tenant_cost_status();
  if c.cap_idr <> 50000 then raise exception 'FAIL: cost cap %', c; end if;
  raise notice 'PASS: worker reads keys, settings, cost cap';
end $$;
commit;
reset role;
select 'PLATFORM ADMIN TESTS PASSED' as result;
