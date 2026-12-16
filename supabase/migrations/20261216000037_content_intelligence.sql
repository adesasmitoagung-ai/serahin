-- Content Intelligence (paket konten video): master data + paket + perbaikan Studio untuk tenant tanpa "Info produk".
-- Aditif dan idempoten.
--
-- 1) public.content_masters  : tujuan, funnel, angle, persona, format, tipe hook, platform. tenant_id kosong = templat
--                               platform (semua tenant membaca); baris tenant menimpa templat dengan kind+key yang sama.
--                               Tidak ada daftar master yang ditanam di kode: semuanya baris di tabel ini.
-- 2) public.content_packages : paket konten (strategi, 3 konsep, 5 hook, naskah, storyboard, prompt visual, voice-over,
--                               paket sosmed) dan variasinya (parent_id). Status library: antri → dibuat → draf →
--                               disetujui → produksi → tayang → arsip; gagal bila AI gagal. Angka performa diisi manual.
-- 3) Job content_package / content_discover hanya lewat RPC (klien tidak bisa membuat job berbayar langsung).
-- 4) Studio: tenant tanpa dokumen "Info produk" (mis. penerbit buku) tetap bisa membuat video dari dokumen siap lain.
-- 5) Gerbang fitur ide_konten (bawaan beta), dinyalakan untuk Fight For It; data awal angle/persona Fight For It.

