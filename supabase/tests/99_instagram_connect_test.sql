-- Karyawan AI Instagram Tahap 1: hanya owner/admin menghubungkan akun, token hanya di Vault,
-- worker membaca token hanya untuk tenant yang di-scope, dan Skill Registry khusus super-admin.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
-- Dari tes sebelumnya: A = 1111 owner (super-admin) + 7777 editor, B = 2222 owner, 5555 bukan siapa-siapa.

-- 1) Editor dan orang luar tidak bisa menghubungkan akun; owner A tidak bisa menghubungkan ke B.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.connect_instagram_channel(a, '17841400000000001', 'akun_a', 'IGAAtokenrahasiaA0000000000', 5184000, '{instagram_business_basic}');
    raise exception 'FAIL: editor menghubungkan akun';
  exception when insufficient_privilege then null; end;
  begin insert into public.channels(tenant_id, platform, handle, publish_via) values (a, 'instagram', 'palsu', 'api');
    raise exception 'FAIL: anggota menulis channels langsung';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa menghubungkan atau menulis channels';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare b uuid; begin
  reset role; select id into b from public.tenants where slug='tenant-b'; set role authenticated;
  begin perform public.connect_instagram_channel(b, '17841400000000002', 'akun_b', 'IGAAtokenrahasiaB0000000000', 5184000, '{}');
    raise exception 'FAIL: owner A menghubungkan akun ke tenant B';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: owner hanya menghubungkan ke workspace sendiri';
end $$;

-- 2) Owner A menghubungkan; input buruk ditolak; token tidak ada di tabel.
select public.connect_instagram_channel(:'ta', '17841400000000001', 'akun_a', 'IGAAtokenrahasiaA0000000000', 5184000,
  '{instagram_business_basic,instagram_business_content_publish,"bukan scope!"}') as ca \gset
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); r record; begin
  begin perform public.connect_instagram_channel(a, 'abc', 'akun_a', 'IGAAtokenrahasiaA0000000000', 5184000, '{}');
    raise exception 'FAIL: id akun asing diterima';
  exception when raise_exception then null; end;
  begin perform public.connect_instagram_channel(a, '17841400000000001', 'akun a', 'IGAAtokenrahasiaA0000000000', 5184000, '{}');
    raise exception 'FAIL: username asing diterima';
  exception when raise_exception then null; end;
  select * into r from public.channels where tenant_id = a and platform = 'instagram';
  if r.status <> 'active' or r.publish_via <> 'api' or r.username <> 'akun_a' then raise exception 'FAIL: channel %', r; end if;
  if r.token_ref is null or r.token_ref like '%IGAA%' then raise exception 'FAIL: token_ref berisi token'; end if;
  if r.scopes <> '{instagram_business_basic,instagram_business_content_publish}' then raise exception 'FAIL: scope asing tersimpan %', r.scopes; end if;
  if r.token_expires_at < now() + interval '59 days' then raise exception 'FAIL: masa berlaku token'; end if;
  -- Menghubungkan ulang akun yang sama memperbarui baris yang sama.
  perform public.connect_instagram_channel(a, '17841400000000001', 'akun_a_baru', 'IGAAtokenrahasiaA1111111111', 5184000, '{}');
  if (select count(*) from public.channels where tenant_id = a and platform = 'instagram') <> 1 then raise exception 'FAIL: channel dobel'; end if;
  begin perform app.channel_token(r.id); raise exception 'FAIL: pengguna membaca token';
  exception when insufficient_privilege then null; end;
  begin update public.channels set status = 'active' where id = r.id; raise exception 'FAIL: anggota mengubah channels';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: owner menghubungkan akun, token hanya di Vault';
end $$;
reset role;
do $$ begin
  if (select count(*) from vault.secrets where name like 'channel:%' and secret = 'IGAAtokenrahasiaA1111111111') <> 1
    then raise exception 'FAIL: token tidak tersimpan di Vault'; end if;
end $$;

