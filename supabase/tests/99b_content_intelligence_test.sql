-- Content Intelligence: master data dan paket konten terisolasi per tenant; job hanya lewat RPC;
-- klien tidak bisa mengubah isi hasil AI; gerbang fitur ide_konten dihormati.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
update public.kb_documents set status = 'ready' where tenant_id = :'ta';
insert into public.content_masters (tenant_id, kind, key, label, source) values
  (:'ta', 'angle', 'rahasia-a', 'Angle rahasia A', 'custom'),
  (:'tb', 'angle', 'rahasia-b', 'Angle rahasia B', 'custom');

-- 1) Templat platform terbaca semua; master tenant lain tidak.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  if exists (select 1 from public.content_masters where key = 'rahasia-a') then raise exception 'FAIL: B melihat master A'; end if;
  if not exists (select 1 from public.content_masters where tenant_id is null and kind = 'hook_type') then raise exception 'FAIL: templat platform tidak terbaca'; end if;
  begin insert into public.content_masters (tenant_id, kind, key, label) values (null, 'angle', 'palsu', 'Templat palsu');
    raise exception 'FAIL: tenant menulis templat platform';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: master terisolasi, templat hanya lewat migrasi';
end $$;

-- 2) Editor tidak bisa mengubah master; pemilik bisa.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  begin insert into public.content_masters (tenant_id, kind, key, label) values (t, 'persona', 'editor', 'Persona editor');
    raise exception 'FAIL: editor menambah master';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa menambah master';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.content_masters (tenant_id, kind, key, label) values (:'ta', 'persona', 'pemilik', 'Persona pemilik');

-- 3) Job paket tidak bisa dibuat langsung; RPC menolak bila fitur belum dinyalakan.
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  begin insert into public.jobs (tenant_id, kind, payload) values (t, 'content_package', '{}');
    raise exception 'FAIL: klien membuat job content_package langsung';
  exception when insufficient_privilege then null; end;
  begin perform public.content_package_request(t, '{"duration":30}'::jsonb);
    raise exception 'FAIL: RPC jalan tanpa fitur ide_konten';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: job hanya lewat RPC, gerbang fitur dihormati';
end $$;

-- 4) Fitur dinyalakan: RPC membuat paket + job; tenant lain tidak bisa memakai RPC untuk A.
reset role;
insert into public.tenant_features (tenant_id, key, enabled) values (:'ta', 'ide_konten', true);
set role authenticated;
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); p uuid; begin
  begin perform public.content_package_request(t, '{"duration":20}'::jsonb);
    raise exception 'FAIL: durasi 20 diterima';
  exception when invalid_parameter_value then null; end;
  p := public.content_package_request(t, '{"duration":30,"funnel":"tofu","angle":"rahasia-a"}'::jsonb);
  if (select status from public.content_packages where id = p) <> 'antri' then raise exception 'FAIL: paket tidak antri'; end if;
  raise notice 'PASS: pemilik membuat paket lewat RPC';
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  begin perform public.content_package_request((select id from public.tenants where slug = 'tenant-a'), '{"duration":30}'::jsonb);
    raise exception 'FAIL: B membuat paket di A';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.content_packages) then raise exception 'FAIL: B melihat paket A'; end if;
  raise notice 'PASS: paket terisolasi per tenant';
end $$;

-- 5) Worker mengisi hasil; klien hanya mengubah status, favorit, performa.
reset role;
select set_config('app.tenant_id', :'ta', false);
set role agent_runtime;
update public.content_packages set status = 'draf', output = '{"title":"Hasil"}' where tenant_id = :'ta';
reset role;
select set_config('app.tenant_id', '', false);
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare p uuid := (select id from public.content_packages limit 1); begin
  begin update public.content_packages set output = '{"title":"Palsu"}' where id = p;
    raise exception 'FAIL: klien mengubah hasil AI';
  exception when insufficient_privilege then null; end;
  begin update public.content_packages set status = 'disetujui' where id = p;
    raise exception 'FAIL: editor menyetujui paket';
  exception when insufficient_privilege then null; end;
  update public.content_packages set favorite = true, performance = '{"views":120}' where id = p;
  update public.content_packages set status = 'arsip' where id = p;
  raise notice 'PASS: klien hanya mengubah status, favorit, performa';
end $$;
reset role;
