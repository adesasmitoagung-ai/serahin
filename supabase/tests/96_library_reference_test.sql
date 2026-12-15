-- Gambar dari referensi: gerbang fitur, foto referensi wajib milik tenant, job hanya lewat RPC,
-- dan worker hanya bisa menulis hasil AI ke tenant job-nya sendiri.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
  values (:'ta', 'REF-A', :'ta' || '/library/ref-a.jpg', 'image/jpeg', 100, '11111111-1111-1111-1111-111111111111') returning id as ra \gset
insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
  values (:'tb', 'REF-B', :'tb' || '/library/ref-b.jpg', 'image/jpeg', 100, '22222222-2222-2222-2222-222222222222') returning id as rb \gset

-- 1) Bawaan "segera": ditolak sampai dinyalakan; job langsung dari klien juga ditolak.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a');
  r uuid := (select id from public.media_library where title = 'REF-A'); begin
  begin perform public.library_generate(a, array[r], 'buku di meja kayu', '4:5');
    raise exception 'FAIL: gambar referensi jalan tanpa dinyalakan';
  exception when insufficient_privilege then null; end;
  begin insert into public.jobs(tenant_id, kind, payload) values (a, 'library_image', '{}');
    raise exception 'FAIL: klien membuat job library_image langsung';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: gambar referensi ikut gerbang fitur dan job hanya lewat RPC';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_tenant_feature(:'ta', 'studio.gambar_referensi', true);

-- 2) Referensi milik B ditolak; milik A diterima dan job dibuat.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a');
  r uuid := (select id from public.media_library where title = 'REF-A'); rb uuid; j uuid; begin
  reset role; select id into rb from public.media_library where title = 'REF-B'; set role authenticated;
  begin perform public.library_generate(a, array[r, rb], 'buku di meja kayu', '4:5');
    raise exception 'FAIL: referensi tenant lain diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.library_generate(a, array[r], 'x', '4:5');
    raise exception 'FAIL: arahan terlalu pendek diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.library_generate(a, array[r], 'buku di meja', '3:2');
    raise exception 'FAIL: rasio asing diterima';
  exception when invalid_parameter_value then null; end;
  j := public.library_generate(a, array[r], 'buku di meja kayu', '9:16', 'sampul', 2);
  if not exists (select 1 from public.jobs where id = j and kind = 'library_image' and payload->>'aspect' = '9:16'
                 and (payload->>'count')::int = 2 and payload->'refs'->>0 = r::text) then
    raise exception 'FAIL: job library_image salah'; end if;
  raise notice 'PASS: gambar referensi hanya memakai foto tenant sendiri';
end $$;
-- Tenant B tidak ikut menyala.
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b');
  r uuid := (select id from public.media_library where title = 'REF-B'); begin
  begin perform public.library_generate(b, array[r], 'buku di meja kayu', '4:5');
    raise exception 'FAIL: nyala untuk A ikut menyalakan B';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: nyala per tenant tidak bocor ke tenant lain';
end $$;
reset role;

-- 3) Worker A hanya bisa menambah hasil AI di tenant A.
set role agent_runtime;
select set_config('app.tenant_id', :'ta', false);
insert into public.media_library(tenant_id, title, storage_path, mime, bytes, source)
  values (:'ta', 'AI-A', :'ta' || '/library/ai-a.png', 'image/png', 100, 'ai');
do $$ declare b uuid; begin
  reset role; select id into b from public.tenants where slug='tenant-b'; set role agent_runtime;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, source)
    values (b, 'AI-B', b::text || '/library/ai-b.png', 'image/png', 100, 'ai');
    raise exception 'FAIL: worker A menulis ke tenant B';
  exception when insufficient_privilege then null; end;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, source)
    values (app.current_tenant(), 'UP', app.current_tenant()::text || '/library/up.png', 'image/png', 100, 'upload');
    raise exception 'FAIL: worker menulis aset upload';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: worker hanya menyimpan hasil AI ke tenant job';
end $$;
reset role;

delete from public.jobs where kind = 'library_image';
delete from public.tenant_features where key = 'studio.gambar_referensi';
delete from public.media_library where title in ('REF-A','REF-B','AI-A');
