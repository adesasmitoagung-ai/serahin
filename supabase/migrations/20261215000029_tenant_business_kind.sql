-- Jenis bisnis tenant (kosakata dashboard): disimpan di tenant_config.branding.business ('umum' | 'buku').
-- Pemilik tenant mengubahnya sendiri lewat Pengaturan (update branding biasa, sudah diizinkan RLS).
-- Dua RPC ini untuk Pusat Kendali: membaca & mengatur jenis bisnis tenant mana pun, hanya super-admin.
-- Aditif dan idempoten; tidak ada tabel baru.

create or replace function public.admin_tenant_business(p_tenant uuid)
returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  return (select coalesce(c.branding->>'business', 'umum') from public.tenant_config c where c.tenant_id = p_tenant);
end $$;

create or replace function public.admin_set_tenant_business(p_tenant uuid, p_kind text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_kind is null or p_kind not in ('umum', 'buku') then
    raise exception 'Jenis bisnis tidak dikenal: %', p_kind using errcode = '22023';
  end if;
  update public.tenant_config c
     set branding = jsonb_set(coalesce(c.branding, '{}'::jsonb), '{business}', to_jsonb(p_kind))
   where c.tenant_id = p_tenant;
  if not found then raise exception 'Tenant tidak ditemukan' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.admin_tenant_business(uuid) from public, anon;
revoke all on function public.admin_set_tenant_business(uuid, text) from public, anon;
grant execute on function public.admin_tenant_business(uuid) to authenticated;
grant execute on function public.admin_set_tenant_business(uuid, text) to authenticated;
