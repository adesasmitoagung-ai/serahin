-- Studio Video (PR 3a): RPC wizard, pencarian KB per dokumen, dan izin biaya, terisolasi per tenant.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
-- Dari tes 70: A = 1111 owner + 7777 editor, B = 2222 owner.

-- Data KB: A tanpa info produk dulu; B punya dokumen + potongan berpenanda CANARY-B.
insert into public.kb_documents(tenant_id, title, kind, content_text, status)
  values (:'tb', 'Info produk B', 'product', 'CANARY-B-produk', 'ready') returning id as doc_b \gset
insert into public.kb_chunks(tenant_id, document_id, idx, content, embedding)
  values (:'tb', :'doc_b', 0, 'CANARY-B-chunk', array_fill(0.01::real, array[1536])::extensions.vector);

-- 1) Editor A belum punya Info produk siap: ditolak.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ begin
  begin
    perform public.studio_submit((select id from public.tenants where slug='tenant-a'), 'jualan', 'produk', '{}', 30, '{tiktok}');
    raise exception 'FAIL: submit tanpa dokumen siap diterima';
  exception when raise_exception then
    if sqlerrm not like 'Isi minimal satu dokumen%' then raise; end if;
  end;
  raise notice 'PASS: Studio menolak produksi tanpa dokumen siap';
end $$;
reset role;

insert into public.kb_documents(tenant_id, title, kind, content_text, status)
  values (:'ta', 'Info produk A', 'product', 'CANARY-A-produk', 'ready') returning id as doc_a \gset
insert into public.kb_chunks(tenant_id, document_id, idx, content, embedding)
  values (:'ta', :'doc_a', 0, 'CANARY-A-chunk', array_fill(0.01::real, array[1536])::extensions.vector);

-- 2) Editor A membuat video; dokumen B yang diselipkan ke kb_scope dibuang.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
select public.studio_submit(:'ta', 'edukasi', 'produk', array[:'doc_a', :'doc_b']::uuid[], 30, '{tiktok,instagram,bogus}', null, 'CANARY-A-brief') as item_a \gset
do $$ declare r record; begin
  select * into r from public.content_items where hook = 'CANARY-A-brief';
  if r.status <> 'idea' or r.format <> 'video_scenes' or r.goal <> 'edukasi' then raise exception 'FAIL: item Studio salah: %', r.status; end if;
  if cardinality(r.kb_scope) <> 1 or exists (select 1 from public.kb_documents d where d.id = any(r.kb_scope) and d.title = 'Info produk B')
    then raise exception 'FAIL: dokumen tenant B masuk kb_scope A'; end if;
  if r.platforms <> array['instagram','tiktok'] and r.platforms <> array['tiktok','instagram'] then raise exception 'FAIL: platform tidak disaring: %', r.platforms; end if;
  if not exists (select 1 from public.jobs where kind = 'studio_angles' and payload->>'item_id' = r.id::text)
    then raise exception 'FAIL: job studio_angles tidak dibuat'; end if;
  raise notice 'PASS: editor membuat video lewat RPC; kb_scope hanya dokumen sendiri';
end $$;

-- 3) Input tidak sah ditolak.
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.studio_submit(a, 'jualan', 'remake', '{}', 30, '{}'); raise exception 'FAIL: mode remake diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.studio_submit(a, 'jualan', 'produk', '{}', 90, '{}'); raise exception 'FAIL: durasi 90 diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.studio_submit(a, 'viral', 'produk', '{}', 30, '{}'); raise exception 'FAIL: tujuan asing diterima';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS: mode, durasi, dan tujuan divalidasi';
end $$;

-- 4) Pemilik B tidak bisa membuat video di A atau memilih angle video A.
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  begin perform public.studio_submit((select id from public.tenants where slug='tenant-a'), 'jualan', 'produk', '{}', 30, '{}');
    raise exception 'FAIL: B membuat video di A';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant lain tidak bisa memakai Studio A';
end $$;
reset role;

