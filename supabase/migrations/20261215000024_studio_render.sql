-- Studio Video, Fase 1 (PR 4): render mode hemat (gambar per scene + suara narator + penyusunan ffmpeg).
--
-- 1) Key platform Google Cloud Text-to-Speech (diisi super-admin di Pusat Kendali; tenant tidak pernah melihat).
-- 2) Pengaturan: suara narator default (STUDIO_TTS_VOICE) dan tarif kredit suara per scene (CREDIT_PER_VOICE, 5).
--    Kredit video hemat per scene = 1 gambar (CREDIT_PER_IMAGE 30) + 1 suara (5) = 35; 30 detik = 4 scene = 140.
-- 3) app.claim_jobs(limit, skip[]): fungsi server biasa tidak mengambil job berat (compose_video, butuh ffmpeg);
--    hanya fungsi worker yang membawa ffmpeg yang mengambilnya.
-- 4) Durasi video 60 detik (8 scene) di studio_submit.
-- Aditif dan idempoten.

insert into app.provider_keys(name, label, purpose) values
  ('GOOGLE_TTS_API_KEY', 'Google Text-to-Speech', 'Suara narator Bahasa Indonesia untuk video Studio (Chirp 3: HD)')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

insert into app.platform_settings(name, label, purpose, category) values
  ('STUDIO_TTS_VOICE', 'Suara narator Studio', 'Suara default video Studio, mis. id-ID-Chirp3-HD-Aoede. Dengarkan contohnya di Integrasi.', 'model')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;
insert into app.platform_settings(name, label, purpose, value, category) values
  ('CREDIT_PER_VOICE', 'Kredit per suara scene', 'Harga tetap per scene suara narator video Studio yang berhasil dibuat.', '5', 'kredit')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose, category = excluded.category;

-- Kredit satu run: suara narator per scene bertarif tetap (dibaca dari pengaturan, default 5).
create or replace function app.run_credits(p_agent text, p_ok boolean, p_cost_idr numeric,
                                           p_price numeric, p_markup numeric, p_image numeric, p_video numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select case
    when not p_ok then 0
    when p_agent = 'image_render' then p_image
    when p_agent = 'video_render' then p_video
    when p_agent = 'voice_render' then coalesce((select s.value::numeric from app.platform_settings s where s.name = 'CREDIT_PER_VOICE'), 5)
    else round(coalesce(p_cost_idr, 0) * p_markup / nullif(p_price, 0), 1)
  end;
$$;
revoke all on function app.run_credits(text, boolean, numeric, numeric, numeric, numeric, numeric) from public, anon, authenticated;

create or replace function app.run_kind(p_agent text) returns text
language sql immutable set search_path = '' as $$
  select case when p_agent = 'image_render' then 'gambar'
              when p_agent in ('video_render', 'voice_render') then 'video'
              when p_agent like 'research:%' or p_agent in ('book_researcher', 'viral_scout') then 'riset'
              else 'teks' end;
$$;

-- ---------------------------------------------------------------- antrean: job berat hanya di fungsi worker
create or replace function app.claim_jobs(p_limit int, p_skip text[])
returns table (id uuid, tenant_id uuid, kind text, payload jsonb, attempts int)
language sql security definer set search_path = '' as $$
  update public.jobs j set status = 'running', locked_at = now(), attempts = j.attempts + 1
  where j.id in (
    select id from public.jobs
    where ((status = 'queued' and run_after <= now())
       or (status = 'running' and locked_at < now() - interval '10 minutes' and attempts < max_attempts))
      and not (kind = any(coalesce(p_skip, '{}')))
    order by run_after
    for update skip locked
    limit p_limit
  )
  returning j.id, j.tenant_id, j.kind, j.payload, j.attempts;
$$;
revoke all on function app.claim_jobs(int, text[]) from public, anon, authenticated;
grant execute on function app.claim_jobs(int, text[]) to agent_runtime;

-- ---------------------------------------------------------------- studio_submit: + durasi 60 detik
create or replace function public.studio_submit(p_tenant uuid, p_goal text, p_mode text, p_kb_scope uuid[],
                                                p_duration int, p_platforms text[], p_character uuid default null,
                                                p_brief text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_scope uuid[];
  v_quota int;
  v_used numeric;
  v_open int;
  v_id uuid;
  v_platforms text[];
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  if p_goal is null or p_goal not in ('jualan','awareness','edukasi','testimoni') then
    raise exception 'Tujuan video tidak dikenal.' using errcode = '22023';
  end if;
  if p_mode is null or p_mode not in ('produk','naskah') then
    raise exception 'Mode ini belum tersedia.' using errcode = '22023';
  end if;
  if p_duration is null or p_duration not in (15, 30, 45, 60) then
    raise exception 'Durasi harus 15, 30, 45, atau 60 detik.' using errcode = '22023';
  end if;
  if p_brief is not null and length(p_brief) > 1000 then
    raise exception 'Arahan terlalu panjang (maks 1000 karakter).' using errcode = '22023';
  end if;
  v_platforms := array(select distinct x from unnest(coalesce(p_platforms, '{}')) x
                       where x in ('tiktok','instagram','facebook','youtube'));
  if cardinality(v_platforms) = 0 then v_platforms := array['tiktok','instagram']; end if;

  if not exists (select 1 from public.kb_documents d
                 where d.tenant_id = p_tenant and d.kind = 'product' and d.status = 'ready') then
    raise exception 'Isi Info produk di Knowledge base dulu.' using errcode = 'P0001';
  end if;
  v_scope := array(select d.id from public.kb_documents d
                   where d.tenant_id = p_tenant and d.status = 'ready' and d.id = any(coalesce(p_kb_scope, '{}')));
  if p_character is not null and not exists (select 1 from public.studio_characters c
                                             where c.id = p_character and c.tenant_id = p_tenant and c.active) then
    raise exception 'Karakter tidak ditemukan.' using errcode = '22023';
  end if;

  select s.quota, s.used into v_quota, v_used from public.tenant_credit_status(p_tenant) s;
  if v_quota is not null and v_used >= v_quota then
    raise exception 'Kuota kredit bulan ini habis. Hubungi tim serahin untuk menambah kuota.' using errcode = 'P0001';
  end if;
  select count(*) into v_open from public.content_items ci
   where ci.tenant_id = p_tenant and ci.format = 'video_scenes' and ci.status in ('idea','scripting','qc');
  if v_open >= 5 then
    raise exception 'Masih ada 5 video yang sedang disiapkan. Tunggu sampai selesai.' using errcode = 'P0001';
  end if;

  insert into public.content_items (tenant_id, plan_date, format, platforms, status, hook, goal, source_mode,
                                    kb_scope, preset, character_id, studio)
  values (p_tenant, (now() at time zone 'Asia/Jakarta')::date, 'video_scenes', v_platforms, 'idea',
          nullif(btrim(coalesce(p_brief, '')), ''), p_goal, p_mode, v_scope, 'hemat', p_character,
          jsonb_build_object('duration', p_duration, 'ratio', '9:16', 'brief', nullif(btrim(coalesce(p_brief, '')), ''),
                             'created_by', auth.uid()))
  returning id into v_id;
  insert into public.jobs (tenant_id, kind, payload) values (p_tenant, 'studio_angles', jsonb_build_object('item_id', v_id));
  return v_id;
end $$;
revoke all on function public.studio_submit(uuid, text, text, uuid[], int, text[], uuid, text) from public, anon;
grant execute on function public.studio_submit(uuid, text, text, uuid[], int, text[], uuid, text) to authenticated;
