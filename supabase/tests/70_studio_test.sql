-- Studio Video (PR 1): Claim Library, video referensi, karakter terisolasi per tenant;
-- job berbayar dan persetujuan konten hanya oleh peran yang berhak.
\set ON_ERROR_STOP on
reset role;
insert into auth.users values ('77777777-7777-7777-7777-777777777777','editor-a@x') on conflict do nothing;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
-- A: 1111 owner, 7777 editor. B: 2222 owner.
insert into public.memberships(tenant_id, user_id, role) values
  (:'ta','11111111-1111-1111-1111-111111111111','owner'),
  (:'ta','77777777-7777-7777-7777-777777777777','editor'),
  (:'tb','22222222-2222-2222-2222-222222222222','owner')
on conflict (tenant_id, user_id) do update set role = excluded.role;

-- Owner A mengisi Claim Library, karakter, referensi, dan satu konten.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.claim_rules(tenant_id, rule_type, value) values (:'ta','blocked','CANARY-A-sembuh-total');
insert into public.studio_characters(tenant_id, name, description) values (:'ta','Karakter A','CANARY-A-karakter');
insert into public.reference_videos(tenant_id, url, note) values (:'ta','https://example.com/v/a','CANARY-A-referensi');
insert into public.content_items(tenant_id, plan_date, format, status, hook)
  values (:'ta', current_date, 'video_scenes', 'pending_approval', 'CANARY-A-konten') returning id as item_a \gset

do $$ begin
  begin
    insert into public.claim_rules(tenant_id, rule_type, value)
      values ((select id from public.tenants where slug='tenant-a'),'blocked','CANARY-A-sembuh-total');
    raise exception 'FAIL: aturan ganda tersimpan';
  exception when unique_violation then raise notice 'PASS: aturan klaim tidak bisa ganda'; end;
  begin
    insert into public.claim_rules(tenant_id, rule_type, value)
      values ((select id from public.tenants where slug='tenant-a'),'bukan_tipe','x');
    raise exception 'FAIL: tipe aturan tidak dikenal tersimpan';
  exception when check_violation then raise notice 'PASS: tipe aturan dibatasi'; end;
end $$;

-- Pemilik B tidak melihat dan tidak bisa menulis data Studio A.
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare a uuid; begin
  if exists (select 1 from public.claim_rules) or exists (select 1 from public.studio_characters)
     or exists (select 1 from public.reference_videos) or exists (select 1 from public.content_items where hook like 'CANARY-A%')
    then raise exception 'FAIL: B melihat data Studio A'; end if;
  reset role; select id into a from public.tenants where slug='tenant-a'; set role authenticated;
  perform set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
  begin insert into public.claim_rules(tenant_id, rule_type, value) values (a,'blocked','dari B');
    raise exception 'FAIL: B menulis aturan A';
  exception when insufficient_privilege then null; end;
  begin insert into public.reference_videos(tenant_id, url) values (a,'https://example.com/b');
    raise exception 'FAIL: B menambah referensi A';
  exception when insufficient_privilege then null; end;
  begin insert into public.studio_characters(tenant_id, name) values (a,'dari B');
    raise exception 'FAIL: B menambah karakter A';
  exception when insufficient_privilege then null; end;
  update public.claim_rules set value = 'diubah B' where tenant_id = a;
  if found then raise exception 'FAIL: B mengubah aturan A'; end if;
  raise notice 'PASS: data Studio A tertutup untuk tenant B';
end $$;

