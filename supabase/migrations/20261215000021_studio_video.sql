-- Studio Video, Fase 1 (PR 1): skema dasar, Claim Library per tenant, dan dua pengaman.
--
-- 1) content_items/assets/kb_documents: kolom dan nilai baru untuk video per scene (format `video_scenes`).
-- 2) Tabel baru per tenant: claim_rules (Claim Library), reference_videos (video referensi milik tenant,
--    terpisah dari video_analyses milik admin), studio_characters (karakter untuk mode Remake).
--    Claim Library diisi klien sendiri; tidak ada aturan klaim dari Pusat Kendali.
-- 3) Pengaman:
--    a) Job berbayar: kind Studio baru hanya bisa dibuat lewat RPC (security definer), tidak dari klien langsung;
--       kind render yang sudah ada (produce, render_visuals, sample_video) hanya oleh owner/admin/approver.
--    b) Status konten menjadi `approved` hanya oleh owner/admin/approver.
-- Worker (agent_runtime) dan fungsi security definer tidak terpengaruh trigger pengaman.

-- ---------------------------------------------------------------- content_items
alter table public.content_items drop constraint if exists content_items_format_check;
alter table public.content_items add constraint content_items_format_check
  check (format in ('video_avatar','video_ai','video_quote','video_scenes','carousel','image','story'));

alter table public.content_items drop constraint if exists content_items_status_check;
alter table public.content_items add constraint content_items_status_check
  check (status in ('idea','scripting','qc','pending_approval','approved','rejected','producing','ready',
                    'scheduled','published','failed','butuh_izin'));

-- ---------------------------------------------------------------- reference videos & characters (per tenant)
create table if not exists public.reference_videos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  url text not null check (url ~* '^https?://' and length(url) <= 2000),
  note text,
  status text not null default 'queued' check (status in ('queued','analyzing','done','failed')),
  analysis jsonb,                -- beat, hook, ritme, gaya, transkrip (diisi worker)
  error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists reference_videos_tenant_idx on public.reference_videos (tenant_id, created_at desc);

