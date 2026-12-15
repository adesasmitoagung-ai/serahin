-- Karyawan AI Instagram, Tahap 1: hubungkan akun Instagram (Instagram API with Instagram Login),
-- posting otomatis setelah disetujui, dan Skill Registry di Pusat Kendali.
--
-- Token akses Instagram milik tenant disimpan terenkripsi di Supabase Vault (nama 'channel:<channel_id>'),
-- tidak pernah di tabel dan tidak pernah dikembalikan ke pengguna yang login. Hanya worker (agent_runtime)
-- yang membaca token lewat app.channel_token(), dan hanya untuk tenant yang sedang di-scope.
-- Migrasi ini aditif dan aman dijalankan ulang.

-- ---------------------------------------------------------------- channels: status koneksi
alter table public.channels add column if not exists status text not null default 'active';
alter table public.channels add column if not exists username text;
alter table public.channels add column if not exists scopes text[] not null default '{}';
alter table public.channels add column if not exists token_expires_at timestamptz;
alter table public.channels add column if not exists token_refreshed_at timestamptz;
alter table public.channels add column if not exists connected_by uuid;
alter table public.channels add column if not exists connected_at timestamptz;
alter table public.channels add column if not exists last_error text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'channels_status_check') then
    alter table public.channels add constraint channels_status_check
      check (status in ('active','expired','disconnected','error'));
  end if;
end $$;
create unique index if not exists channels_tenant_platform_account_idx
  on public.channels (tenant_id, platform, external_account_id) where external_account_id is not null;

-- Koneksi akun hanya lewat RPC di bawah (owner/admin). Anggota tetap bisa membaca; admin bisa menghapus.
revoke insert, update on public.channels from authenticated;

