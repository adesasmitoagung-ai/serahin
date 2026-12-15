-- Studio: Model AI (wajah buatan untuk karakter). Aditif dan idempoten.
-- * media_library menerima jenis 'model' (kandidat wajah dari AI atau foto model yang diunggah).
-- * studio_characters.photo_id: wajah karakter, wajib aset milik tenant yang sama (dicek trigger).
-- * RPC model_generate: minta 1–4 kandidat wajah (tanpa atau dengan foto acuan untuk variasi angle).
--   Gerbang katalog fitur studio.model_ai (bawaan "segera" = mati kecuali dinyalakan per tenant).
--   Memakai job library_image yang sudah ada; klien tetap tidak bisa membuat job itu langsung.

-- ---------------------------------------------------------------- jenis aset 'model'
alter table public.media_library drop constraint if exists media_library_kind_check;
alter table public.media_library add constraint media_library_kind_check
  check (kind in ('foto','sampul','produk','logo','referensi','lainnya','model'));

-- ---------------------------------------------------------------- wajah karakter
alter table public.studio_characters
  add column if not exists photo_id uuid references public.media_library(id) on delete set null;

create or replace function app.guard_character_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.photo_id is not null and not exists (
    select 1 from public.media_library m where m.id = new.photo_id and m.tenant_id = new.tenant_id) then
    raise exception 'Foto wajah harus dari Perpustakaan aset workspace ini.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists studio_characters_photo_guard on public.studio_characters;
create trigger studio_characters_photo_guard before insert or update of photo_id, tenant_id on public.studio_characters
  for each row execute function app.guard_character_photo();

-- ---------------------------------------------------------------- RPC: minta kandidat wajah
create or replace function public.model_generate(p_tenant uuid, p_prompt text, p_refs uuid[] default '{}',
                                                 p_count int default 4, p_character uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := coalesce(cardinality(p_refs), 0);
  v_refs uuid[] := '{}';
  v_quota int;
  v_used numeric;
  v_open int;
  v_id uuid;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  if not app.feature_on(p_tenant, 'studio.model_ai', 'segera') then
    raise exception 'Fitur Model AI belum tersedia untuk workspace Anda.' using errcode = '42501';
  end if;
  if not app.has_role(p_tenant, array['owner','admin']) then
    raise exception 'Hanya pemilik atau admin yang bisa membuat model AI.' using errcode = '42501';
  end if;
  if v_n > 4 then raise exception 'Maksimal 4 foto acuan.' using errcode = '22023'; end if;
  if p_prompt is null or length(btrim(p_prompt)) < 3 or length(p_prompt) > 1000 then
    raise exception 'Tulis gambaran model (3–1000 karakter).' using errcode = '22023';
  end if;
  if p_count is null or p_count < 1 or p_count > 4 then raise exception 'Jumlah kandidat 1 sampai 4.' using errcode = '22023'; end if;
  if p_character is not null and not exists (select 1 from public.studio_characters c
                                             where c.id = p_character and c.tenant_id = p_tenant) then
    raise exception 'Karakter tidak ditemukan di workspace ini.' using errcode = '22023';
  end if;
  if v_n > 0 then
    v_refs := array(select m.id from unnest(p_refs) with ordinality as x(id, ord)
                    join public.media_library m on m.id = x.id and m.tenant_id = p_tenant order by x.ord);
    if cardinality(v_refs) <> v_n then
      raise exception 'Foto acuan tidak ditemukan di Perpustakaan aset workspace ini.' using errcode = '22023';
    end if;
  end if;
  select s.quota, s.used into v_quota, v_used from public.tenant_credit_status(p_tenant) s;
  if v_quota is not null and v_used >= v_quota then
    raise exception 'Kuota kredit bulan ini habis. Hubungi tim serahin untuk menambah kuota.' using errcode = 'P0001';
  end if;
  select count(*) into v_open from public.jobs j
   where j.tenant_id = p_tenant and j.kind = 'library_image' and j.status in ('queued','running');
  if v_open >= 3 then
    raise exception 'Masih ada 3 permintaan gambar yang sedang dibuat. Tunggu sampai selesai.' using errcode = 'P0001';
  end if;
  insert into public.jobs (tenant_id, kind, payload)
  values (p_tenant, 'library_image', jsonb_build_object('refs', to_jsonb(v_refs), 'prompt', btrim(p_prompt), 'aspect', '4:5',
                                                        'kind', 'model', 'count', p_count, 'character_id', p_character,
                                                        'created_by', auth.uid()))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.model_generate(uuid, text, uuid[], int, uuid) from public, anon;
grant execute on function public.model_generate(uuid, text, uuid[], int, uuid) to authenticated;
