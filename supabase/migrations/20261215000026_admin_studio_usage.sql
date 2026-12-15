-- Pusat Kendali: pemakaian Studio Video per tenant bulan ini (khusus super-admin, hanya angka).
-- Video dibuat / siap / sedang jalan / butuh izin / gagal, plus kredit suara dan gambar Studio.
-- Tidak mengembalikan naskah, hook, atau isi KB tenant. Aditif dan idempoten.

create or replace function public.admin_studio_usage()
returns table (tenant_id uuid, videos_month int, ready_month int, in_progress int, waiting_permission int,
               failed int, credits_voice numeric, credits_image numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  m timestamptz := date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  k record;
begin
  perform app.assert_platform_admin();
  select * into k from app.credit_rates();
  return query
    with items as (
      select ci.tenant_id, ci.status, ci.created_at from public.content_items ci where ci.format = 'video_scenes'
    ), runs as (
      select r.tenant_id, r.agent,
             app.run_credits(r.agent, r.ok, r.cost_idr, k.price_idr, k.text_markup, k.per_image, k.per_video) as cr
      from public.agent_runs r
      left join public.jobs j on j.id = r.job_id
      left join public.content_items ci on ci.id = (case when j.payload->>'item_id' ~ '^[0-9a-f-]{36}$'
                                                         then (j.payload->>'item_id')::uuid end)
      where r.created_at >= m
        and (r.agent = 'voice_render' or (r.agent = 'image_render' and ci.format = 'video_scenes'))
    )
    select t.id,
           (select count(*)::int from items i where i.tenant_id = t.id and i.created_at >= m),
           (select count(*)::int from items i where i.tenant_id = t.id and i.created_at >= m
              and i.status in ('ready', 'scheduled', 'published')),
           (select count(*)::int from items i where i.tenant_id = t.id
              and i.status in ('idea', 'pilih_angle', 'scripting', 'qc', 'pending_approval', 'approved', 'producing')),
           (select count(*)::int from items i where i.tenant_id = t.id and i.status = 'butuh_izin'),
           (select count(*)::int from items i where i.tenant_id = t.id and i.status = 'failed' and i.created_at >= m),
           coalesce((select sum(x.cr) from runs x where x.tenant_id = t.id and x.agent = 'voice_render'), 0),
           coalesce((select sum(x.cr) from runs x where x.tenant_id = t.id and x.agent = 'image_render'), 0)
    from public.tenants t
    order by 2 desc, t.created_at;
end $$;
revoke all on function public.admin_studio_usage() from public, anon;
grant execute on function public.admin_studio_usage() to authenticated;
