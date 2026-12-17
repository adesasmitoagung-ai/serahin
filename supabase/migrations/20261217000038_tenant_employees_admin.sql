-- Pusat Kendali Tahap 3: super-admin merekrut, menjeda, dan melepas karyawan AI per tenant.
-- Sebelumnya tenant_employees hanya terisi lewat backfill (000011) dan tidak ada jalan untuk mengubahnya.
-- Tambahan saja (idempotent); RLS tabel tidak dilonggarkan: klien tetap hanya bisa membaca.

-- Daftar karyawan tenant beserta statusnya (termasuk yang dijeda/dilepas).
create or replace function public.admin_tenant_employees(p_tenant uuid)
returns table (employee_id text, status text, source text, starts_at timestamptz, ends_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  return query
    select e.employee_id, e.status, e.source, e.starts_at, e.ends_at, e.updated_at
    from public.tenant_employees e
    where e.tenant_id = p_tenant
    order by e.employee_id;
end $$;
revoke all on function public.admin_tenant_employees(uuid) from public, anon;
grant execute on function public.admin_tenant_employees(uuid) to authenticated;

-- Rekrut (active/trial), jeda (paused), atau lepas (cancelled) satu karyawan di satu tenant.
-- Rekrut ulang mengosongkan ends_at supaya karyawan langsung aktif lagi.
create or replace function public.admin_set_tenant_employee(p_tenant uuid, p_employee text, p_status text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_employee is null or p_employee !~ '^[a-z][a-z0-9_-]{1,39}$' then
    raise exception 'Id karyawan tidak valid.' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('trial','active','paused','cancelled') then
    raise exception 'Status karyawan tidak valid.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tenants t where t.id = p_tenant) then
    raise exception 'Tenant tidak ditemukan.' using errcode = '22023';
  end if;
  insert into public.tenant_employees as e (tenant_id, employee_id, status, source)
  values (p_tenant, p_employee, p_status, 'manual')
  on conflict (tenant_id, employee_id) do update
    set status = excluded.status,
        source = 'manual',
        ends_at = case when excluded.status in ('trial','active') then null else e.ends_at end,
        updated_at = now();
end $$;
revoke all on function public.admin_set_tenant_employee(uuid, text, text) from public, anon;
grant execute on function public.admin_set_tenant_employee(uuid, text, text) to authenticated;