-- 3) Worker: token hanya untuk tenant yang di-scope.
set role agent_runtime;
select set_config('app.tenant_id', :'ta', false);
do $$ declare c uuid := (select id from public.channels where platform = 'instagram' limit 1); begin
  if app.channel_token(c) <> 'IGAAtokenrahasiaA1111111111' then raise exception 'FAIL: worker A tidak membaca token A'; end if;
  perform app.store_channel_token(c, 'IGAAtokendiperpanjang22222', 5184000);
  if app.channel_token(c) <> 'IGAAtokendiperpanjang22222' then raise exception 'FAIL: token tidak diperpanjang'; end if;
  raise notice 'PASS: worker A membaca dan memperpanjang token A';
end $$;
select set_config('app.tenant_id', :'tb', false);
select set_config('test.ca', :'ca', false);
do $$ declare c uuid := current_setting('test.ca')::uuid; begin
  if app.channel_token(c) is not null then raise exception 'FAIL: worker B membaca token A'; end if;
  begin perform app.store_channel_token(c, 'IGAAtokenpalsudariB000000', 5184000); raise exception 'FAIL: worker B menimpa token A';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: worker B tidak bisa menyentuh token A';
end $$;
reset role;

-- 4) Memutus koneksi: editor ditolak, owner berhasil, token hilang dari Vault.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ begin
  begin perform public.disconnect_channel(current_setting('test.ca')::uuid); raise exception 'FAIL: editor memutus akun';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: editor tidak bisa memutus akun';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.disconnect_channel(:'ca');
reset role;
do $$ begin
  if exists (select 1 from vault.secrets where name = 'channel:' || current_setting('test.ca')) then raise exception 'FAIL: token tertinggal di Vault'; end if;
  if (select status from public.channels where id = current_setting('test.ca')::uuid) <> 'disconnected' then raise exception 'FAIL: status bukan disconnected'; end if;
  raise notice 'PASS: owner memutus akun dan token dihapus';
end $$;

-- 5) Skill Registry khusus super-admin.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ begin
  begin perform * from public.admin_skills(); raise exception 'FAIL: editor membaca Skill Registry';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_skill_stage('ig-plan', 'aktif'); raise exception 'FAIL: editor mengubah skill';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: Skill Registry tertutup untuk non-admin';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  if (select count(*) from public.admin_skills() where key like 'ig-%') <> 14 then raise exception 'FAIL: jumlah skill IG'; end if;
  perform public.admin_set_skill_stage('ig-plan', 'beta');
  if (select stage from public.admin_skills() where key = 'ig-plan') <> 'beta' then raise exception 'FAIL: tahap skill tidak tersimpan'; end if;
  begin perform public.admin_set_skill_stage('ig-plan', 'rahasia'); raise exception 'FAIL: tahap asing diterima';
  exception when invalid_parameter_value then null; end;
  perform public.admin_set_skill_stage('ig-plan', 'rencana');
  raise notice 'PASS: super-admin mengatur Skill Registry';
end $$;
reset role;

delete from public.channels where id = :'ca';

-- 6) Kredit posting Instagram: 2 per posting tayang, gagal tidak dipotong, tarif bisa diubah.
reset role;
do $$ begin
  if app.run_credits('ig_publish', true, 0, 100, 3, 30, 150) <> 2 then raise exception 'FAIL: posting IG bukan 2 kredit'; end if;
  if app.run_credits('ig_publish', false, 0, 100, 3, 30, 150) <> 0 then raise exception 'FAIL: posting gagal memotong kredit'; end if;
  update app.platform_settings set value = '3' where name = 'CREDIT_PER_IG_POST';
  if app.run_credits('ig_publish', true, 0, 100, 3, 30, 150) <> 3 then raise exception 'FAIL: tarif posting IG tidak dibaca'; end if;
  update app.platform_settings set value = '' where name = 'CREDIT_PER_IG_POST';
  if app.run_credits('ig_publish', true, 0, 100, 3, 30, 150) <> 2 then raise exception 'FAIL: tarif kosong tidak kembali ke 2'; end if;
  update app.platform_settings set value = '2' where name = 'CREDIT_PER_IG_POST';
  if app.run_credits('voice_render', true, 0, 100, 3, 30, 150) <> 5 then raise exception 'FAIL: tarif suara berubah'; end if;
  raise notice 'PASS: kredit posting Instagram 2 per posting tayang';
end $$;
