-- Model AI: gerbang fitur, hanya pemilik/admin, acuan dan karakter wajib milik tenant sendiri,
-- dan wajah karakter tidak bisa memakai foto tenant lain.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
insert into public.media_library(tenant_id, kind, title, storage_path, mime, bytes, created_by)
  values (:'ta', 'model', 'MOD-A', :'ta' || '/library/mod-a.jpg', 'image/jpeg', 100, '11111111-1111-1111-1111-111111111111');
insert into public.media_library(tenant_id, kind, title, storage_path, mime, bytes, created_by)
  values (:'tb', 'model', 'MOD-B', :'tb' || '/library/mod-b.jpg', 'image/jpeg', 100, '22222222-2222-2222-2222-222222222222');
insert into public.studio_characters(tenant_id, name) values (:'ta', 'CHAR-A');
insert into public.studio_characters(tenant_id, name) values (:'tb', 'CHAR-B');

-- 1) Bawaan "segera": ditolak sampai dinyalakan.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.model_generate(a, 'wanita 30 tahun, berhijab, tersenyum');
    raise exception 'FAIL: model AI jalan tanpa dinyalakan';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: model AI ikut gerbang fitur';
end $$;
select public.admin_set_tenant_feature(:'ta', 'studio.model_ai', true);

-- 2) Editor tidak boleh; pemilik boleh tanpa acuan; acuan/karakter tenant lain ditolak.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.model_generate(a, 'wanita 30 tahun, berhijab, tersenyum');
    raise exception 'FAIL: editor membuat model AI';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: model AI hanya untuk pemilik atau admin';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a');
  ma uuid := (select id from public.media_library where title = 'MOD-A');
  ca uuid := (select id from public.studio_characters where name = 'CHAR-A');
  mb uuid; cb uuid; j uuid; begin
  reset role;
  select id into mb from public.media_library where title = 'MOD-B';
  select id into cb from public.studio_characters where name = 'CHAR-B';
  set role authenticated;
  begin perform public.model_generate(a, 'variasi samping', array[mb]);
    raise exception 'FAIL: acuan tenant lain diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.model_generate(a, 'wanita 30 tahun', '{}', 2, cb);
    raise exception 'FAIL: karakter tenant lain diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.model_generate(a, 'wanita', '{}', 5);
    raise exception 'FAIL: jumlah kandidat 5 diterima';
  exception when invalid_parameter_value then null; end;
  j := public.model_generate(a, 'wanita 30 tahun, berhijab, tersenyum', '{}', 4, ca);
  if not exists (select 1 from public.jobs where id = j and kind = 'library_image' and payload->>'kind' = 'model'
                 and (payload->>'count')::int = 4 and payload->>'character_id' = ca::text
                 and jsonb_array_length(payload->'refs') = 0) then
    raise exception 'FAIL: job model salah'; end if;
  j := public.model_generate(a, 'sudut samping, memegang produk', array[ma], 2, ca);
  if not exists (select 1 from public.jobs where id = j and payload->'refs'->>0 = ma::text) then
    raise exception 'FAIL: acuan variasi tidak tersimpan'; end if;
  raise notice 'PASS: model AI hanya memakai acuan dan karakter tenant sendiri';
end $$;

-- 3) Wajah karakter: foto tenant sendiri boleh, foto tenant lain ditolak.
do $$ declare ca uuid := (select id from public.studio_characters where name = 'CHAR-A');
  ma uuid := (select id from public.media_library where title = 'MOD-A'); mb uuid; begin
  reset role; select id into mb from public.media_library where title = 'MOD-B'; set role authenticated;
  update public.studio_characters set photo_id = ma where id = ca;
  if (select photo_id from public.studio_characters where id = ca) is distinct from ma then
    raise exception 'FAIL: wajah karakter tidak tersimpan'; end if;
  begin update public.studio_characters set photo_id = mb where id = ca;
    raise exception 'FAIL: wajah karakter memakai foto tenant lain';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS: wajah karakter hanya dari aset tenant sendiri';
end $$;

-- Tenant B tidak ikut menyala.
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  begin perform public.model_generate(b, 'pria 35 tahun');
    raise exception 'FAIL: nyala untuk A ikut menyalakan B';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: model AI per tenant tidak bocor';
end $$;
reset role;

delete from public.jobs where kind = 'library_image';
delete from public.tenant_features where key = 'studio.model_ai';
delete from public.studio_characters where name in ('CHAR-A','CHAR-B');
delete from public.media_library where title in ('MOD-A','MOD-B');
