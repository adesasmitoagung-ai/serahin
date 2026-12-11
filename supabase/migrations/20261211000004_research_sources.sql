-- Automated research sources (Apify actors, YouTube Data API) with per-tenant budget + cache.

alter table public.tenant_config
  add column research jsonb not null default '{
    "enabled": false,
    "monthly_budget_idr": 300000,
    "max_items_per_query": 30,
    "cache_hours": 24,
    "hashtags": [],
    "keywords": [],
    "platforms": ["tiktok","instagram","youtube"],
    "comments_from_top": 5,
    "comments_per_post": 50,
    "region": "ID"
  }';

create table public.research_cache (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  source text not null,          -- e.g. tiktok_search, instagram_hashtag, youtube_shorts, tiktok_comments
  query_key text not null,       -- normalized query (hashtag, keyword, url list hash)
  items jsonb not null default '[]',
  item_count int not null default 0,
  cost_usd numeric(12,6),
  fetched_at timestamptz not null default now(),
  unique (tenant_id, source, query_key)
);
create index on public.research_cache(tenant_id, fetched_at desc);

alter table public.research_cache enable row level security;
create policy research_cache_m_sel on public.research_cache for select to authenticated using (app.is_member(tenant_id));
create policy research_cache_a_del on public.research_cache for delete to authenticated using (app.has_role(tenant_id, array['owner','admin']));
grant select, insert, update on public.research_cache to agent_runtime;
create policy research_cache_agent on public.research_cache for all to agent_runtime
  using (tenant_id = app.current_tenant()) with check (tenant_id = app.current_tenant());