create table if not exists public.studio_characters (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  description text not null default '' check (length(description) <= 2000),  -- tampilan, usia, gaya, latar
  voice text,                    -- id suara TTS (diisi saat vendor TTS dipilih)
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_characters_tenant_idx on public.studio_characters (tenant_id);

alter table public.content_items
  add column if not exists goal text,
  add column if not exists source_mode text,
  add column if not exists kb_scope uuid[] not null default '{}',
  add column if not exists reference_id uuid references public.reference_videos(id) on delete set null,
  add column if not exists preset text,
  add column if not exists character_id uuid references public.studio_characters(id) on delete set null,
  add column if not exists credit_estimate int,
  add column if not exists qc_score numeric(5,2);
alter table public.content_items drop constraint if exists content_items_source_mode_check;
alter table public.content_items add constraint content_items_source_mode_check
  check (source_mode is null or source_mode in ('produk','remake','gabungan','naskah'));
create index if not exists content_items_reference_idx on public.content_items (reference_id) where reference_id is not null;
create index if not exists content_items_character_idx on public.content_items (character_id) where character_id is not null;

-- ---------------------------------------------------------------- assets: audio + scene
alter table public.assets add column if not exists scene_index int;
alter table public.assets drop constraint if exists assets_kind_check;
alter table public.assets add constraint assets_kind_check
  check (kind in ('video','image','carousel','subtitle','thumbnail','audio'));
alter table public.assets drop constraint if exists assets_provider_check;
alter table public.assets add constraint assets_provider_check
  check (provider in ('heygen','snapgen','apimart','manual','tts','compose'));

-- ---------------------------------------------------------------- kb_documents: template 4 dokumen + info produk
alter table public.kb_documents drop constraint if exists kb_documents_kind_check;
alter table public.kb_documents add constraint kb_documents_kind_check
  check (kind in ('book','faq','bio','other','product','claims','creative','playbook'));

-- ---------------------------------------------------------------- tenant_config: pengaturan Studio milik tenant
-- Tidak memengaruhi tarif atau routing AI, jadi tidak dijaga app.guard_platform_config.
alter table public.tenant_config
  add column if not exists product_category text not null default 'umum',
  add column if not exists claims_whitelist_only boolean not null default false,
  add column if not exists video_ai_label boolean not null default false,
  add column if not exists video_cost_cap int not null default 200,
  add column if not exists auto_approve jsonb not null default '{"enabled": false, "min_score": 80}';
alter table public.tenant_config drop constraint if exists tenant_config_product_category_check;
alter table public.tenant_config add constraint tenant_config_product_category_check
  check (product_category in ('umum','kosmetik_kesehatan','fashion','buku'));
alter table public.tenant_config drop constraint if exists tenant_config_video_cost_cap_check;
alter table public.tenant_config add constraint tenant_config_video_cost_cap_check
  check (video_cost_cap between 10 and 5000);

-- ---------------------------------------------------------------- Claim Library (aturan klaim per tenant)
create table if not exists public.claim_rules (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  rule_type text not null check (rule_type in ('allowed','blocked','forbidden_mention','required_text','pronunciation')),
  value text not null check (length(btrim(value)) between 1 and 500),
  detail text check (detail is null or length(detail) <= 500),  -- sumber klaim (allowed) / cara ucap (pronunciation)
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists claim_rules_unique_value on public.claim_rules (tenant_id, rule_type, lower(btrim(value)));
create index if not exists claim_rules_tenant_idx on public.claim_rules (tenant_id, rule_type) where active;

-- ---------------------------------------------------------------- RLS untuk tabel baru
do $$
declare t text;
begin
  foreach t in array array['claim_rules','reference_videos','studio_characters'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t||'_m_sel', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.is_member(tenant_id))', t||'_m_sel', t);
    execute format('drop policy if exists %I on public.%I', t||'_a_del', t);
    execute format('create policy %I on public.%I for delete to authenticated using (app.has_role(tenant_id, array[''owner'',''admin'']))', t||'_a_del', t);
    execute format('drop policy if exists %I on public.%I', t||'_agent', t);
    execute format('create policy %I on public.%I for all to agent_runtime using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant())', t||'_agent', t);
    execute format('drop trigger if exists %I on public.%I', t||'_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function app.touch_updated_at()', t||'_touch', t);
  end loop;
end $$;

-- Claim Library & karakter: hanya owner/admin tenant yang mengubah.
do $$
declare t text;
begin
  foreach t in array array['claim_rules','studio_characters'] loop
    execute format('drop policy if exists %I on public.%I', t||'_a_ins', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (app.has_role(tenant_id, array[''owner'',''admin'']))', t||'_a_ins', t);
    execute format('drop policy if exists %I on public.%I', t||'_a_upd', t);
    execute format('create policy %I on public.%I for update to authenticated using (app.has_role(tenant_id, array[''owner'',''admin''])) with check (app.has_role(tenant_id, array[''owner'',''admin'']))', t||'_a_upd', t);
  end loop;
end $$;

-- Video referensi: anggota tim boleh menambah (menambah baris tidak memakai kredit; analisanya lewat RPC).
drop policy if exists reference_videos_m_ins on public.reference_videos;
create policy reference_videos_m_ins on public.reference_videos for insert to authenticated
  with check (app.is_member(tenant_id) and status = 'queued' and analysis is null);
drop policy if exists reference_videos_m_upd on public.reference_videos;
create policy reference_videos_m_upd on public.reference_videos for update to authenticated
  using (app.has_role(tenant_id, array['owner','admin'])) with check (app.has_role(tenant_id, array['owner','admin']));

-- Worker membaca aturan & karakter, menulis hasil analisa referensi. Tanpa DELETE.
grant select on public.claim_rules, public.studio_characters to agent_runtime;
grant select, insert, update on public.reference_videos to agent_runtime;

-- ---------------------------------------------------------------- pengaman (a): job berbayar
-- Berlaku hanya untuk peran `authenticated` (klien lewat PostgREST/server action).
-- Worker (agent_runtime) dan RPC security definer (jalan sebagai pemilik fungsi) tidak terkena.
create or replace function app.guard_job_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.kind in ('studio_angles','write_scenes','render_scene','compose_video','reference_analyze') then
    raise exception 'Job Studio hanya bisa dibuat lewat Studio.' using errcode = '42501';
  end if;
  if new.kind in ('produce','render_visuals','sample_video')
     and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya owner, admin, atau approver yang bisa memulai produksi.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists jobs_guard_insert on public.jobs;
create trigger jobs_guard_insert before insert on public.jobs
  for each row execute function app.guard_job_insert();

-- ---------------------------------------------------------------- pengaman (b): persetujuan konten
create or replace function app.guard_content_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and not app.has_role(new.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya owner, admin, atau approver yang bisa menyetujui konten.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists content_items_guard_approval on public.content_items;
create trigger content_items_guard_approval before insert or update of status on public.content_items
  for each row execute function app.guard_content_approval();
