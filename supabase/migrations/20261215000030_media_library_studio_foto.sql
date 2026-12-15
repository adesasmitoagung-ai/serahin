-- Studio: Perpustakaan aset per tenant (F1) + mode "Dari foto yang diunggah" (F3).
-- Aditif dan idempoten. Satu tabel baru (media_library) dengan tenant_id + RLS anggota + kebijakan agent_runtime.
--
-- * media_library: foto, sampul, logo, gambar referensi milik tenant. File ada di bucket privat
--   tenant-files/<tenant_id>/library/...; baris hanya boleh menunjuk ke folder tenant itu sendiri.
-- * content_items.source_mode menerima 'foto' (dan 'model' untuk nanti); gerbang tetap app.guard_studio_mode
--   (katalog fitur studio.foto, bawaan "segera" = mati kecuali dinyalakan per tenant di Pusat Kendali).
-- * assets.provider menerima 'library' (gambar scene diambil dari perpustakaan, tanpa render gambar berbayar).
-- * studio_submit_foto: RPC buat video dari foto; foto wajib milik tenant yang sama.

-- ---------------------------------------------------------------- media_library
create table if not exists public.media_library (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null default 'foto' check (kind in ('foto','sampul','produk','logo','referensi','lainnya')),
  title text not null check (length(btrim(title)) between 1 and 120),
  storage_path text not null,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp')),
  bytes int not null check (bytes > 0 and bytes <= 10485760),
  source text not null default 'upload' check (source in ('upload','ai')),
  meta jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_library_path_in_tenant check (storage_path like tenant_id::text || '/library/%' and storage_path not like '%..%')
);
create index if not exists media_library_tenant_idx on public.media_library (tenant_id, created_at desc);

alter table public.media_library enable row level security;
-- Hak tabel ditulis eksplisit (bawaan Supabase memberi semua hak ke authenticated; lihat migrasi 000028).
revoke all on public.media_library from public, anon, authenticated, agent_runtime;
grant select, insert, update, delete on public.media_library to authenticated;
grant select on public.media_library to agent_runtime;

drop policy if exists media_library_m_sel on public.media_library;
create policy media_library_m_sel on public.media_library for select to authenticated
  using (app.is_member(tenant_id));
-- Anggota tim boleh mengunggah (tidak memakai kredit); hanya file di folder tenant sendiri.
drop policy if exists media_library_m_ins on public.media_library;
create policy media_library_m_ins on public.media_library for insert to authenticated
  with check (app.is_member(tenant_id) and created_by = auth.uid() and source = 'upload');
drop policy if exists media_library_a_upd on public.media_library;
create policy media_library_a_upd on public.media_library for update to authenticated
  using (app.has_role(tenant_id, array['owner','admin']) or created_by = auth.uid())
  with check (app.has_role(tenant_id, array['owner','admin']) or created_by = auth.uid());
drop policy if exists media_library_a_del on public.media_library;
create policy media_library_a_del on public.media_library for delete to authenticated
  using (app.has_role(tenant_id, array['owner','admin']));
drop policy if exists media_library_agent on public.media_library;
create policy media_library_agent on public.media_library for select to agent_runtime
  using (tenant_id = app.current_tenant());

drop trigger if exists media_library_touch on public.media_library;
create trigger media_library_touch before update on public.media_library
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- mode & provider baru
alter table public.content_items drop constraint if exists content_items_source_mode_check;
alter table public.content_items add constraint content_items_source_mode_check
  check (source_mode is null or source_mode in ('produk','remake','gabungan','naskah','foto','model'));

alter table public.assets drop constraint if exists assets_provider_check;
alter table public.assets add constraint assets_provider_check
  check (provider in ('heygen','snapgen','apimart','manual','tts','compose','library'));

-- ---------------------------------------------------------------- RPC: video dari foto
create or replace function public.studio_submit_foto(p_tenant uuid, p_goal text, p_photos uuid[], p_kb_scope uuid[],
                                                     p_duration int, p_platforms text[], p_character uuid default null,
                                                     p_brief text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_scope uuid[];
  v_photos jsonb;
  v_n int;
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
  if p_duration is null or p_duration not in (15, 30, 45, 60) then
    raise exception 'Durasi harus 15, 30, 45, atau 60 detik.' using errcode = '22023';
  end if;
  if p_brief is not null and length(p_brief) > 1000 then
    raise exception 'Arahan terlalu panjang (maks 1000 karakter).' using errcode = '22023';
  end if;
  v_n := coalesce(cardinality(p_photos), 0);
  if v_n < 1 or v_n > 10 then
    raise exception 'Pilih 1 sampai 10 foto.' using errcode = '22023';
  end if;
  -- Foto wajib milik tenant ini; urutan pilihan klien dipertahankan.
  select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'kind', m.kind, 'path', m.storage_path) order by x.ord)
    into v_photos
    from unnest(p_photos) with ordinality as x(id, ord)
    join public.media_library m on m.id = x.id and m.tenant_id = p_tenant;
  if coalesce(jsonb_array_length(v_photos), 0) <> v_n then
    raise exception 'Foto tidak ditemukan di Perpustakaan aset workspace ini.' using errcode = '22023';
  end if;
  v_platforms := array(select distinct x from unnest(coalesce(p_platforms, '{}')) x
                       where x in ('tiktok','instagram','facebook','youtube'));
  if cardinality(v_platforms) = 0 then v_platforms := array['tiktok','instagram']; end if;

  -- Fakta tetap dari knowledge base tenant: minimal satu dokumen siap (info produk, naskah buku, dll).
  if not exists (select 1 from public.kb_documents d where d.tenant_id = p_tenant and d.status = 'ready') then
    raise exception 'Isi Knowledge base dulu (info produk atau naskah).' using errcode = 'P0001';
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

  -- Gerbang katalog fitur (studio.foto) dijalankan trigger content_items_studio_mode saat insert ini.
  insert into public.content_items (tenant_id, plan_date, format, platforms, status, hook, goal, source_mode,
                                    kb_scope, preset, character_id, studio)
  values (p_tenant, (now() at time zone 'Asia/Jakarta')::date, 'video_scenes', v_platforms, 'idea',
          nullif(btrim(coalesce(p_brief, '')), ''), p_goal, 'foto', v_scope, 'hemat', p_character,
          jsonb_build_object('duration', p_duration, 'ratio', '9:16', 'brief', nullif(btrim(coalesce(p_brief, '')), ''),
                             'photos', v_photos, 'created_by', auth.uid()))
  returning id into v_id;
  insert into public.jobs (tenant_id, kind, payload) values (p_tenant, 'studio_angles', jsonb_build_object('item_id', v_id));
  return v_id;
end $$;
revoke all on function public.studio_submit_foto(uuid, text, uuid[], uuid[], int, text[], uuid, text) from public, anon;
grant execute on function public.studio_submit_foto(uuid, text, uuid[], uuid[], int, text[], uuid, text) to authenticated;
