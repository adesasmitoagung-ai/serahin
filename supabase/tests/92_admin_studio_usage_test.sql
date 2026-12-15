-- Pusat Kendali: pemakaian Studio per tenant hanya untuk super-admin, hanya angka.
\set ON_ERROR_STOP on
reset role;
insert into auth.users values ('55555555-5555-5555-5555-555555555555','d@x') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
do $$ begin
  begin perform * from public.admin_studio_usage(); raise exception 'FAIL: non-admin membaca pemakaian Studio';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: pemakaian Studio tertutup untuk non-admin';
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare r record; begin
  select * into r from public.admin_studio_usage() u where u.tenant_id = (select id from public.tenants where slug = 'tenant-a');
  if r.tenant_id is null then raise exception 'FAIL: tenant A tidak ada di pemakaian Studio'; end if;
  if r.videos_month < 1 then raise exception 'FAIL: video Studio tenant A tidak terhitung: %', r; end if;
  if (select count(*) from public.admin_studio_usage()) <> (select count(*) from public.admin_tenants()) then raise exception 'FAIL: jumlah baris'; end if;
  raise notice 'PASS: super-admin melihat pemakaian Studio semua tenant (video A: %, butuh izin: %)', r.videos_month, r.waiting_permission;
end $$;
reset role;
