-- Video analysis (owner console): only platform admins see or queue analyses, the worker role
-- saves results through definer functions, and a KB insight lands in exactly the chosen tenant.
\set ON_ERROR_STOP on
reset role;
insert into auth.users values ('33333333-3333-3333-3333-333333333333','owner@x') on conflict do nothing;
insert into app.platform_admins(user_id) values ('33333333-3333-3333-3333-333333333333') on conflict do nothing;
-- Earlier tests may leave tenant users as admins; this test needs exactly one admin.
delete from app.platform_admins where user_id <> '33333333-3333-3333-3333-333333333333';

-- A tenant user (not admin) sees nothing and cannot queue
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if public.is_platform_admin() then raise exception 'FAIL: tenant user is admin'; end if;
  begin
    insert into public.video_analyses(url, platform) values ('https://youtu.be/abcdefghijk','youtube');
    raise exception 'FAIL: non-admin queued an analysis';
  exception when insufficient_privilege then raise notice 'PASS: non-admin cannot queue';
  end;
  begin
    perform public.admin_tenant_options();
    raise exception 'FAIL: non-admin listed tenants';
  exception when insufficient_privilege then raise notice 'PASS: non-admin cannot list tenants';
  end;
end $$;

-- The admin queues; a forged "done" row is refused
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
insert into public.video_analyses(url, platform, note) values ('https://youtu.be/abcdefghijk','youtube','cara jualan');
do $$ begin
  if not public.is_platform_admin() then raise exception 'FAIL: owner not admin'; end if;
  if (select count(*) from public.admin_tenant_options()) < 2 then raise exception 'FAIL: admin should see every tenant'; end if;
  begin
    insert into public.video_analyses(url, platform, status) values ('https://youtu.be/zzzzzzzzzzz','youtube','done');
    raise exception 'FAIL: admin inserted a finished row';
  exception when insufficient_privilege then raise notice 'PASS: only queued rows can be inserted';
  end;
end $$;

-- The worker claims and finishes it
reset role;
set role agent_runtime;
select id as vid from app.claim_video_analysis() \gset
select app.finish_video_analysis(:'vid'::uuid, '{"caption":"x"}', 'youtube_url', 'apimart:gemini-3.8-flash', '{"ringkasan":"tes"}',
  '[{"kind":"kb","title":"Tips closing","detail":{"isi":"Balas dalam 5 menit."},"score":80},
    {"kind":"produk_digital","title":"Ebook","detail":{},"score":70},
    {"kind":"bogus","title":"x","detail":{}}]', 1000, 500, 0.0015, 25, 1);
do $$ begin
  if exists (select 1 from app.claim_video_analysis()) then raise exception 'FAIL: claimed a finished analysis'; end if;
  raise notice 'PASS: worker finished the analysis';
end $$;
reset role;

-- Tenant user still sees nothing; admin sees the result and two valid insights
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if exists (select 1 from public.video_analyses) or exists (select 1 from public.video_insights) then raise exception 'FAIL: tenant user sees analyses'; end if;
  raise notice 'PASS: tenant user cannot read analyses';
end $$;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
do $$ declare n int; begin
  select count(*) into n from public.video_insights;
  if n <> 2 then raise exception 'FAIL: expected 2 insights, got %', n; end if;
  if (select status from public.video_analyses limit 1) <> 'done' then raise exception 'FAIL: not done'; end if;
  raise notice 'PASS: admin reads the result';
end $$;

-- Insight KB tidak bisa lagi dikirim ke knowledge base tenant (fungsinya dihapus di 000022)
reset role;
do $$ begin
  if to_regprocedure('public.admin_apply_video_insight_kb(uuid, uuid)') is not null
    then raise exception 'FAIL: jalur insight ke KB tenant masih ada'; end if;
  if exists (select 1 from public.kb_documents where title like 'Video: %')
    then raise exception 'FAIL: insight platform masuk ke KB tenant'; end if;
  raise notice 'PASS: insight platform tidak bisa masuk ke KB tenant';
end $$;

-- A failure goes back to the queue once, then fails for good
set role authenticated;
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
insert into public.video_analyses(url, platform) values ('https://www.tiktok.com/@a/video/1234567890','tiktok');
reset role;
set role agent_runtime;
select id as v2 from app.claim_video_analysis() \gset
select app.fail_video_analysis(:'v2'::uuid, 'sementara', false, '{}', 0.001, 16);
select id as v2b from app.claim_video_analysis() \gset
select app.fail_video_analysis(:'v2b'::uuid, 'gagal lagi', false, '{}', 0, 0);
reset role;
do $$ begin
  if (select status from public.video_analyses where platform = 'tiktok') <> 'failed' then raise exception 'FAIL: should fail after max attempts'; end if;
  if (select cost_idr from public.video_analyses where platform = 'tiktok') <> 16 then raise exception 'FAIL: spent cost not kept'; end if;
  raise notice 'PASS: retry then fail, cost kept';
end $$;