-- ---------------------------------------------------------------- publications: jejak posting API
alter table public.publications add column if not exists ig_media_type text;
alter table public.publications add column if not exists ig_container_id text;
alter table public.publications add column if not exists permalink text;
alter table public.publications add column if not exists publish_state text;
alter table public.publications add column if not exists publish_error text;
alter table public.publications add column if not exists publish_attempts int not null default 0;
alter table public.publications add column if not exists published_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'publications_publish_state_check') then
    alter table public.publications add constraint publications_publish_state_check
      check (publish_state is null or publish_state in ('queued','container','published','error'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'publications_ig_media_type_check') then
    alter table public.publications add constraint publications_ig_media_type_check
      check (ig_media_type is null or ig_media_type in ('IMAGE','REELS','CAROUSEL','STORIES'));
  end if;
end $$;

-- ---------------------------------------------------------------- kunci app Instagram (Vault, Pusat Kendali)
insert into app.provider_keys(name, label, purpose) values
  ('INSTAGRAM_APP_ID', 'Instagram App ID', 'ID app Meta (produk Instagram Login) untuk tombol Hubungkan Instagram'),
  ('INSTAGRAM_APP_SECRET', 'Instagram App Secret', 'Rahasia app Meta untuk menukar dan memperpanjang token akun Instagram tenant')
on conflict (name) do update set label = excluded.label, purpose = excluded.purpose;

-- ---------------------------------------------------------------- RPC: hubungkan / putuskan akun
-- Dipanggil route callback OAuth di server (sebagai pengguna yang login), setelah kode ditukar jadi token
-- jangka panjang. Tenant diperiksa dari peran pemanggil, bukan dipercaya dari input.
create or replace function public.connect_instagram_channel(
  p_tenant uuid, p_account_id text, p_username text, p_token text, p_expires_in int, p_scopes text[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
  vid uuid;
  tok text := btrim(coalesce(p_token, ''));
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not app.has_role(p_tenant, array['owner','admin']) then
    raise exception 'Hanya owner atau admin workspace yang bisa menghubungkan akun.' using errcode = '42501';
  end if;
  if coalesce(p_account_id, '') !~ '^[0-9]{5,30}$' then raise exception 'ID akun Instagram tidak valid.'; end if;
  if coalesce(p_username, '') !~ '^[A-Za-z0-9._]{1,30}$' then raise exception 'Username Instagram tidak valid.'; end if;
  if length(tok) < 20 or length(tok) > 4000 or tok ~ '\s' then raise exception 'Token tidak valid.'; end if;
  if p_expires_in is null or p_expires_in < 0 or p_expires_in > 100 * 86400 then raise exception 'Masa berlaku token tidak valid.'; end if;

  select id into cid from public.channels
   where tenant_id = p_tenant and platform = 'instagram' and external_account_id = p_account_id;
  if cid is null then
    select id into cid from public.channels where tenant_id = p_tenant and platform = 'instagram' and handle = p_username;
  end if;
  if cid is null then
    insert into public.channels (tenant_id, platform, handle, publish_via, external_account_id)
    values (p_tenant, 'instagram', p_username, 'api', p_account_id) returning id into cid;
  end if;

  select id into vid from vault.secrets where name = 'channel:' || cid;
  if vid is null then
    vid := vault.create_secret(tok, 'channel:' || cid, 'serahin: token Instagram tenant');
  else
    perform vault.update_secret(vid, tok);
  end if;

  update public.channels set
    handle = p_username, username = p_username, external_account_id = p_account_id, publish_via = 'api',
    status = 'active', token_ref = 'vault:channel:' || cid,
    scopes = coalesce((select array_agg(s) from unnest(p_scopes) s where s ~ '^[a-z_]{3,60}$'), '{}'),
    token_expires_at = now() + make_interval(secs => p_expires_in), token_refreshed_at = now(),
    connected_by = auth.uid(), connected_at = now(), last_error = null
  where id = cid;
  return cid;
end $$;
revoke all on function public.connect_instagram_channel(uuid, text, text, text, int, text[]) from public, anon;
grant execute on function public.connect_instagram_channel(uuid, text, text, text, int, text[]) to authenticated;

create or replace function public.disconnect_channel(p_channel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  select tenant_id into t from public.channels where id = p_channel;
  if t is null or not app.has_role(t, array['owner','admin']) then
    raise exception 'Hanya owner atau admin workspace.' using errcode = '42501';
  end if;
  delete from vault.secrets where name = 'channel:' || p_channel;
  update public.channels set status = 'disconnected', publish_via = 'manual', token_ref = null,
         token_expires_at = null, last_error = null
   where id = p_channel;
  -- Posting yang menunggu dikirim lewat API kembali ke alur manual.
  update public.publications set publish_state = null
   where channel_id = p_channel and status = 'scheduled' and publish_state in ('queued','container');
end $$;
revoke all on function public.disconnect_channel(uuid) from public, anon;
grant execute on function public.disconnect_channel(uuid) to authenticated;

-- Menghapus baris channel juga menghapus tokennya dari Vault.
create or replace function app.channels_drop_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where name = 'channel:' || old.id;
  return old;
end $$;
revoke all on function app.channels_drop_secret() from public, anon, authenticated;
drop trigger if exists channels_drop_secret on public.channels;
create trigger channels_drop_secret after delete on public.channels
  for each row execute function app.channels_drop_secret();

-- ---------------------------------------------------------------- worker: baca dan perpanjang token
create or replace function app.channel_token(p_channel uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret
  from public.channels c
  join vault.decrypted_secrets s on s.name = 'channel:' || c.id
  where c.id = p_channel and c.tenant_id = app.current_tenant() and c.status in ('active','error');
$$;
revoke all on function app.channel_token(uuid) from public, anon, authenticated;
grant execute on function app.channel_token(uuid) to agent_runtime;

create or replace function app.store_channel_token(p_channel uuid, p_token text, p_expires_in int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  vid uuid;
  tok text := btrim(coalesce(p_token, ''));
begin
  if not exists (select 1 from public.channels where id = p_channel and tenant_id = app.current_tenant()) then
    raise exception 'channel bukan milik tenant ini' using errcode = '42501';
  end if;
  if length(tok) < 20 or length(tok) > 4000 or tok ~ '\s' then raise exception 'Token tidak valid.'; end if;
  if p_expires_in is null or p_expires_in < 0 or p_expires_in > 100 * 86400 then raise exception 'Masa berlaku token tidak valid.'; end if;
  select id into vid from vault.secrets where name = 'channel:' || p_channel;
  if vid is null then
    perform vault.create_secret(tok, 'channel:' || p_channel, 'serahin: token Instagram tenant');
  else
    perform vault.update_secret(vid, tok);
  end if;
  update public.channels set token_expires_at = now() + make_interval(secs => p_expires_in),
         token_refreshed_at = now(), status = 'active', last_error = null
   where id = p_channel;
end $$;
revoke all on function app.store_channel_token(uuid, text, int) from public, anon, authenticated;
grant execute on function app.store_channel_token(uuid, text, int) to agent_runtime;

-- ---------------------------------------------------------------- Skill Registry (Pusat Kendali)
-- Katalog skill tingkat platform: siapa karyawan pemiliknya, cara jalan, perkiraan kredit, dan tahapnya.
-- Bukan data tenant, jadi tidak punya tenant_id; hanya super-admin yang membaca dan mengubah.
create table if not exists app.skills (
  key text primary key check (key ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name text not null,
  channel text not null default 'instagram',
  summary text not null,
  owners text[] not null default '{}',
  mode text not null default 'otomatis' check (mode in ('otomatis','draf')),
  credits_note text not null default '',
  stage text not null default 'rencana' check (stage in ('aktif','beta','rencana','mati')),
  phase int not null default 1 check (phase between 1 and 3),
  version int not null default 1,
  updated_at timestamptz,
  updated_by uuid
);
alter table app.skills enable row level security;
revoke all on app.skills from public, anon, authenticated;

insert into app.skills(key, name, summary, owners, mode, credits_note, stage, phase) values
  ('ig-plan', 'Rencana mingguan', 'Rencana konten Instagram seminggu: apa, format apa, kapan', '{arif}', 'otomatis', '35 per minggu', 'rencana', 1),
  ('ig-viral', 'Reels yang sedang naik', 'Cari reels yang naik di niche dan rumus hook-nya', '{bima}', 'otomatis', '30 per scan + biaya Apify', 'rencana', 1),
  ('ig-reel', 'Naskah reels', 'Hook, naskah, teks layar, dan beat sheet', '{sekar}', 'otomatis', '33', 'rencana', 1),
  ('ig-caption', 'Caption', 'Caption, kata kunci pencarian, dan 3 hashtag', '{sekar}', 'otomatis', '10', 'rencana', 1),
  ('ig-carousel', 'Carousel', 'Copy per slide dan file 1080x1350', '{sekar,dimas}', 'otomatis', '33 + 30 per slide', 'rencana', 1),
  ('ig-story', 'Story harian', 'Urutan story harian; stiker interaktif dipasang manual', '{sekar}', 'otomatis', '15', 'rencana', 1),
  ('ig-human', 'Rapikan gaya tulisan AI', 'Bersihkan tanda tulisan AI sebelum tayang', '{tari}', 'otomatis', '1', 'rencana', 1),
  ('ig-publish', 'Posting otomatis', 'Posting foto, reels, carousel, dan story setelah disetujui', '{nathan}', 'otomatis', '2 per posting (usulan)', 'beta', 1),
  ('ig-reply', 'Balas komentar', 'Balas komentar di akun sendiri; kategori sensitif lewat approve', '{hazna}', 'otomatis', '3 per komentar', 'rencana', 2),
  ('ig-dm', 'DM lead magnet', 'Balasan privat ke pengomentar kata kunci dan follow-up dalam aturan 7 hari dan 24 jam', '{hazna,aiza}', 'otomatis', '3 per DM', 'rencana', 2),
  ('ig-audit', 'Audit mingguan', 'Bedah posting yang berhasil dan gagal dari Insights', '{brham}', 'otomatis', '35 per laporan', 'rencana', 2),
  ('ig-repurpose', 'Repurpose', 'Satu aset panjang jadi seminggu reels dan carousel', '{arif,sekar}', 'otomatis', '60', 'rencana', 2),
  ('ig-profile', 'Skor profil', 'Skor profil dan draf bio; API tidak bisa mengubah bio', '{arif}', 'draf', '35', 'rencana', 2),
  ('ig-comment', 'Komentar di akun lain', 'Draf komentar; API tidak bisa berkomentar di posting akun lain', '{citra}', 'draf', '3', 'rencana', 2)
on conflict (key) do update set name = excluded.name, summary = excluded.summary, owners = excluded.owners,
  mode = excluded.mode, credits_note = excluded.credits_note, phase = excluded.phase;

create or replace function public.admin_skills()
returns table (key text, name text, channel text, summary text, owners text[], mode text, credits_note text,
               stage text, phase int, version int, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.assert_platform_admin();
  return query select s.key, s.name, s.channel, s.summary, s.owners, s.mode, s.credits_note, s.stage, s.phase, s.version, s.updated_at
    from app.skills s order by s.phase, s.key;
end $$;

create or replace function public.admin_set_skill_stage(p_key text, p_stage text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.assert_platform_admin();
  if p_stage not in ('aktif','beta','rencana','mati') then
    raise exception 'Tahap tidak dikenal: %', p_stage using errcode = '22023';
  end if;
  update app.skills set stage = p_stage, updated_at = now(), updated_by = auth.uid() where key = p_key;
  if not found then raise exception 'Skill tidak dikenal: %', p_key using errcode = '22023'; end if;
end $$;

revoke all on function public.admin_skills() from public, anon;
revoke all on function public.admin_set_skill_stage(text, text) from public, anon;
grant execute on function public.admin_skills() to authenticated;
grant execute on function public.admin_set_skill_stage(text, text) to authenticated;
