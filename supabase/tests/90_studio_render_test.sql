-- Studio Video (PR 4): antrean job berat, tarif kredit suara, durasi 60 detik, job render hanya dari worker/RPC.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset

-- 1) Klien tidak bisa memanggil fungsi antrean atau kredit internal, dan tidak bisa membuat job render/compose.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare k text; begin
  begin perform app.claim_jobs(5, '{}'); raise exception 'FAIL: klien memanggil claim_jobs';
  exception when insufficient_privilege then null; end;
  begin perform app.run_credits('voice_render', true, 0, 100, 3, 30, 150); raise exception 'FAIL: klien memanggil run_credits';
  exception when insufficient_privilege then null; end;
  foreach k in array array['render_scene','compose_video'] loop
    begin insert into public.jobs(tenant_id, kind, payload) values ((select id from public.tenants where slug='tenant-a'), k, '{}');
      raise exception 'FAIL: owner membuat job % langsung', k;
    exception when insufficient_privilege then null; end;
  end loop;
  raise notice 'PASS: antrean, kredit internal, dan job render tertutup untuk klien';
end $$;

-- 2) Durasi 60 detik diterima (tes 80 sudah memenuhi antrean A dengan 5 video: kosongkan dulu).
reset role;
update public.content_items set status = 'pending_approval' where format = 'video_scenes' and status in ('idea','scripting','qc');
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare i uuid; begin
  i := public.studio_submit((select id from public.tenants where slug='tenant-a'), 'jualan', 'produk', '{}', 60, '{tiktok}');
  if ((select studio->>'duration' from public.content_items where id = i))::int <> 60 then raise exception 'FAIL: durasi 60 tidak tersimpan'; end if;
  begin perform public.studio_submit((select id from public.tenants where slug='tenant-a'), 'jualan', 'produk', '{}', 90, '{}');
    raise exception 'FAIL: durasi 90 diterima';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS: durasi 60 detik diterima, 90 ditolak';
end $$;
reset role;

-- 3) Tarif kredit: suara per scene tetap 5 (default), gambar 30; satu scene = 35.
do $$ begin
  if app.run_credits('voice_render', true, 123, 100, 3, 30, 150) <> 5 then raise exception 'FAIL: kredit suara bukan 5'; end if;
  if app.run_credits('voice_render', false, 123, 100, 3, 30, 150) <> 0 then raise exception 'FAIL: suara gagal tetap ditagih'; end if;
  if app.run_credits('image_render', true, 0, 100, 3, 30, 150) + app.run_credits('voice_render', true, 0, 100, 3, 30, 150) <> 35
    then raise exception 'FAIL: kredit per scene bukan 35'; end if;
  if app.run_kind('voice_render') <> 'video' then raise exception 'FAIL: jenis kredit suara'; end if;
  raise notice 'PASS: kredit suara 5 per scene, scene hemat 35 kredit';
end $$;

-- 4) Antrean: fungsi biasa melewati compose_video; fungsi worker mengambilnya.
delete from public.jobs;
insert into public.jobs(tenant_id, kind, payload) values (:'ta', 'compose_video', '{}'), (:'ta', 'kb_embed', '{}');
set role agent_runtime;
do $$ declare kinds text[]; begin
  select array_agg(kind) into kinds from app.claim_jobs(10, array['compose_video']);
  if kinds is distinct from array['kb_embed'] then raise exception 'FAIL: fungsi biasa mengambil %', kinds; end if;
  select array_agg(kind) into kinds from app.claim_jobs(10, '{}');
  if kinds is distinct from array['compose_video'] then raise exception 'FAIL: worker tidak mengambil compose: %', kinds; end if;
  raise notice 'PASS: job berat hanya diambil fungsi worker';
end $$;
reset role;