-- Editor A: boleh membaca aturan, tidak boleh mengubahnya; tidak boleh approve atau memulai render.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); it uuid; begin
  if (select count(*) from public.claim_rules) <> 1 then raise exception 'FAIL: editor tidak bisa membaca aturan'; end if;
  begin insert into public.claim_rules(tenant_id, rule_type, value) values (a,'blocked','dari editor');
    raise exception 'FAIL: editor menambah aturan';
  exception when insufficient_privilege then null; end;
  update public.claim_rules set active = false where tenant_id = a;
  if found then raise exception 'FAIL: editor mengubah aturan'; end if;
  begin insert into public.studio_characters(tenant_id, name) values (a,'dari editor');
    raise exception 'FAIL: editor menambah karakter';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: Claim Library & karakter hanya diubah owner/admin';

  insert into public.reference_videos(tenant_id, url) values (a,'https://example.com/editor');
  begin insert into public.reference_videos(tenant_id, url, status, analysis) values (a,'https://example.com/x','done','{"palsu":1}');
    raise exception 'FAIL: editor memalsukan hasil analisa';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor menambah referensi tanpa bisa memalsukan analisa';

  select id into it from public.content_items where hook = 'CANARY-A-konten';
  begin update public.content_items set status = 'approved' where id = it;
    raise exception 'FAIL: editor menyetujui konten';
  exception when insufficient_privilege then null; end;
  begin insert into public.content_items(tenant_id, plan_date, format, status) values (a, current_date, 'video_scenes', 'approved');
    raise exception 'FAIL: editor membuat konten berstatus approved';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa menyetujui konten';

  begin insert into public.jobs(tenant_id, kind, payload) values (a,'produce','{}');
    raise exception 'FAIL: editor memulai produce';
  exception when insufficient_privilege then null; end;
  begin insert into public.jobs(tenant_id, kind, payload) values (a,'render_visuals','{}');
    raise exception 'FAIL: editor memulai render_visuals';
  exception when insufficient_privilege then null; end;
  begin insert into public.jobs(tenant_id, kind, payload) values (a,'sample_video','{}');
    raise exception 'FAIL: editor memulai sample_video';
  exception when insufficient_privilege then null; end;
  insert into public.jobs(tenant_id, kind, payload) values (a,'kb_embed','{}');  -- job lain tetap jalan seperti biasa
  raise notice 'PASS: editor tidak bisa memulai render berbayar';
end $$;

-- Owner A: boleh approve dan memulai produce, tetapi job Studio tetap wajib lewat RPC.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); k text; begin
  update public.content_items set status = 'approved' where hook = 'CANARY-A-konten';
  if not found then raise exception 'FAIL: owner tidak bisa menyetujui'; end if;
  insert into public.jobs(tenant_id, kind, payload) values (a,'produce','{}');
  foreach k in array array['studio_angles','write_scenes','render_scene','compose_video','reference_analyze'] loop
    begin insert into public.jobs(tenant_id, kind, payload) values (a,k,'{}');
      raise exception 'FAIL: owner membuat job % langsung', k;
    exception when insufficient_privilege then null; end;
  end loop;
  raise notice 'PASS: owner menyetujui & memulai produksi; job Studio hanya lewat RPC';
end $$;
reset role;

-- Worker (agent_runtime): melihat hanya tenant yang di-scope, tidak bisa menghapus, tidak terkena trigger klien.
set role agent_runtime;
begin;
select set_config('app.tenant_id', :'tb', true);
do $$ begin
  if exists (select 1 from public.claim_rules) or exists (select 1 from public.studio_characters)
     or exists (select 1 from public.reference_videos)
    then raise exception 'FAIL: worker tenant B melihat data Studio A'; end if;
  raise notice 'PASS: worker scope B tidak melihat Claim Library/karakter/referensi A';
end $$;
commit;
begin;
select set_config('app.tenant_id', :'ta', true);
do $$ begin
  if (select count(*) from public.claim_rules) <> 1 or (select count(*) from public.studio_characters) <> 1
     or (select count(*) from public.reference_videos) <> 2
    then raise exception 'FAIL: worker scope A tidak melihat data A'; end if;
  update public.reference_videos set status = 'done', analysis = '{"beats":[]}' where url = 'https://example.com/v/a';
  if not found then raise exception 'FAIL: worker tidak bisa menyimpan analisa'; end if;
  insert into public.jobs(tenant_id, kind, payload) values (app.current_tenant(), 'render_scene', '{}');
  begin
    delete from public.claim_rules;
    raise exception 'FAIL: worker menghapus aturan';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.claim_rules(tenant_id, rule_type, value) values (app.current_tenant(), 'blocked', 'dari worker');
    raise exception 'FAIL: worker menulis Claim Library';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: worker scope A membaca aturan, menyimpan analisa, tanpa hapus atau ubah aturan';
end $$;
commit;
reset role;
