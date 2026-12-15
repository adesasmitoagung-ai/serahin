-- Jenis bisnis tenant: hanya super-admin yang membaca/mengatur lewat Pusat Kendali; nilai asing ditolak;
-- perubahan untuk B tidak menyentuh A; branding lain tidak ikut berubah.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset

-- 1) Editor A dan orang luar tidak bisa memakai RPC admin.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); begin
  begin perform public.admin_tenant_business(a); raise exception 'FAIL: editor membaca jenis bisnis via admin';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_tenant_business(a, 'buku'); raise exception 'FAIL: editor mengatur jenis bisnis via admin';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  begin perform public.admin_set_tenant_business(b, 'umum'); raise exception 'FAIL: orang luar mengatur jenis bisnis';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: jenis bisnis via Pusat Kendali hanya untuk super-admin';
end $$;
reset role;

-- 2) Super-admin mengatur B = buku; A tetap; branding lain B tetap; nilai asing ditolak.
reset role;
update public.tenant_config set branding = coalesce(branding,'{}'::jsonb) || '{"display_name":"Canary B"}' where tenant_id = :'tb';
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public.admin_set_tenant_business(:'tb', 'buku');
do $$ declare a uuid := (select id from public.tenants where slug='tenant-a'); b uuid := (select id from public.tenants where slug='tenant-b'); begin
  if public.admin_tenant_business(b) <> 'buku' then raise exception 'FAIL: jenis bisnis B tidak tersimpan'; end if;
  if public.admin_tenant_business(a) <> 'umum' then raise exception 'FAIL: A ikut berubah'; end if;
  begin perform public.admin_set_tenant_business(b, 'rahasia'); raise exception 'FAIL: jenis asing diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_set_tenant_business(b, null); raise exception 'FAIL: null diterima';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS: jenis bisnis per tenant terisolasi dan tervalidasi';
end $$;
reset role;
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  if (select branding->>'display_name' from public.tenant_config where tenant_id = b) <> 'Canary B' then
    raise exception 'FAIL: branding lain B tertimpa'; end if;
  raise notice 'PASS: branding lain tidak berubah';
end $$;

-- 3) Pemilik A tetap bisa mengatur jenis bisnisnya sendiri lewat branding (jalur Pengaturan), tidak untuk B.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
update public.tenant_config set branding = branding || '{"business":"umum"}' where tenant_id = :'tb';
reset role;
do $$ declare b uuid := (select id from public.tenants where slug='tenant-b'); begin
  if (select branding->>'business' from public.tenant_config where tenant_id = b) <> 'buku' then
    raise exception 'FAIL: editor A mengubah branding B'; end if;
  raise notice 'PASS: tenant lain tidak bisa mengubah jenis bisnis B';
end $$;
