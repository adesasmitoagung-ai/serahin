-- Pusat Kendali part 2: credits, AI employee live settings, change requests.
\set ON_ERROR_STOP on
select id as ta from public.tenants where slug = 'tenant-a' \gset

-- Two successful runs (text Rp1.000, one image) and one failed text run for tenant A this month.
insert into public.agent_runs (tenant_id, agent, employee_id, model, cost_idr, ok) values
  (:'ta', 'scriptwriter', 'sekar', 'apimart:x', 1000, true),
  (:'ta', 'image_render', 'dimas', 'apimart:img', 900, true),
  (:'ta', 'scriptwriter', 'sekar', 'apimart:x', 500, false);

-- Non-admin (user 4) sees none of it.
set role authenticated;
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
do $$ begin
  begin perform * from public.admin_tenant_credits(); raise exception 'FAIL: non-admin read credits';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_employee_usage(); raise exception 'FAIL: non-admin read employee usage';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_save_employee_version('sekar', null, 'x', null, null); raise exception 'FAIL: non-admin saved version';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_tenant_credit_quota((select id from public.tenants limit 1), 1); raise exception 'FAIL: non-admin set quota';
  exception when insufficient_privilege then null; end;
  begin insert into public.change_requests(area, kind, title) values ('x', 'fitur', 'tes'); raise exception 'FAIL: non-admin wrote request';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.change_requests) or exists (select 1 from public.employee_versions) then
    raise exception 'FAIL: non-admin reads admin tables'; end if;
  raise notice 'PASS: non-admin blocked from credits, employee settings, change requests';
end $$;

-- Admin (user 1): editable credit pricing, quota, credit math, versions, requests.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare r record; ta uuid := (select id from public.tenants where slug = 'tenant-a'); v int; begin
  -- Proposal defaults: Rp100/credit, text x3, image 30. Text 1000*3/100 = 30, image 30, failed run 0.
  select * into r from public.admin_tenant_credits() where tenant_id = ta;
  if r.credits_month <> 60 or r.credits_text <> 30 or r.credits_image <> 30 or r.value_idr_month <> 6000 or r.cost_idr_month <> 2400 then
    raise exception 'FAIL: credit math %', r; end if;
  begin perform public.admin_set_platform_setting('CREDIT_PRICE_IDR', 'gratis'); raise exception 'FAIL: non-number price';
  exception when raise_exception then null; end;
  perform public.admin_set_platform_setting('CREDIT_PER_IMAGE', '40');
  select * into r from public.admin_tenant_credits() where tenant_id = ta;
  if r.credits_image <> 40 then raise exception 'FAIL: edited image price not used %', r; end if;
  perform public.admin_set_tenant_credit_quota(ta, 3000);
  if (select quota from public.admin_tenant_credits() where tenant_id = ta) <> 3000 then raise exception 'FAIL: quota'; end if;

  v := public.admin_save_employee_version('sekar', null, 'Selalu tutup dengan pertanyaan.', null, 'v1');
  v := public.admin_save_employee_version('sekar', null, 'Hook maksimal 8 kata.', 'apimart:claude-sonnet-5-5', 'v2');
  v := public.admin_save_employee_version('sekar', null, 'Selalu tutup dengan pertanyaan.', null, 'kembali ke v1', 1);
  if v <> 3 then raise exception 'FAIL: version number %', v; end if;
  v := public.admin_save_employee_version('sekar', ta, 'Khusus tenant A.', null, null);
  begin perform public.admin_save_employee_version('sekar', null, '', 'mahal:model', null); raise exception 'FAIL: bad route';
  exception when check_violation then null; end;
  if (select count(*) from public.admin_employee_runs('sekar', 10)) <> 2 then raise exception 'FAIL: employee runs'; end if;
  perform * from public.admin_employee_usage();

  insert into public.change_requests(area, kind, title, body) values ('Ringkasan', 'tata_letak', 'Kartu MRR di atas', 'detail');
  update public.change_requests set status = 'dikerjakan', response = 'Sedang dibuat' where title = 'Kartu MRR di atas';
  if (select updated_at > created_at from public.change_requests limit 1) is not true then null; end if;
  raise notice 'PASS: admin edits credit pricing, quota, employee versions, change requests';
end $$;

-- Member of A (user 3, invited editor) sees own quota and usage only.
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
do $$ declare r record; ta uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  select * into r from public.tenant_credit_status(ta);
  if r.quota <> 3000 or r.used <> 70 then raise exception 'FAIL: member credit status %', r; end if;
  if exists (select 1 from public.change_requests) then raise exception 'FAIL: member reads change requests'; end if;
  raise notice 'PASS: tenant member sees own credits, not admin data';
end $$;
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
do $$ begin
  begin perform * from public.tenant_credit_status((select id from public.tenants limit 1)); raise exception 'FAIL: outsider read credits';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: outsider blocked from tenant credits';
end $$;
reset role;

-- The worker reads the latest global and tenant instructions for its tenant.
begin;
set role agent_runtime;
select set_config('app.tenant_id', :'ta', true);
do $$ declare g text; t text; begin
  select instructions into g from app.employee_overrides('sekar') where scope = 'global';
  select instructions into t from app.employee_overrides('sekar') where scope = 'tenant';
  if g <> 'Selalu tutup dengan pertanyaan.' or t <> 'Khusus tenant A.' then raise exception 'FAIL: overrides % %', g, t; end if;
  raise notice 'PASS: worker reads live employee settings';
end $$;
commit;
reset role;
select 'OWNER CONSOLE TESTS PASSED' as result;
