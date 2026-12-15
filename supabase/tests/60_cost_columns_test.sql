-- Biaya provider tersembunyi dari anggota tenant; kredit tetap terbaca lewat RPC.
\set ON_ERROR_STOP on
select id as ta from public.tenants where slug = 'tenant-a' \gset
insert into public.research_cache (tenant_id, source, query_key, items, item_count, cost_usd)
  values (:'ta', 'tiktok', 'tes-biaya', '[]'::jsonb, 0, 0.5);

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ declare ta uuid := (select id from public.tenants where slug = 'tenant-a'); n int; c numeric; s record; begin
  begin perform cost_idr from public.agent_runs limit 1; raise exception 'FAIL: anggota membaca agent_runs.cost_idr';
  exception when insufficient_privilege then null; end;
  begin perform cost_usd from public.agent_runs limit 1; raise exception 'FAIL: anggota membaca agent_runs.cost_usd';
  exception when insufficient_privilege then null; end;
  begin perform model, input_tokens from public.agent_runs limit 1; raise exception 'FAIL: anggota membaca model/token';
  exception when insufficient_privilege then null; end;
  begin perform * from public.agent_runs limit 1; raise exception 'FAIL: select * agent_runs lolos';
  exception when insufficient_privilege then null; end;
  begin perform cost_usd from public.research_cache limit 1; raise exception 'FAIL: anggota membaca research_cache.cost_usd';
  exception when insufficient_privilege then null; end;
  begin perform monthly_cost_cap_idr from public.tenant_limits limit 1; raise exception 'FAIL: anggota membaca batas biaya';
  exception when insufficient_privilege then null; end;

  select count(*) into n from public.agent_runs where tenant_id = ta and ok;
  if n < 1 then raise exception 'FAIL: kolom aman agent_runs tidak terbaca'; end if;
  select count(*) into n from public.research_cache where tenant_id = ta;
  if n < 1 then raise exception 'FAIL: kolom aman research_cache tidak terbaca'; end if;

  select * into s from public.tenant_credit_status(ta);
  c := public.tenant_credits_used(ta, date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta');
  if c <> s.used then raise exception 'FAIL: tenant_credits_used % <> tenant_credit_status %', c, s.used; end if;
  if public.tenant_credits_used(ta, now() - interval '30 days', 'dimas') <= 0 then raise exception 'FAIL: kredit per karyawan'; end if;
  if public.tenant_credits_used(ta, now() - interval '30 days', 'tidak-ada') <> 0 then raise exception 'FAIL: filter karyawan'; end if;
  perform * from public.tenant_research_budget(ta);
  raise notice 'PASS: biaya provider tersembunyi, kredit terbaca lewat RPC';
end $$;

-- Bukan anggota: RPC kredit ditolak.
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
do $$ declare ta uuid; begin
  reset role; select id into ta from public.tenants where slug = 'tenant-a'; set role authenticated;
  perform set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
  begin perform public.tenant_credits_used(ta, now() - interval '30 days'); raise exception 'FAIL: bukan anggota membaca kredit';
  exception when insufficient_privilege then null; end;
  begin perform * from public.tenant_research_budget(ta); raise exception 'FAIL: bukan anggota membaca kuota riset';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: bukan anggota ditolak dari RPC kredit';
end $$;
reset role;