-- ---------------------------------------------------------------- master data
create table if not exists public.content_masters (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,   -- null = templat platform
  kind text not null check (kind in ('objective','funnel','angle','persona','format','hook_type','platform')),
  key text not null check (key ~ '^[a-z0-9][a-z0-9_-]{0,40}$'),
  label text not null check (length(btrim(label)) between 1 and 120),
  data jsonb not null default '{}'::jsonb,
  sort int not null default 0,
  active boolean not null default true,
  source text not null default 'custom' check (source in ('seed','custom','ai_discovered')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists content_masters_tenant_key on public.content_masters (tenant_id, kind, key) where tenant_id is not null;
create unique index if not exists content_masters_platform_key on public.content_masters (kind, key) where tenant_id is null;
create index if not exists content_masters_tenant_idx on public.content_masters (tenant_id, kind) where active;

alter table public.content_masters enable row level security;
grant select, insert, update, delete on public.content_masters to authenticated;
grant select, insert, update on public.content_masters to agent_runtime;
drop policy if exists content_masters_m_sel on public.content_masters;
create policy content_masters_m_sel on public.content_masters for select to authenticated
  using (tenant_id is null or app.is_member(tenant_id));
-- Templat platform hanya lewat migrasi; tenant (owner/admin) mengubah barisnya sendiri.
drop policy if exists content_masters_a_ins on public.content_masters;
create policy content_masters_a_ins on public.content_masters for insert to authenticated
  with check (tenant_id is not null and app.has_role(tenant_id, array['owner','admin']));
drop policy if exists content_masters_a_upd on public.content_masters;
create policy content_masters_a_upd on public.content_masters for update to authenticated
  using (tenant_id is not null and app.has_role(tenant_id, array['owner','admin']))
  with check (tenant_id is not null and app.has_role(tenant_id, array['owner','admin']));
drop policy if exists content_masters_a_del on public.content_masters;
create policy content_masters_a_del on public.content_masters for delete to authenticated
  using (tenant_id is not null and app.has_role(tenant_id, array['owner','admin']));
-- Worker membaca templat + milik tenant job; hanya menulis temuan AI untuk tenant job itu.
drop policy if exists content_masters_agent_sel on public.content_masters;
create policy content_masters_agent_sel on public.content_masters for select to agent_runtime
  using (tenant_id is null or tenant_id = app.current_tenant());
drop policy if exists content_masters_agent_ins on public.content_masters;
create policy content_masters_agent_ins on public.content_masters for insert to agent_runtime
  with check (tenant_id = app.current_tenant() and source = 'ai_discovered');
drop policy if exists content_masters_agent_upd on public.content_masters;
create policy content_masters_agent_upd on public.content_masters for update to agent_runtime
  using (tenant_id = app.current_tenant() and source = 'ai_discovered')
  with check (tenant_id = app.current_tenant() and source = 'ai_discovered');
drop trigger if exists content_masters_touch on public.content_masters;
create trigger content_masters_touch before update on public.content_masters
  for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------- paket konten
create table if not exists public.content_packages (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  parent_id uuid references public.content_packages(id) on delete set null,
  mode text not null default 'guided' check (mode in ('guided','discovery','variation')),
  status text not null default 'antri' check (status in ('antri','dibuat','draf','disetujui','produksi','tayang','arsip','gagal')),
  title text check (title is null or length(title) <= 200),
  objective_key text, funnel text check (funnel is null or funnel in ('tofu','mofu','bofu')),
  angle_key text, persona_key text, format_key text, hook_type text,
  platform text, duration int check (duration is null or duration in (15, 30, 45, 60)),
  inputs jsonb not null default '{}'::jsonb,     -- pilihan generator + arahan variasi
  output jsonb,                                  -- paket hasil AI (tervalidasi skema di worker)
  qc jsonb,                                      -- cek fakta/kutipan sederhana
  favorite boolean not null default false,
  performance jsonb not null default '{}'::jsonb, -- angka manual: views, likes, comments, shares, saves, klik, catatan
  error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists content_packages_tenant_idx on public.content_packages (tenant_id, created_at desc);
create index if not exists content_packages_filter_idx on public.content_packages (tenant_id, status, funnel, angle_key, persona_key);

alter table public.content_packages enable row level security;
grant select, update on public.content_packages to authenticated;
grant select, update on public.content_packages to agent_runtime;
drop policy if exists content_packages_m_sel on public.content_packages;
create policy content_packages_m_sel on public.content_packages for select to authenticated using (app.is_member(tenant_id));
drop policy if exists content_packages_m_upd on public.content_packages;
create policy content_packages_m_upd on public.content_packages for update to authenticated
  using (app.is_member(tenant_id)) with check (app.is_member(tenant_id));
drop policy if exists content_packages_agent on public.content_packages;
create policy content_packages_agent on public.content_packages for all to agent_runtime
  using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant());
drop trigger if exists content_packages_touch on public.content_packages;
create trigger content_packages_touch before update on public.content_packages
  for each row execute function app.touch_updated_at();

-- Klien hanya mengubah status library, favorit, dan angka performa. Isi hasil AI dan pilihan generator tetap.
create or replace function app.guard_content_package() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if new.output is distinct from old.output or new.inputs is distinct from old.inputs or new.qc is distinct from old.qc
       or new.tenant_id <> old.tenant_id or new.parent_id is distinct from old.parent_id or new.mode <> old.mode
       or new.objective_key is distinct from old.objective_key or new.funnel is distinct from old.funnel
       or new.angle_key is distinct from old.angle_key or new.persona_key is distinct from old.persona_key
       or new.format_key is distinct from old.format_key or new.hook_type is distinct from old.hook_type
       or new.platform is distinct from old.platform or new.duration is distinct from old.duration
       or new.error is distinct from old.error or new.created_by is distinct from old.created_by then
      raise exception 'Isi paket dibuat oleh AI dan tidak bisa diubah langsung.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status then
      if old.status in ('antri','dibuat','gagal') or new.status in ('antri','dibuat','gagal') then
        raise exception 'Status paket ini belum bisa diubah.' using errcode = '42501';
      end if;
      if new.status in ('disetujui','produksi','tayang') and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
        raise exception 'Hanya owner, admin, atau approver yang bisa menyetujui paket.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists content_packages_guard on public.content_packages;
create trigger content_packages_guard before update on public.content_packages
  for each row execute function app.guard_content_package();

-- ---------------------------------------------------------------- pengaman job berbayar (sama dengan 031 + 2 job baru)
create or replace function app.guard_job_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.kind in ('studio_angles','write_scenes','render_scene','compose_video','reference_analyze','library_image',
                  'content_package','content_discover') then
    raise exception 'Job Studio hanya bisa dibuat lewat Studio.' using errcode = '42501';
  end if;
  if new.kind in ('produce','render_visuals','sample_video')
     and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya owner, admin, atau approver yang bisa memulai produksi.' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- syarat bersama sebelum minta AI
create or replace function app.content_ai_ready(p_tenant uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_quota int; v_used numeric; v_open int;
begin
  if not app.is_member(p_tenant) then raise exception 'Bukan anggota workspace ini.' using errcode = '42501'; end if;
  if not app.feature_on(p_tenant, 'ide_konten', 'beta') then
    raise exception 'Fitur Ide konten AI belum tersedia untuk workspace Anda.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.kb_documents d where d.tenant_id = p_tenant and d.status = 'ready') then
    raise exception 'Isi minimal satu dokumen di Info bisnis & dokumen dulu.' using errcode = 'P0001';
  end if;
  select s.quota, s.used into v_quota, v_used from public.tenant_credit_status(p_tenant) s;
  if v_quota is not null and v_used >= v_quota then
    raise exception 'Kuota kredit bulan ini habis. Hubungi tim serahin untuk menambah kuota.' using errcode = 'P0001';
  end if;
  select count(*) into v_open from public.content_packages p where p.tenant_id = p_tenant and p.status = 'antri';
  if v_open >= 3 then
    raise exception 'Masih ada 3 paket yang sedang dibuat. Tunggu sampai selesai.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function app.content_ai_ready(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- RPC: buat paket (guided / variasi)
create or replace function public.content_package_request(p_tenant uuid, p_inputs jsonb, p_parent uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_dur int := nullif(p_inputs->>'duration', '')::int;
  v_funnel text := nullif(p_inputs->>'funnel', '');
  v_note text := nullif(btrim(coalesce(p_inputs->>'note', '')), '');
  v_mode text := 'guided';
begin
  perform app.content_ai_ready(p_tenant);
  if jsonb_typeof(p_inputs) is distinct from 'object' or length(p_inputs::text) > 4000 then
    raise exception 'Pilihan paket tidak valid.' using errcode = '22023';
  end if;
  if v_dur is null or v_dur not in (15, 30, 45, 60) then raise exception 'Durasi harus 15, 30, 45, atau 60 detik.' using errcode = '22023'; end if;
  if v_funnel is not null and v_funnel not in ('tofu','mofu','bofu') then raise exception 'Tahap funnel tidak dikenal.' using errcode = '22023'; end if;
  if v_note is not null and length(v_note) > 500 then raise exception 'Arahan terlalu panjang (maks 500 karakter).' using errcode = '22023'; end if;
  if p_parent is not null then
    if not exists (select 1 from public.content_packages p where p.id = p_parent and p.tenant_id = p_tenant and p.output is not null) then
      raise exception 'Paket asal tidak ditemukan.' using errcode = '22023';
    end if;
    v_mode := 'variation';
  end if;
  insert into public.content_packages (tenant_id, parent_id, mode, status, objective_key, funnel, angle_key, persona_key,
                                       format_key, hook_type, platform, duration, inputs, created_by)
  values (p_tenant, p_parent, v_mode, 'antri', nullif(p_inputs->>'objective', ''), v_funnel, nullif(p_inputs->>'angle', ''),
          nullif(p_inputs->>'persona', ''), nullif(p_inputs->>'format', ''), nullif(p_inputs->>'hook_type', ''),
          nullif(p_inputs->>'platform', ''), v_dur, p_inputs, auth.uid())
  returning id into v_id;
  insert into public.jobs (tenant_id, kind, payload) values (p_tenant, 'content_package', jsonb_build_object('package_id', v_id));
  return v_id;
end $$;
revoke all on function public.content_package_request(uuid, jsonb, uuid) from public, anon;
grant execute on function public.content_package_request(uuid, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------- RPC: temukan ide (mode 2, AI Creative Discovery)
-- Hasilnya disimpan di content_packages (mode discovery, output.ideas) supaya tampil di layar Temukan ide.
create or replace function public.content_discover_request(p_tenant uuid, p_note text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform app.content_ai_ready(p_tenant);
  if p_note is not null and length(p_note) > 500 then raise exception 'Arahan terlalu panjang (maks 500 karakter).' using errcode = '22023'; end if;
  insert into public.content_packages (tenant_id, mode, status, title, inputs, created_by)
  values (p_tenant, 'discovery', 'antri', 'Temukan ide', jsonb_build_object('note', nullif(btrim(coalesce(p_note, '')), '')), auth.uid())
  returning id into v_id;
  insert into public.jobs (tenant_id, kind, payload) values (p_tenant, 'content_discover', jsonb_build_object('package_id', v_id));
  return v_id;
end $$;
revoke all on function public.content_discover_request(uuid, text) from public, anon;
grant execute on function public.content_discover_request(uuid, text) to authenticated;

-- ---------------------------------------------------------------- Studio: dokumen siap apa pun cukup
-- Sama dengan versi 20261215000024, hanya syarat "Info produk" diganti "minimal satu dokumen siap".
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

  if not exists (select 1 from public.kb_documents d where d.tenant_id = p_tenant and d.status = 'ready') then
    raise exception 'Isi minimal satu dokumen di Info bisnis & dokumen dulu.' using errcode = 'P0001';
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

-- ---------------------------------------------------------------- templat platform
insert into public.content_masters (tenant_id, kind, key, label, data, sort, source) values
  (null, 'funnel', 'tofu', 'TOFU, kenal', '{"hint":"Penonton belum kenal produk. Fokus perhatian dan rasa ingin tahu."}', 1, 'seed'),
  (null, 'funnel', 'mofu', 'MOFU, pertimbangan', '{"hint":"Penonton sudah kenal. Fokus bukti, manfaat, dan menjawab keraguan."}', 2, 'seed'),
  (null, 'funnel', 'bofu', 'BOFU, keputusan', '{"hint":"Penonton siap memutuskan. Fokus penawaran, waktu, dan ajakan jelas."}', 3, 'seed'),
  (null, 'hook_type', 'pertanyaan', 'Pertanyaan', '{"hint":"Membuka dengan pertanyaan yang membuat penonton menjawab dalam hati."}', 1, 'seed'),
  (null, 'hook_type', 'masalah', 'Masalah yang dirasakan', '{"hint":"Menyebut masalah nyata penonton di detik pertama."}', 2, 'seed'),
  (null, 'hook_type', 'penasaran', 'Rasa penasaran', '{"hint":"Menahan satu informasi supaya penonton menunggu."}', 3, 'seed'),
  (null, 'hook_type', 'kontras', 'Pandangan berbeda', '{"hint":"Menantang anggapan umum, tanpa klaim berlebihan."}', 4, 'seed'),
  (null, 'hook_type', 'cerita', 'Awal cerita', '{"hint":"Membuka dengan satu momen cerita."}', 5, 'seed'),
  (null, 'hook_type', 'fakta', 'Fakta dari sumber', '{"hint":"Fakta atau angka yang ada di dokumen, bukan karangan."}', 6, 'seed'),
  (null, 'hook_type', 'pov', 'POV penonton', '{"hint":"Menempatkan penonton di situasi yang ia kenal."}', 7, 'seed'),
  (null, 'hook_type', 'urgensi', 'Waktu dan kesempatan', '{"hint":"Tanggal, batas waktu, atau kuota nyata."}', 8, 'seed'),
  (null, 'hook_type', 'ajakan', 'Ajakan langsung', '{"hint":"Langsung mengajak penonton melakukan sesuatu."}', 9, 'seed'),
  (null, 'hook_type', 'bukti', 'Bukti sosial', '{"hint":"Siapa yang sudah memakai atau merekomendasikan, hanya dari sumber."}', 10, 'seed'),
  (null, 'platform', 'reels', 'Instagram Reels', '{"ratio":"9:16"}', 1, 'seed'),
  (null, 'platform', 'tiktok', 'TikTok', '{"ratio":"9:16"}', 2, 'seed'),
  (null, 'platform', 'shorts', 'YouTube Shorts', '{"ratio":"9:16"}', 3, 'seed'),
  (null, 'format', 'talking-head', 'Talking head', '{"hint":"Bicara langsung ke kamera"}', 1, 'seed'),
  (null, 'format', 'vo-broll', 'Voice-over dan b-roll', '{"hint":"Suara di atas potongan gambar"}', 2, 'seed'),
  (null, 'format', 'teks-layar', 'Teks di layar', '{"hint":"Tanpa suara bicara"}', 3, 'seed'),
  (null, 'format', 'pov', 'POV', '{"hint":"Dari sudut pandang penonton"}', 4, 'seed'),
  (null, 'format', 'unboxing', 'Unboxing', '{"hint":"Buka paket dan lihat fisik produk"}', 5, 'seed'),
  (null, 'format', 'kutipan', 'Baca kutipan', '{"hint":"Hanya kutipan yang ada di dokumen"}', 6, 'seed'),
  (null, 'format', 'balik-layar', 'Di balik layar', '{"hint":"Proses dan persiapan"}', 7, 'seed'),
  (null, 'format', 'hitung-mundur', 'Hitung mundur', '{"hint":"Menuju tanggal penting"}', 8, 'seed'),
  (null, 'format', 'slide', 'Slide video', '{"hint":"Poin bergantian"}', 9, 'seed'),
  (null, 'format', 'wawancara', 'Wawancara singkat', '{"hint":"Tanya jawab cepat"}', 10, 'seed'),
  (null, 'format', 'balas-komentar', 'Balas komentar', '{"hint":"Video menjawab pertanyaan penonton"}', 11, 'seed'),
  (null, 'format', 'montase', 'Montase event', '{"hint":"Rangkuman acara"}', 12, 'seed')
on conflict do nothing;

-- ---------------------------------------------------------------- Fight For It: tujuan, angle, persona, fitur
do $$
declare t uuid := (select id from public.tenants where slug = 'fight-for-it');
begin
  if t is null then return; end if;
  insert into public.content_masters (tenant_id, kind, key, label, data, sort, source) values
    (t, 'objective', 'kenal', 'Kenalkan buku', '{"hint":"Orang tahu buku ini ada","funnel":"tofu"}', 1, 'seed'),
    (t, 'objective', 'tertarik', 'Bangun rasa ingin tahu', '{"hint":"Orang ingin tahu isinya","funnel":"tofu"}', 2, 'seed'),
    (t, 'objective', 'launch', 'Ajak datang ke launch', '{"hint":"Acara launching buku","funnel":"bofu"}', 3, 'seed'),
    (t, 'objective', 'beli', 'Dorong pembelian', '{"hint":"Harga promo","funnel":"bofu"}', 4, 'seed'),
    (t, 'objective', 'bukti', 'Tunjukkan bukti sosial', '{"hint":"Testimoni yang ada di buku","funnel":"mofu"}', 5, 'seed'),
    (t, 'objective', 'edukasi', 'Bahas tema buku', '{"hint":"Nilai dan pelajaran","funnel":"mofu"}', 6, 'seed'),
    (t, 'objective', 'interaksi', 'Ajak interaksi', '{"hint":"Komentar, simpan, bagikan","funnel":"mofu"}', 7, 'seed'),
    (t, 'objective', 'ingatkan', 'Ingatkan yang ragu', '{"hint":"Penonton yang sudah kenal","funnel":"bofu"}', 8, 'seed'),
    (t, 'angle', 'a01-berjuang', 'Kenapa harus berjuang', '{"category":"Emosional","funnel":"tofu","trigger":"harapan","personas":["p06-semangat"],"hook":"Apa satu hal yang masih kamu perjuangkan tahun ini?"}', 1, 'seed'),
    (t, 'angle', 'a02-resolusi', 'Resolusi 2027', '{"category":"Momen musiman","funnel":"tofu","trigger":"awal baru","personas":["p09-resolusi"],"hook":"Sebelum menulis resolusi 2027, jawab satu pertanyaan ini."}', 2, 'seed'),
    (t, 'angle', 'a03-hadiah', 'Hadiah akhir tahun', '{"category":"Momen musiman","funnel":"mofu","trigger":"rasa terima kasih","personas":["p08-hadiah"],"hook":"Siapa orang yang paling berjasa buatmu tahun ini?"}', 3, 'seed'),
    (t, 'angle', 'a04-endorsement', 'Endorsement eksekutif keuangan', '{"category":"Bukti sosial","funnel":"mofu","trigger":"kepercayaan","personas":["p01-keuangan","p02-eksekutif"],"hook":"Para pemimpin di dunia keuangan menulis testimoni untuk buku ini.","note":"Hanya testimoni yang ada di buku, dikutip apa adanya."}', 4, 'seed'),
    (t, 'angle', 'a05-launch', 'Undangan launch', '{"category":"Event launch","funnel":"bofu","trigger":"kebersamaan","personas":["p10-pengikut"],"hook":"Tanggal dan tempat launching dari data launch."}', 5, 'seed'),
    (t, 'angle', 'a06-promo', 'Harga promo', '{"category":"Penawaran","funnel":"bofu","trigger":"kesempatan","personas":["p05-pengembangan"],"hook":"Harga normal dan promo dari data penawaran."}', 6, 'seed'),
    (t, 'angle', 'a07-perempuan', 'Perempuan di dunia keuangan', '{"category":"Cerita penulis","funnel":"tofu","trigger":"identifikasi diri","personas":["p03-perempuan"],"hook":"Bertahan di industri yang keras, apa yang kamu pegang?","needs_check":true,"note":"Perlu dicek ke penulis sebelum dipakai."}', 7, 'seed'),
    (t, 'angle', 'a08-komentar', 'Balas komentar', '{"category":"Interaksi","funnel":"mofu","trigger":"didengar","personas":[],"hook":"Ada yang tanya, bukunya bisa dibeli di mana?"}', 8, 'seed'),
    (t, 'persona', 'p01-keuangan', 'Profesional muda keuangan', '{"pain":"Karier jalan, arah hidup terasa kabur","want":"Panutan dari orang yang sudah sampai"}', 1, 'seed'),
    (t, 'persona', 'p02-eksekutif', 'Pemimpin dan eksekutif', '{"pain":"Jarang punya waktu untuk merenung","want":"Bacaan reflektif yang singkat"}', 2, 'seed'),
    (t, 'persona', 'p03-perempuan', 'Perempuan bekerja', '{"pain":"Membagi peran di kantor dan rumah","want":"Kisah perempuan yang bertahan","needs_check":true}', 3, 'seed'),
    (t, 'persona', 'p04-lulusan', 'Mahasiswa dan lulusan baru', '{"pain":"Bingung mulai dari mana","want":"Arah dan semangat memulai"}', 4, 'seed'),
    (t, 'persona', 'p05-pengembangan', 'Pembaca pengembangan diri', '{"pain":"Bosan dengan buku yang mirip","want":"Buku baru yang jujur"}', 5, 'seed'),
    (t, 'persona', 'p06-semangat', 'Pencari semangat baru', '{"pain":"Baru melewati masa sulit","want":"Alasan untuk bangkit"}', 6, 'seed'),
    (t, 'persona', 'p07-komunitas', 'Komunitas dan organisasi', '{"pain":"Butuh bahan diskusi bersama","want":"Buku untuk dibaca bareng"}', 7, 'seed'),
    (t, 'persona', 'p08-hadiah', 'Pemberi hadiah', '{"pain":"Sulit cari hadiah yang bermakna","want":"Hadiah akhir tahun yang berkesan"}', 8, 'seed'),
    (t, 'persona', 'p09-resolusi', 'Penyusun resolusi', '{"pain":"Resolusi lama sering berhenti di jalan","want":"Awal 2027 yang lebih terarah"}', 9, 'seed'),
    (t, 'persona', 'p10-pengikut', 'Pengikut penulis', '{"pain":"Ingin mendukung karya penulis","want":"Datang ke launch dan punya bukunya"}', 10, 'seed')
  on conflict do nothing;
  insert into public.tenant_features (tenant_id, key, enabled) values (t, 'ide_konten', true)
  on conflict (tenant_id, key) do nothing;
end $$;
