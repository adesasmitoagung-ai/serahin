-- Perpustakaan aset (media_library) + Studio "Dari foto": terisolasi per tenant, foto asing ditolak,
-- dan mode foto ikut gerbang katalog fitur studio.foto.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
-- A = 1111 owner + 7777 editor, B = 2222 owner, 5555 bukan siapa-siapa.
delete from public.content_items where tenant_id = :'ta' and format = 'video_scenes' and status in ('idea','scripting','qc');

-- 1) Editor A mengunggah foto ke folder A; jalur ke folder B ditolak; source 'ai' tidak boleh dari klien.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
insert into public.media_library(tenant_id, kind, title, storage_path, mime, bytes, created_by)
  values (:'ta', 'foto', 'CANARY-A-foto-1', :'ta' || '/library/a1.jpg', 'image/jpeg', 1000, auth.uid()) returning id as fa1 \gset
insert into public.media_library(tenant_id, kind, title, storage_path, mime, bytes, created_by)
  values (:'ta', 'sampul', 'CANARY-A-foto-2', :'ta' || '/library/a2.png', 'image/png', 2000, auth.uid()) returning id as fa2 \gset
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); b uuid; begin
  reset role; select id into b from public.tenants where slug='tenant-b'; set role authenticated;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
    values (a, 'x', b::text || '/library/curi.jpg', 'image/jpeg', 10, auth.uid());
    raise exception 'FAIL: jalur ke folder tenant lain diterima';
  exception when check_violation then null; end;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
    values (a, 'x', a::text || '/library/../x.jpg', 'image/jpeg', 10, auth.uid());
    raise exception 'FAIL: jalur .. diterima';
  exception when check_violation then null; end;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by, source)
    values (a, 'x', a::text || '/library/ai.jpg', 'image/jpeg', 10, auth.uid(), 'ai');
    raise exception 'FAIL: klien menulis aset AI';
  exception when insufficient_privilege then null; end;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
    values (b, 'x', b::text || '/library/x.jpg', 'image/jpeg', 10, auth.uid());
    raise exception 'FAIL: editor A menulis ke perpustakaan B';
  exception when insufficient_privilege then null; end;
  begin insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
    values (a, 'x', a::text || '/library/x.gif', 'image/gif', 10, auth.uid());
    raise exception 'FAIL: format gif diterima';
  exception when check_violation then null; end;
  -- Editor bukan admin tidak bisa menghapus (baris tetap ada).
  delete from public.media_library where title = 'CANARY-A-foto-2';
  if not exists (select 1 from public.media_library where title = 'CANARY-A-foto-2') then raise exception 'FAIL: editor menghapus aset'; end if;
  raise notice 'PASS: unggah aset hanya ke folder tenant sendiri';
end $$;
reset role;

-- 2) B punya foto sendiri; A dan orang luar tidak melihatnya.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
insert into public.media_library(tenant_id, title, storage_path, mime, bytes, created_by)
  values (:'tb', 'CANARY-B-foto', :'tb' || '/library/b1.jpg', 'image/jpeg', 1000, auth.uid()) returning id as fb1 \gset
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ begin
  if exists (select 1 from public.media_library where title like 'CANARY-B%') then raise exception 'FAIL: A melihat aset B'; end if;
  if (select count(*) from public.media_library where title like 'CANARY-A%') <> 2 then raise exception 'FAIL: A tidak melihat asetnya'; end if;
  raise notice 'PASS: perpustakaan aset terisolasi per tenant';
end $$;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
do $$ begin
  if exists (select 1 from public.media_library) then raise exception 'FAIL: orang luar melihat aset'; end if;
  raise notice 'PASS: orang luar tidak melihat aset';
end $$;
reset role;

-- 3) Worker hanya melihat aset tenant yang di-scope, dan tidak bisa menulis.
set role agent_runtime;
select set_config('app.tenant_id', :'ta', false);
do $$ begin
  if exists (select 1 from public.media_library where title like 'CANARY-B%') then raise exception 'FAIL: worker A melihat aset B'; end if;
  if not exists (select 1 from public.media_library where title like 'CANARY-A%') then raise exception 'FAIL: worker A tidak melihat aset A'; end if;
  raise notice 'PASS: worker hanya membaca aset tenant sendiri';
end $$;
reset role;
do $$ begin
  -- Insert worker dibuka 000031 khusus hasil AI (diuji di 96); hapus/ubah tetap tidak.
  if has_table_privilege('agent_runtime', 'public.media_library', 'update')
     or has_table_privilege('agent_runtime', 'public.media_library', 'delete')
     or has_table_privilege('anon', 'public.media_library', 'select')
    then raise exception 'FAIL: hak tabel media_library terlalu lebar'; end if;
  raise notice 'PASS: hak tabel media_library sempit';
end $$;

-- 4) studio_submit_foto: mode foto bawaan "segera" = ditolak sampai dinyalakan untuk tenant.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a');
  f uuid := (select id from public.media_library where title = 'CANARY-A-foto-1'); begin
  begin perform public.studio_submit_foto(a, 'jualan', array[f], '{}', 30, '{tiktok}');
    raise exception 'FAIL: mode foto jalan tanpa dinyalakan';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: mode foto ikut gerbang katalog fitur';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_tenant_feature(:'ta', 'studio.foto', true);

-- 5) Foto B diselipkan ditolak; foto A diterima dengan urutan terjaga.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a');
  f1 uuid := (select id from public.media_library where title = 'CANARY-A-foto-1');
  f2 uuid := (select id from public.media_library where title = 'CANARY-A-foto-2');
  fb uuid; v uuid; r record; begin
  reset role; select id into fb from public.media_library where title = 'CANARY-B-foto'; set role authenticated;
  begin perform public.studio_submit_foto(a, 'jualan', array[f1, fb], '{}', 30, '{tiktok}');
    raise exception 'FAIL: foto tenant lain diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.studio_submit_foto(a, 'jualan', '{}'::uuid[], '{}', 30, '{tiktok}');
    raise exception 'FAIL: tanpa foto diterima';
  exception when invalid_parameter_value then null; end;
  v := public.studio_submit_foto(a, 'edukasi', array[f2, f1], '{}', 15, '{tiktok,bogus}', null, 'CANARY-A-foto-brief');
  select * into r from public.content_items where id = v;
  if r.source_mode <> 'foto' or r.status <> 'idea' or r.platforms <> array['tiktok'] then raise exception 'FAIL: item foto salah'; end if;
  if r.studio->'photos'->0->>'title' <> 'CANARY-A-foto-2' or jsonb_array_length(r.studio->'photos') <> 2 then
    raise exception 'FAIL: urutan foto tidak terjaga'; end if;
  if not exists (select 1 from public.jobs j where j.kind = 'studio_angles' and j.payload->>'item_id' = v::text) then
    raise exception 'FAIL: job studio_angles tidak dibuat'; end if;
  raise notice 'PASS: video dari foto hanya memakai foto tenant sendiri';
end $$;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
do $$ declare a uuid; f uuid; begin
  reset role; select id into a from public.tenants where slug='tenant-a';
  select id into f from public.media_library where title = 'CANARY-A-foto-1'; set role authenticated;
  begin perform public.studio_submit_foto(a, 'jualan', array[f], '{}', 30, '{tiktok}');
    raise exception 'FAIL: orang luar membuat video';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: orang luar tidak bisa membuat video dari foto';
end $$;
reset role;

-- Bersihkan.
delete from public.content_items where tenant_id = :'ta' and source_mode = 'foto';
delete from public.tenant_features where key = 'studio.foto';
delete from public.media_library where title like 'CANARY-%';
