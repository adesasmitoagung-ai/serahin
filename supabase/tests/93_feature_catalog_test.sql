-- Katalog fitur: tahap global hanya diubah super-admin, pengecualian per tenant terisolasi,
-- dan cara produksi Studio yang dimatikan ditolak database.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
-- Dari tes sebelumnya: A = 1111 owner (super-admin) + 7777 editor, B = 2222 owner (super-admin), 5555 bukan siapa-siapa.
-- Bersihkan video A yang masih disiapkan dari tes sebelumnya supaya batas 5 video tidak ikut terpicu.
delete from public.content_items where tenant_id = :'ta' and format = 'video_scenes' and status in ('idea','scripting','qc');

-- 1) Bukan super-admin tidak bisa mengubah atau membaca pengaturan fitur Pusat Kendali.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.admin_set_feature_stage('studio.naskah', 'mati'); raise exception 'FAIL: editor mengubah tahap fitur';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_tenant_feature(a, 'studio.naskah', true); raise exception 'FAIL: editor menyalakan fitur sendiri';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_feature_stages(); raise exception 'FAIL: editor membaca tahap fitur admin';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_tenant_menu_inputs(a); raise exception 'FAIL: editor membaca bahan pratinjau admin';
  exception when insufficient_privilege then null; end;
  begin insert into public.tenant_features(tenant_id, key, enabled) values (a, 'studio.remake', true);
    raise exception 'FAIL: editor menulis tenant_features langsung';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: hanya super-admin yang mengatur fitur';
end $$;
reset role;

-- 2) Super-admin mengatur: global + pengecualian B (penanda canary).
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_tenant_feature(:'tb', 'canary.b', true);
select public.admin_set_tenant_feature(:'ta', 'launch', false);
select public.admin_set_feature_stage('riset', 'beta');
do $$ begin
  if (select count(*) from public.admin_feature_stages() where key = 'riset' and stage = 'beta') <> 1 then raise exception 'FAIL: tahap global tidak tersimpan'; end if;
  begin perform public.admin_set_feature_stage('riset', 'rahasia'); raise exception 'FAIL: tahap asing diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_set_feature_stage('Bukan Kunci!', 'aktif'); raise exception 'FAIL: kunci asing diterima';
  exception when invalid_parameter_value then null; end;
  if (select cardinality(employees) from public.admin_tenant_menu_inputs((select id from public.tenants where slug='tenant-a'))) is null
    then raise exception 'FAIL: bahan pratinjau kosong'; end if;
  raise notice 'PASS: super-admin menyimpan tahap global dan pengecualian per tenant';
end $$;

-- 3) Editor A hanya melihat keadaan fitur tenant A; B tertutup.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); b uuid; begin
  if exists (select 1 from public.feature_states(a) where key = 'canary.b') then raise exception 'FAIL: pengecualian B bocor ke A'; end if;
  if not exists (select 1 from public.feature_states(a) where key = 'launch' and enabled = false) then raise exception 'FAIL: pengecualian A tidak terbaca'; end if;
  if not exists (select 1 from public.feature_states(a) where key = 'riset' and stage = 'beta') then raise exception 'FAIL: tahap global tidak terbaca'; end if;
  if exists (select 1 from public.tenant_features where key = 'canary.b') then raise exception 'FAIL: RLS tenant_features bocor'; end if;
  reset role; select id into b from public.tenants where slug='tenant-b'; set role authenticated;
  begin perform * from public.feature_states(b); raise exception 'FAIL: editor A membaca fitur B';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: keadaan fitur terisolasi per tenant';
end $$;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
do $$ begin
  begin perform * from public.feature_states((select id from public.tenants limit 1)); raise exception 'FAIL: orang luar membaca fitur';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: orang luar tidak bisa membaca keadaan fitur';
end $$;
reset role;

-- 4) Worker hanya melihat pengecualian tenant yang di-scope.
set role agent_runtime;
select set_config('app.tenant_id', :'ta', false);
do $$ begin
  if exists (select 1 from public.tenant_features where key = 'canary.b') then raise exception 'FAIL: worker A melihat fitur B'; end if;
  if not exists (select 1 from public.tenant_features where key = 'launch') then raise exception 'FAIL: worker A tidak melihat fitur A'; end if;
  raise notice 'PASS: worker hanya melihat fitur tenant sendiri';
end $$;
reset role;

-- 5) Gerbang Studio di database.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_feature_stage('studio.naskah', 'mati');
select public.admin_set_tenant_feature(:'ta', 'studio.naskah', true);
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.studio_submit(a, 'jualan', 'naskah', '{}', 30, '{tiktok}'); raise exception 'FAIL: mode mati tetap diterima';
  exception when insufficient_privilege then
    if sqlerrm not like 'Cara produksi ini%' then raise; end if;
  end;
  raise notice 'PASS: fitur mati menolak produksi walau tenant dinyalakan';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_feature_stage('studio.naskah', 'bawaan');
select public.admin_set_tenant_feature(:'ta', 'studio.naskah', null);
select public.admin_set_tenant_feature(:'ta', 'studio.produk', false);
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.studio_submit(a, 'jualan', 'produk', '{}', 30, '{tiktok}'); raise exception 'FAIL: produk dimatikan untuk A tetap diterima';
  exception when insufficient_privilege then null; end;
  perform public.studio_submit(a, 'jualan', 'naskah', '{}', 30, '{tiktok}');
  raise notice 'PASS: pengecualian per tenant memblok satu cara produksi, cara lain tetap jalan';
end $$;
reset role;
-- Tenant B tidak terkena pengecualian A; "segera" bawaan menolak cara yang belum dibuka (cek trigger langsung).
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  insert into public.content_items(tenant_id, plan_date, format, platforms, status, source_mode)
    values (b, current_date, 'video_scenes', '{tiktok}', 'idea', 'produk');
  begin
    insert into public.content_items(tenant_id, plan_date, format, platforms, status, source_mode)
      values (b, current_date, 'video_scenes', '{tiktok}', 'idea', 'remake');
    raise exception 'FAIL: remake (segera) diterima tanpa dinyalakan';
  exception when insufficient_privilege then null; end;
  insert into public.tenant_features(tenant_id, key, enabled) values (b, 'studio.remake', true);
  insert into public.content_items(tenant_id, plan_date, format, platforms, status, source_mode)
    values (b, current_date, 'video_scenes', '{tiktok}', 'idea', 'remake');
  delete from public.content_items where tenant_id = b and format = 'video_scenes' and status = 'idea';
  delete from public.tenant_features where tenant_id = b and key = 'studio.remake';
  raise notice 'PASS: tahap segera mati kecuali dinyalakan untuk tenant itu';
end $$;
-- Bersihkan pengaturan supaya tes lain tidak terpengaruh.
delete from public.tenant_features;
delete from app.feature_stages;
delete from public.content_items where tenant_id = :'ta' and format = 'video_scenes' and status = 'idea';
-- 6) Hak tabel: hanya baca untuk klien dan worker (000028).
do $$ begin
  if has_table_privilege('authenticated', 'public.tenant_features', 'insert')
     or has_table_privilege('authenticated', 'public.tenant_features', 'update')
     or has_table_privilege('authenticated', 'public.tenant_features', 'delete')
     or has_table_privilege('agent_runtime', 'public.tenant_features', 'update')
    then raise exception 'FAIL: tenant_features masih bisa ditulis langsung'; end if;
  raise notice 'PASS: tenant_features hanya bisa dibaca klien dan worker';
end $$;
