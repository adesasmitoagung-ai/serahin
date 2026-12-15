-- Studio Video, Fase 1 (PR 3a): wizard Buat video → angle (Arif) → naskah per scene (Sekar) → QC (Tari).
--
-- 1) content_items.studio (jsonb): durasi, brief, pilihan angle, data scene. Status baru `pilih_angle`.
-- 2) Pencarian KB per dokumen (`app.match_kb_chunks_in`): tetap terkunci ke tenant yang di-scope worker,
--    dipersempit ke dokumen yang dipilih klien. Tenant lain tidak pernah ikut terbaca.
-- 3) RPC Studio (security definer, satu-satunya jalan membuat job Studio dari klien):
--    studio_submit, studio_pick_angle, studio_allow_cost.
-- 4) Pengaman: konten `butuh_izin` (estimasi kredit melebihi batas per video) hanya bisa dilepas owner/admin.
-- 5) pg_trgm untuk cek kemiripan hook (anti-duplikasi) oleh worker.
-- Aditif dan idempoten.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- content_items
alter table public.content_items add column if not exists studio jsonb not null default '{}';
alter table public.content_items drop constraint if exists content_items_status_check;
alter table public.content_items add constraint content_items_status_check
  check (status in ('idea','pilih_angle','scripting','qc','pending_approval','approved','rejected','producing','ready',
                    'scheduled','published','failed','butuh_izin'));
alter table public.content_items drop constraint if exists content_items_goal_check;
alter table public.content_items add constraint content_items_goal_check
  check (goal is null or goal in ('jualan','awareness','edukasi','testimoni'));

-- ---------------------------------------------------------------- KB search dalam dokumen terpilih
create or replace function app.match_kb_chunks_in(p_embedding extensions.vector(1536), p_k int, p_docs uuid[])
returns table (id uuid, document_id uuid, content text, source_ref text, similarity float)
language sql stable set search_path = '' as $$
  select c.id, c.document_id, c.content, c.source_ref,
         1 - (c.embedding operator(extensions.<=>) p_embedding) as similarity
  from public.kb_chunks c
  where c.tenant_id = app.current_tenant() and c.embedding is not null
    and (coalesce(cardinality(p_docs), 0) = 0 or c.document_id = any(p_docs))
  order by c.embedding operator(extensions.<=>) p_embedding
  limit least(greatest(p_k, 1), 20);
$$;
revoke all on function app.match_kb_chunks_in(extensions.vector, int, uuid[]) from public;
grant execute on function app.match_kb_chunks_in(extensions.vector, int, uuid[]) to agent_runtime;

-- Kemiripan hook dengan konten tenant yang sama dalam 60 hari (0..1). Worker saja.
create or replace function app.similar_hook(p_hook text, p_exclude uuid)
returns table (id uuid, hook text, score real)
language sql stable set search_path = '' as $$
  select ci.id, ci.hook, extensions.similarity(lower(ci.hook), lower(p_hook)) as score
  from public.content_items ci
  where ci.tenant_id = app.current_tenant() and ci.id <> p_exclude and ci.hook is not null
    and ci.created_at > now() - interval '60 days' and ci.status not in ('rejected','failed')
  order by 3 desc
  limit 1;
$$;
revoke all on function app.similar_hook(text, uuid) from public;
grant execute on function app.similar_hook(text, uuid) to agent_runtime;

-- ---------------------------------------------------------------- pengaman: butuh_izin
create or replace function app.guard_content_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya owner, admin, atau approver yang bisa menyetujui konten.' using errcode = '42501';
  end if;
  -- Estimasi kredit di atas batas per video: hanya owner/admin yang melepas (worker dan RPC tidak terkena).
  if current_user = 'authenticated' and tg_op = 'UPDATE' and old.status = 'butuh_izin'
     and new.status not in ('butuh_izin','rejected')
     and not app.has_role(new.tenant_id, array['owner','admin']) then
    raise exception 'Hanya owner atau admin yang bisa mengizinkan biaya video ini.' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- RPC: buat video baru
-- Klien memilih tujuan, mode, dokumen KB, durasi, dan karakter. Mode remake/gabungan menyusul (PR 3b).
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
  if p_duration is null or p_duration not in (15, 30, 45) then
    raise exception 'Durasi harus 15, 30, atau 45 detik.' using errcode = '22023';
  end if;
  if p_brief is not null and length(p_brief) > 1000 then
    raise exception 'Arahan terlalu panjang (maks 1000 karakter).' using errcode = '22023';
  end if;
  v_platforms := array(select distinct x from unnest(coalesce(p_platforms, '{}')) x
                       where x in ('tiktok','instagram','facebook','youtube'));
  if cardinality(v_platforms) = 0 then v_platforms := array['tiktok','instagram']; end if;

  -- Info produk minimal: wajib ada dokumen product yang sudah dipelajari.
  if not exists (select 1 from public.kb_documents d
                 where d.tenant_id = p_tenant and d.kind = 'product' and d.status = 'ready') then
    raise exception 'Isi Info produk di Knowledge base dulu.' using errcode = 'P0001';
  end if;
  -- Hanya dokumen milik tenant ini yang siap; selain itu diabaikan.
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
  -- Batas antrean supaya tidak ada pemakaian AI beruntun tanpa sengaja.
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

-- ---------------------------------------------------------------- RPC: pilih angle → Sekar menulis scene
create or replace function public.studio_pick_angle(p_item uuid, p_index int)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  a jsonb;
begin
  select ci.id, ci.tenant_id, ci.status, ci.studio into r from public.content_items ci
   where ci.id = p_item and ci.format = 'video_scenes' for update;
  if r.id is null or not app.is_member(r.tenant_id) then raise exception 'Video tidak ditemukan.' using errcode = '42501'; end if;
  if r.status <> 'pilih_angle' then raise exception 'Angle sudah dipilih.' using errcode = 'P0001'; end if;
  a := r.studio -> 'angles' -> p_index;
  if p_index is null or p_index < 0 or a is null then raise exception 'Angle tidak dikenal.' using errcode = '22023'; end if;
  update public.content_items
     set studio = r.studio || jsonb_build_object('angle', a, 'angle_index', p_index),
         hook = left(coalesce(a ->> 'hook', a ->> 'title'), 300), angle = left(a ->> 'title', 300), status = 'scripting'
   where id = p_item;
  insert into public.jobs (tenant_id, kind, payload) values (r.tenant_id, 'write_scenes', jsonb_build_object('item_id', p_item));
end $$;
revoke all on function public.studio_pick_angle(uuid, int) from public, anon;
grant execute on function public.studio_pick_angle(uuid, int) to authenticated;

-- ---------------------------------------------------------------- RPC: izinkan biaya di atas batas
create or replace function public.studio_allow_cost(p_item uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select ci.id, ci.tenant_id, ci.status into r from public.content_items ci where ci.id = p_item for update;
  if r.id is null or not app.has_role(r.tenant_id, array['owner','admin']) then
    raise exception 'Hanya owner atau admin yang bisa mengizinkan biaya video ini.' using errcode = '42501';
  end if;
  if r.status <> 'butuh_izin' then raise exception 'Video ini tidak menunggu izin biaya.' using errcode = 'P0001'; end if;
  update public.content_items set status = 'pending_approval',
         studio = studio || jsonb_build_object('cost_allowed_by', auth.uid(), 'cost_allowed_at', now())
   where id = p_item;
end $$;
revoke all on function public.studio_allow_cost(uuid) from public, anon;
grant execute on function public.studio_allow_cost(uuid) to authenticated;
