-- Pusat Kendali Tahap 3: hanya super-admin yang bisa merekrut/menjeda/melepas karyawan per tenant;
-- klien tetap tidak bisa menulis tenant_employees; perubahan tidak bocor ke tenant lain.
\set ON_ERROR_STOP on
reset role;
select id as ta from public.tenants where slug = 'tenant-a' \gset
select id as tb from public.tenants where slug = 'tenant-b' \gset
insert into app.platform_admins(user_id) values ('11111111-1111-1111-1111-111111111111') on conflict do nothing;
delete from app.platform_admins where user_id = '77777777-7777-7777-7777-777777777777';

-- 1) Editor tenant A (bukan super-admin) ditolak di kedua RPC dan tidak bisa menulis tabel langsung.
set role authenticated;
select set_config('request.jwt.claim.sub','77777777-7777-7777-7777-777777777777', false);
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); begin
  begin perform public.admin_set_tenant_employee(t, 'sekar', 'active');
    raise exception 'FAIL: non-admin merekrut karyawan';
  exception when insufficient_privilege then null; end;
  begin perform * from public.admin_tenant_employees(t);
    raise exception 'FAIL: non-admin membaca daftar karyawan admin';
  exception when insufficient_privilege then null; end;
  begin insert into public.tenant_employees (tenant_id, employee_id) values (t, 'sekar');
    raise exception 'FAIL: klien menulis tenant_employees langsung';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: non-admin tidak bisa mengatur karyawan tenant';
end $$;

-- 2) Super-admin merekrut, menjeda, melepas, lalu merekrut ulang; input buruk ditolak.
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare t uuid := (select id from public.tenants where slug = 'tenant-a'); s text; begin
  perform public.admin_set_tenant_employee(t, 'galih', 'active');
  select status into s from public.admin_tenant_employees(t) where employee_id = 'galih';
  if s is distinct from 'active' then raise exception 'FAIL: rekrut tidak tersimpan (%)', s; end if;
  if not app.employee_active(t, 'galih') then raise exception 'FAIL: karyawan direkrut tapi tidak aktif'; end if;
  perform public.admin_set_tenant_employee(t, 'galih', 'paused');
  if app.employee_active(t, 'galih') then raise exception 'FAIL: karyawan dijeda tapi masih aktif'; end if;
  perform public.admin_set_tenant_employee(t, 'galih', 'cancelled');
  perform public.admin_set_tenant_employee(t, 'galih', 'trial');
  if not app.employee_active(t, 'galih') then raise exception 'FAIL: rekrut ulang tidak aktif'; end if;
  begin perform public.admin_set_tenant_employee(t, 'Galih!', 'active');
    raise exception 'FAIL: id karyawan buruk diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_set_tenant_employee(t, 'galih', 'hapus');
    raise exception 'FAIL: status buruk diterima';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_set_tenant_employee(gen_random_uuid(), 'galih', 'active');
    raise exception 'FAIL: tenant fiktif diterima';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS: super-admin mengatur karyawan tenant';
end $$;

-- 3) Perubahan di tenant A tidak muncul di tenant B.
reset role;
do $$ begin
  if exists (select 1 from public.tenant_employees e join public.tenants t on t.id = e.tenant_id
             where t.slug = 'tenant-b' and e.employee_id = 'galih') then
    raise exception 'FAIL: rekrut A bocor ke B';
  end if;
  raise notice 'PASS: rekrut per tenant terisolasi';
end $$;
