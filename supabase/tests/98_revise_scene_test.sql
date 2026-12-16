-- Revisi per scene: hanya approver tenant itu, hanya video yang menunggu keputusan, scene harus ada,
-- dan hasilnya membuat job write_scenes yang ditandai scene mana yang direvisi.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
insert into public.content_items(tenant_id, plan_date, format, status, hook, script, studio)
  values (:'ta', current_date, 'video_scenes', 'pending_approval', 'REV-A',
          '{"scenes":[{"voiceover":"satu"},{"voiceover":"dua"},{"voiceover":"tiga"}]}', '{"duration":30}');

-- 1) Editor (bukan approver) dan orang luar ditolak.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare i uuid := (select id from public.content_items where hook = 'REV-A'); begin
  begin perform public.studio_revise_scene(i, 1, 'ganti contoh yang lebih konkret');
    raise exception 'FAIL: editor merevisi scene';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa merevisi scene';
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ declare i uuid; begin
  reset role; select id into i from public.content_items where hook = 'REV-A'; set role authenticated;
  begin perform public.studio_revise_scene(i, 1, 'ganti contoh yang lebih konkret');
    raise exception 'FAIL: pemilik tenant lain merevisi scene';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant lain tidak bisa merevisi scene';
end $$;

-- 2) Pemilik: scene di luar jangkauan dan catatan kosong ditolak; yang benar membuat job.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare i uuid := (select id from public.content_items where hook = 'REV-A'); r record; begin
  begin perform public.studio_revise_scene(i, 3, 'ganti contoh');
    raise exception 'FAIL: scene di luar jangkauan diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.studio_revise_scene(i, 0, ' ');
    raise exception 'FAIL: catatan kosong diterima';
  exception when invalid_parameter_value then null; end;
  perform public.studio_revise_scene(i, 1, 'ganti contoh yang lebih konkret');
  select status, revision, studio, reject_note into r from public.content_items where id = i;
  if r.status <> 'scripting' or r.revision <> 1 or (r.studio -> 'revise_scene' ->> 'index')::int <> 1
     or r.reject_note not like 'Revisi HANYA scene 2:%' then
    raise exception 'FAIL: status revisi salah: %', row_to_json(r); end if;
  if not exists (select 1 from public.jobs where kind = 'write_scenes' and payload->>'item_id' = i::text) then
    raise exception 'FAIL: job write_scenes tidak dibuat'; end if;
  if not exists (select 1 from public.approvals where content_item_id = i and note like 'Revisi scene 2:%') then
    raise exception 'FAIL: riwayat revisi tidak tercatat'; end if;
  begin perform public.studio_revise_scene(i, 1, 'lagi');
    raise exception 'FAIL: revisi kedua saat naskah sedang ditulis diterima';
  exception when sqlstate 'P0001' then null; end;
  raise notice 'PASS: revisi per scene hanya untuk video yang menunggu dan scene yang ada';
end $$;
reset role;

delete from public.jobs where kind = 'write_scenes' and payload->>'item_id' in (select id::text from public.content_items where hook = 'REV-A');
delete from public.content_items where hook = 'REV-A';