-- 5) Worker scope A: pencarian KB hanya potongan A walau dokumen B diminta; kemiripan hook hanya A.
set role agent_runtime;
begin;
select set_config('app.tenant_id', :'ta', true);
do $$ declare n int; b int; begin
  select count(*), count(*) filter (where content like 'CANARY-B%') into n, b
    from app.match_kb_chunks_in(array_fill(0.01::real, array[1536])::extensions.vector, 10,
                                array[(select id from public.kb_documents where title = 'Info produk A')]);
  if n <> 1 or b <> 0 then raise exception 'FAIL: pencarian KB scope A: % hasil, % dari B', n, b; end if;
  select count(*) filter (where content like 'CANARY-B%') into b
    from app.match_kb_chunks_in(array_fill(0.01::real, array[1536])::extensions.vector, 10, '{}');
  if b <> 0 then raise exception 'FAIL: pencarian KB tanpa filter membocorkan B'; end if;
  if exists (select 1 from app.similar_hook('CANARY', gen_random_uuid()) where hook like 'CANARY-B%')
    then raise exception 'FAIL: kemiripan hook membaca B'; end if;
  update public.content_items set status = 'pilih_angle',
         studio = studio || '{"angles":[{"title":"Angle satu","hook":"Hook satu","why":"x","chunk_ids":[]}]}'
   where hook = 'CANARY-A-brief';
  raise notice 'PASS: worker A tidak pernah membaca KB B';
end $$;
commit;
reset role;

-- 6) Pilih angle: B ditolak, indeks salah ditolak, editor A berhasil → job write_scenes.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  begin perform public.studio_pick_angle((select id from public.content_items where hook = 'CANARY-A-brief'), 0);
    raise exception 'FAIL: B memilih angle A';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant lain tidak bisa memilih angle';
end $$;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare i uuid := (select id from public.content_items where hook = 'CANARY-A-brief'); begin
  begin perform public.studio_pick_angle(i, 5); raise exception 'FAIL: indeks angle asing diterima';
  exception when invalid_parameter_value then null; end;
  perform public.studio_pick_angle(i, 0);
  if (select status from public.content_items where id = i) <> 'scripting'
     or not exists (select 1 from public.jobs where kind = 'write_scenes' and payload->>'item_id' = i::text)
    then raise exception 'FAIL: pilih angle tidak meneruskan ke Sekar'; end if;
  raise notice 'PASS: editor memilih angle, job write_scenes dibuat lewat RPC';
end $$;
reset role;

-- 7) Izin biaya: editor tidak bisa melepas butuh_izin (langsung atau RPC), owner bisa.
update public.content_items set status = 'butuh_izin', credit_estimate = 210 where id = :'item_a';
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare i uuid := (select id from public.content_items where hook = 'Hook satu'); begin
  if i is null then raise exception 'FAIL: item tidak ditemukan'; end if;
  begin update public.content_items set status = 'pending_approval' where id = i;
    raise exception 'FAIL: editor melepas butuh_izin';
  exception when insufficient_privilege then null; end;
  begin perform public.studio_allow_cost(i); raise exception 'FAIL: editor memakai studio_allow_cost';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa mengizinkan biaya';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare i uuid := (select id from public.content_items where hook = 'Hook satu'); begin
  perform public.studio_allow_cost(i);
  if (select status from public.content_items where id = i) <> 'pending_approval' then raise exception 'FAIL: owner gagal mengizinkan'; end if;
  raise notice 'PASS: owner mengizinkan biaya, video masuk Persetujuan';
end $$;
reset role;

-- 8) Batas antrean: maksimal 5 video yang sedang disiapkan per tenant.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); k int; begin
  for k in 1..5 loop perform public.studio_submit(a, 'jualan', 'naskah', '{}', 15, '{}'); end loop;
  begin perform public.studio_submit(a, 'jualan', 'naskah', '{}', 15, '{}'); raise exception 'FAIL: antrean ke-6 diterima';
  exception when raise_exception then if sqlerrm not like 'Masih ada 5 video%' then raise; end if; end;
  raise notice 'PASS: antrean Studio dibatasi 5 video';
end $$;
reset role;
