-- Tim Konten AI: core multi-tenant schema
-- Every business table carries tenant_id and is protected by RLS.
-- Humans use the `authenticated` role (Supabase Auth); agents/workers use the
-- `agent_runtime` login role, scoped per transaction with `set local app.tenant_id`.

create extension if not exists vector with schema extensions;
create schema if not exists app;

-- ---------------------------------------------------------------- tenants
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null,
  code_prefix text not null default 'TK' check (code_prefix ~ '^[A-Z0-9]{2,5}$'),
  created_at timestamptz not null default now()
);

create table public.memberships (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','admin','editor','approver')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index on public.memberships(user_id);

-- ---------------------------------------------------------------- helpers
create or replace function app.is_member(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m where m.tenant_id = tid and m.user_id = auth.uid());
$$;

create or replace function app.has_role(tid uuid, roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
                 where m.tenant_id = tid and m.user_id = auth.uid() and m.role = any(roles));
$$;

-- Tenant scope for agent_runtime: set per transaction by the worker.
create or replace function app.current_tenant() returns uuid
language sql stable as $$
  select nullif(current_setting('app.tenant_id', true), '')::uuid;
$$;

create or replace function app.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------- config (5 tuas per tenant)
create table public.tenant_config (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  -- suara & aturan: tone, pillars, forbidden phrases/claims, language
  voice jsonb not null default '{"tone":"","pillars":[],"language":"id","forbidden":[],"audience":""}',
  -- offer & CTA: price, buy_url, wa_number, promo_code
  offer jsonb not null default '{}',
  -- approval: max_pending before planner pauses, approvers
  approval_policy jsonb not null default '{"max_pending":30}',
  -- daily quota per platform/format
  quotas jsonb not null default '{"video":{"tiktok":4,"instagram":2,"facebook":2,"youtube":2},"carousel":1,"image":1,"story":4}',
  -- posting slots (HH:MM, tenant local time) per platform
  slots jsonb not null default '{"tiktok":["07:00","12:00","17:00","20:00"],"instagram":["11:30","19:30"],"facebook":["12:30","20:30"],"youtube":["16:00","21:00"]}',
  -- AI Twin: HeyGen avatar & voice ids (not secrets)
  avatar jsonb not null default '{"provider":"heygen","avatar_id":null,"voice_id":null}',
  ai_label_text text not null default 'Video ini dibuat dengan bantuan AI (AI Twin penulis).',
  -- AI routing override per tenant: {"default":"apimart:claude-sonnet-5-5","agents":{"qc":"sumopod:gemini-2.5-flash"}}
  ai jsonb not null default '{}',
  timezone text not null default 'Asia/Jakarta',
  updated_at timestamptz not null default now()
);
create trigger tenant_config_touch before update on public.tenant_config
  for each row execute function app.touch_updated_at();

create table public.channels (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  platform text not null check (platform in ('instagram','tiktok','facebook','youtube','whatsapp')),
  handle text not null,
  publish_via text not null default 'scheduler' check (publish_via in ('scheduler','api','manual')),
  external_account_id text,
  token_ref text, -- pointer to a secret in the vault, never the token itself
  created_at timestamptz not null default now(),
  unique (tenant_id, platform, handle)
);

-- ---------------------------------------------------------------- knowledge base
create table public.kb_documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  title text not null,
  kind text not null default 'book' check (kind in ('book','faq','bio','other')),
  content_text text not null,
  status text not null default 'pending' check (status in ('pending','embedding','ready','failed')),
  chunk_count int not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on public.kb_documents(tenant_id);

create table public.kb_chunks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  document_id uuid not null references public.kb_documents(id) on delete cascade,
  idx int not null,
  content text not null,
  source_ref text,              -- e.g. "Bab 3" when detectable
  embedding extensions.vector(1536),
  used_count int not null default 0,
  unique (document_id, idx)
);
create index on public.kb_chunks(tenant_id, used_count);
create index on public.kb_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- ---------------------------------------------------------------- content pipeline
create table public.signals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  source_type text not null check (source_type in ('book','viral','conversation')),
  title text not null,
  payload jsonb not null default '{}',
  score numeric not null default 0,
  used_count int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.signals(tenant_id, source_type, used_count);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  signal_id uuid references public.signals(id) on delete set null,
  plan_date date not null,
  format text not null check (format in ('video_avatar','video_quote','carousel','image','story')),
  pillar text,
  platforms text[] not null default '{}',
  status text not null default 'idea'
    check (status in ('idea','scripting','qc','pending_approval','approved','rejected','producing','ready','scheduled','published','failed')),
  hook text,
  angle text,
  script jsonb,          -- scriptwriter output (validated JSON contract)
  qc jsonb,              -- qc output
  ai_generated boolean not null default true,
  revision int not null default 0,
  reject_note text,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.content_items(tenant_id, status);
create index on public.content_items(tenant_id, plan_date);
create trigger content_items_touch before update on public.content_items
  for each row execute function app.touch_updated_at();

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  content_item_id uuid not null references public.content_items(id) on delete cascade,
  kind text not null check (kind in ('video','image','carousel','subtitle','thumbnail')),
  provider text not null default 'manual' check (provider in ('heygen','manual')),
  provider_job_id text,
  status text not null default 'queued' check (status in ('queued','rendering','ready','failed')),
  url text,
  subtitle_url text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.assets(tenant_id, status);
create unique index on public.assets(provider, provider_job_id) where provider_job_id is not null;
create trigger assets_touch before update on public.assets
  for each row execute function app.touch_updated_at();

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  content_item_id uuid not null references public.content_items(id) on delete cascade,
  channel_id uuid references public.channels(id) on delete set null,
  platform text not null check (platform in ('instagram','tiktok','facebook','youtube')),
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft','exported','scheduled','published','failed')),
  caption text,
  attribution_code text not null,  -- e.g. FFI-TT-012, used in UTM + WA opener
  utm_url text,
  external_post_id text,
  metrics jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (tenant_id, attribution_code)
);
create index on public.publications(tenant_id, scheduled_at);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  content_item_id uuid not null references public.content_items(id) on delete cascade,
  decision text not null check (decision in ('approved','rejected')),
  note text,
  approver uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- jobs & agent runs
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  result jsonb,
  created_at timestamptz not null default now()
);
create index on public.jobs(status, run_after);
create index on public.jobs(tenant_id, created_at desc);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  agent text not null,
  model text not null,
  input_tokens int, output_tokens int,
  cost_usd numeric(12,6), cost_idr numeric(14,2),
  duration_ms int,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);
create index on public.agent_runs(tenant_id, created_at desc);

-- Monotonic per-tenant counter for attribution codes
create table public.counters (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  value int not null default 0,
  primary key (tenant_id, name)
);
