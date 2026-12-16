-- Lolos otomatis: hanya owner/admin mengatur ambang; worker menyetujui hanya video tenant-nya sendiri
-- yang lolos cek dan skornya mencapai ambang; klien dan worker tidak bisa memalsukan jalur ini.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
insert into public.content_items(tenant_id, plan_date, format, status, hook, script, studio, qc, qc_score) values
  (:'ta', current_date, 'video_scenes', 'pending_approval', 'AUTO-HI', '{"scenes":[]}', '{"duration":30}', '{"pass":true}', 95),
  (:'ta', current_date, 'video_scenes', 'pending_approval', 'AUTO-LO', '{"scenes":[]}', '{"duration":30}', '{"pass":true}', 85),
  (:'ta', current_date, 'video_scenes', 'pending_approval', 'AUTO-FAIL', '{"scenes":[]}', '{"duration":30}', '{"pass":false}', 99),
  (:'ta', current_date, 'video_scenes', 'butuh_izin', 'AUTO-IZIN', '{"scenes":[]}', '{"duration":30}', '{"pass":true}', 99),
  (:'tb', current_date, 'video_scenes', 'pending_approval', 'AUTO-B', '{"scenes":[]}', '{"duration":30}', '{"pass":true}', 99);

-- 1) Editor tidak bisa mengatur ambang (RPC maupun update langsung); pemilik tenant lain juga tidak.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  begin perform public.set_auto_approve(t, 90);
    raise exception 'FAIL: editor mengatur lolos otomatis';
  exception when insufficient_privilege then null; end;
  begin update public.tenant_config set auto_approve_score = 90 where tenant_id = t;
    raise exception 'FAIL: editor mengubah ambang langsung';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa mengatur lolos otomatis';
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
do $$ begin
  begin perform public.set_auto_approve((select id from public.tenants where slug = 'tenant-a'), 90);
    raise exception 'FAIL: tenant lain mengatur lolos otomatis';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: tenant lain tidak bisa mengatur lolos otomatis';
end $$;

-- 2) Pemilik: ambang di luar 80–100 ditolak; 90 diterima.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  begin perform public.set_auto_approve(t, 50);
    raise exception 'FAIL: ambang 50 diterima';
  exception when invalid_parameter_value then null; end;
  perform public.set_auto_approve(t, 90);
  if (select auto_approve_score from public.tenant_config where tenant_id = t) <> 90 then
    raise exception 'FAIL: ambang tidak tersimpan'; end if;
  raise notice 'PASS: pemilik mengatur ambang 80–100';
end $$;

-- 3) Klien tidak bisa memalsukan penanda lolos otomatis, dan tidak bisa memanggil fungsi worker.
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare i uuid; begin
  reset role; select id into i from public.content_items where hook = 'AUTO-LO'; set role authenticated;
  perform set_config('app.auto_approve_item', i::text, true);
  begin update public.content_items set status = 'approved' where id = i;
    raise exception 'FAIL: editor memalsukan lolos otomatis';
  exception when insufficient_privilege then null; end;
  begin perform app.studio_auto_approve(i);
    raise exception 'FAIL: klien memanggil fungsi worker';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: klien tidak bisa memalsukan lolos otomatis';
end $$;
reset role;

-- 4) Worker tenant A: hanya video yang lolos cek, skor >= ambang, dan menunggu keputusan.
select set_config('app.tenant_id', :'ta', false);
set role agent_runtime;
do $$ declare i uuid; begin
  -- Worker juga tidak bisa memalsukan penanda dengan update langsung.
  select id into i from public.content_items where hook = 'AUTO-LO';
  perform set_config('app.auto_approve_item', i::text, true);
  begin update public.content_items set status = 'approved' where id = i;
    raise exception 'FAIL: worker memalsukan lolos otomatis';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: worker tidak bisa menyetujui lewat update langsung';
end $$;
do $$ declare r record; begin
  if not app.studio_auto_approve((select id from public.content_items where hook = 'AUTO-HI')) then
    raise exception 'FAIL: skor 95 tidak lolos otomatis'; end if;
  if app.studio_auto_approve((select id from public.content_items where hook = 'AUTO-LO'))
     or app.studio_auto_approve((select id from public.content_items where hook = 'AUTO-FAIL'))
     or app.studio_auto_approve((select id from public.content_items where hook = 'AUTO-IZIN')) then
    raise exception 'FAIL: video yang tidak memenuhi lolos otomatis'; end if;
  raise notice 'PASS: hanya video yang memenuhi ambang lolos otomatis';
end $$;
reset role;
do $$ declare b uuid := (select id from public.content_items where hook = 'AUTO-B'); begin
  update public.tenant_config set auto_approve_score = 80 where tenant_id = (select id from public.tenants where slug = 'tenant-b');
  set local role agent_runtime;
  if app.studio_auto_approve(b) then raise exception 'FAIL: worker tenant A menyetujui video tenant B'; end if;
  raise notice 'PASS: lolos otomatis tidak menembus tenant lain';
end $$;
reset role;
do $$ declare r record; begin
  select status, approved_at into r from public.content_items where hook = 'AUTO-HI';
  if r.status <> 'approved' or r.approved_at is null then raise exception 'FAIL: status AUTO-HI %', r.status; end if;
  if not exists (select 1 from public.approvals a join public.content_items c on c.id = a.content_item_id
                  where c.hook = 'AUTO-HI' and a.decision = 'approved' and a.approver is null and a.note like 'Lolos otomatis%') then
    raise exception 'FAIL: riwayat lolos otomatis tidak tercatat'; end if;
  if not exists (select 1 from public.jobs j join public.content_items c on c.id::text = j.payload->>'item_id'
                  where c.hook = 'AUTO-HI' and j.kind = 'produce') then
    raise exception 'FAIL: job produce tidak dibuat'; end if;
  if exists (select 1 from public.content_items where hook in ('AUTO-LO','AUTO-FAIL','AUTO-B') and status <> 'pending_approval')
     or (select status from public.content_items where hook = 'AUTO-IZIN') <> 'butuh_izin' then
    raise exception 'FAIL: video lain ikut berubah'; end if;
  raise notice 'PASS: lolos otomatis mencatat riwayat dan membuat job produksi';
end $$;

select set_config('app.tenant_id', '', false);
update public.tenant_config set auto_approve_score = null;
delete from public.jobs where payload->>'item_id' in (select id::text from public.content_items where hook like 'AUTO-%');
delete from public.content_items where hook like 'AUTO-%';
