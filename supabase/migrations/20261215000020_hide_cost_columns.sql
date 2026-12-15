-- Biaya provider (rupiah, dolar, token, nama model) dan batas biaya hanya untuk platform.
-- Anggota tenant tidak boleh bisa menghitung margin serahin: mereka melihat pemakaian dalam kredit lewat RPC.
-- Supabase memberi `authenticated` SELECT semua kolom secara default; di sini diganti dengan daftar kolom aman.
-- Kolom baru di tabel-tabel ini TIDAK otomatis terbaca anggota: tambahkan ke grant di migrasi berikutnya bila perlu.
-- Worker (`agent_runtime`) dan RPC `security definer` tidak terpengaruh.

revoke select on public.agent_runs from authenticated, anon;
grant select (id, tenant_id, job_id, agent, employee_id, duration_ms, ok, created_at) on public.agent_runs to authenticated;

revoke select on public.research_cache from authenticated, anon;
grant select (id, tenant_id, source, query_key, items, item_count, fetched_at) on public.research_cache to authenticated;

revoke select on public.tenant_limits from authenticated, anon;
grant select (tenant_id, monthly_credit_quota, updated_at) on public.tenant_limits to authenticated;

-- Kredit terpakai sejak waktu tertentu, opsional per karyawan atau per awalan agent (mis. 'research:').
-- Rumus sama dengan tenant_credit_status: hanya run yang berhasil ditagih.
create or replace function public.tenant_credits_used(p_tenant uuid, p_since timestamptz,
                                                      p_employee text default null, p_agent_prefix text default null)
returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  k record;
  v numeric;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  select * into k from app.credit_rates();
  select coalesce(sum(app.run_credits(r.agent, r.ok, r.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video)), 0)
    into v
    from public.agent_runs r
   where r.tenant_id = p_tenant and r.created_at >= p_since
     and (p_employee is null or r.employee_id = p_employee)
     and (p_agent_prefix is null or starts_with(r.agent, p_agent_prefix));
  return v;
end $$;
revoke all on function public.tenant_credits_used(uuid, timestamptz, text, text) from public, anon;
grant execute on function public.tenant_credits_used(uuid, timestamptz, text, text) to authenticated;

-- Kuota riset otomatis bulan ini dalam kredit (budget rupiah di tenant_config.research dikonversi dengan tarif teks).
create or replace function public.tenant_research_budget(p_tenant uuid)
returns table (budget_credits numeric, used_credits numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  m timestamptz := date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  k record;
  b numeric;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  select * into k from app.credit_rates();
  select coalesce((c.research ->> 'monthly_budget_idr')::numeric, 0) into b
    from public.tenant_config c where c.tenant_id = p_tenant;
  return query
    select round(coalesce(b, 0) * k.text_markup / nullif(k.price_idr, 0)),
           public.tenant_credits_used(p_tenant, m, null, 'research:');
end $$;
revoke all on function public.tenant_research_budget(uuid) from public, anon;
grant execute on function public.tenant_research_budget(uuid) to authenticated;
