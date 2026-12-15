-- Studio: Gambar dari referensi (F2). Aditif dan idempoten.
-- Klien memilih 1–4 foto dari Perpustakaan aset sebagai referensi + arahan; worker membuat gambar baru
-- lewat generator gambar dan menyimpannya kembali ke Perpustakaan aset (source = 'ai').
-- * Gerbang katalog fitur: studio.gambar_referensi (bawaan "segera" = mati kecuali dinyalakan per tenant).
-- * Job library_image hanya lewat RPC library_generate (klien tidak bisa membuat job berbayar langsung).
-- * Worker boleh menambah baris media_library hanya untuk tenant job itu dan hanya source 'ai'.

-- ---------------------------------------------------------------- worker menulis hasil AI
grant insert on public.media_library to agent_runtime;
drop policy if exists media_library_agent_ins on public.media_library;
create policy media_library_agent_ins on public.media_library for insert to agent_runtime
  with check (tenant_id = app.current_tenant() and source = 'ai');

-- ---------------------------------------------------------------- pengaman job berbayar
create or replace function app.guard_job_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.kind in ('studio_angles','write_scenes','render_scene','compose_video','reference_analyze','library_image') then
    raise exception 'Job Studio hanya bisa dibuat lewat Studio.' using errcode = '42501';
  end if;
  if new.kind in ('produce','render_visuals','sample_video')
     and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya owner, admin, atau approver yang bisa memulai produksi.' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- RPC: minta gambar dari referensi
create or replace function public.library_generate(p_tenant uuid, p_refs uuid[], p_prompt text, p_aspect text,
                                                   p_kind text default 'foto', p_count int default 1)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := coalesce(cardinality(p_refs), 0);
  v_refs uuid[];
  v_quota int;
  v_used numeric;
  v_open int;
  v_id uuid;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  if not app.feature_on(p_tenant, 'studio.gambar_referensi', 'segera') then
    raise exception 'Fitur Gambar dari referensi belum tersedia untuk workspace Anda.' using errcode = '42501';
  end if;
  if v_n < 1 or v_n > 4 then raise exception 'Pilih 1 sampai 4 foto referensi.' using errcode = '22023'; end if;
  if p_prompt is null or length(btrim(p_prompt)) < 3 or length(p_prompt) > 1000 then
    raise exception 'Tulis arahan gambar (3–1000 karakter).' using errcode = '22023';
  end if;
  if p_aspect is null or p_aspect not in ('1:1','4:5','9:16','16:9') then
    raise exception 'Rasio tidak dikenal.' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('foto','sampul','produk','logo','referensi','lainnya') then
    raise exception 'Jenis aset tidak dikenal.' using errcode = '22023';
  end if;
  if p_count is null or p_count < 1 or p_count > 4 then raise exception 'Jumlah gambar 1 sampai 4.' using errcode = '22023'; end if;
  -- Referensi wajib milik tenant ini; urutan pilihan dipertahankan.
  v_refs := array(select m.id from unnest(p_refs) with ordinality as x(id, ord)
                  join public.media_library m on m.id = x.id and m.tenant_id = p_tenant order by x.ord);
  if cardinality(v_refs) <> v_n then
    raise exception 'Foto referensi tidak ditemukan di Perpustakaan aset workspace ini.' using errcode = '22023';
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
  values (p_tenant, 'library_image', jsonb_build_object('refs', to_jsonb(v_refs), 'prompt', btrim(p_prompt), 'aspect', p_aspect,
                                                        'kind', p_kind, 'count', p_count, 'created_by', auth.uid()))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.library_generate(uuid, uuid[], text, text, text, int) from public, anon;
grant execute on function public.library_generate(uuid, uuid[], text, text, text, int) to authenticated;
