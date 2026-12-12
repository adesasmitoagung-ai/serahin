-- Auto-generated visuals (feed image, carousel slides, Stories) rendered by an image model
-- through the AI gateway, plus durable storage for every rendered asset.
alter table public.assets drop constraint if exists assets_provider_check;
alter table public.assets add constraint assets_provider_check
  check (provider in ('heygen','snapgen','apimart','manual'));

alter table public.assets
  add column if not exists position int not null default 0,      -- slide order within one content item
  add column if not exists storage_path text,                     -- tenant-files/<tenant_id>/media/... once persisted
  add column if not exists expires_at timestamptz;                -- provider URL expiry while not yet persisted

create index if not exists assets_content_item_position_idx on public.assets (content_item_id, position);
