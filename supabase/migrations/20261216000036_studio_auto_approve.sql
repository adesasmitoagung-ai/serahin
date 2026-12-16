-- Studio: lolos otomatis. Aditif dan idempoten.
-- Owner/admin menentukan ambang skor cek Tari (80–100, kosong = mati). Video Studio yang lolos cek,
-- skornya mencapai ambang, dan tidak butuh izin biaya langsung disetujui tanpa menunggu klik.
-- Persetujuan otomatis hanya lewat app.studio_auto_approve (worker, satu tenant per transaksi);
-- klien tetap tidak bisa menyetujui tanpa peran approver (app.guard_content_approval).

alter table public.tenant_config add column if not exists auto_approve_score int;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tenant_config_auto_approve_score_check') then
    alter table public.tenant_config add constraint tenant_config_auto_approve_score_check
      check (auto_approve_score is null or auto_approve_score between 80 and 100);
  end if;
end $$;

-- ---------------------------------------------------------------- pengaman: hanya owner/admin mengubah ambang
create or replace function app.guard_auto_approve_config() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
     and new.auto_approve_score is distinct from old.auto_approve_score
     and not app.has_role(new.tenant_id, array['owner','admin']) then
    raise exception 'Hanya owner atau admin yang bisa mengatur lolos otomatis.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tenant_config_auto_approve_guard on public.tenant_config;
create trigger tenant_config_auto_approve_guard before update on public.tenant_config
  for each row execute function app.guard_auto_approve_config();

-- ---------------------------------------------------------------- pengaman persetujuan (+ jalur lolos otomatis)
-- Sama seperti versi 20261215000023, ditambah satu pengecualian: baris yang sedang disetujui oleh
-- app.studio_auto_approve. Penandanya hanya dihormati di luar peran klien dan worker, yaitu di dalam
-- fungsi security definer itu sendiri, sehingga klien maupun worker tidak bisa memalsukannya.
create or replace function app.guard_content_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved'
     and (tg_op = 'INSERT' or old.status is distinct from 'approved')
     and not app.has_role(new.tenant_id, array['owner','admin','approver'])
     and not (current_user not in ('authenticated', 'anon', 'agent_runtime')
              and tg_op = 'UPDATE' and old.status = 'pending_approval'
              and current_setting('app.auto_approve_item', true) = new.id::text) then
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

-- ---------------------------------------------------------------- RPC owner/admin: atur ambang
create or replace function public.set_auto_approve(p_tenant uuid, p_score int)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role(p_tenant, array['owner','admin']) then
    raise exception 'Hanya owner atau admin yang bisa mengatur lolos otomatis.' using errcode = '42501';
  end if;
  if p_score is not null and (p_score < 80 or p_score > 100) then
    raise exception 'Ambang lolos otomatis 80–100, atau kosong untuk mematikan.' using errcode = '22023';
  end if;
  update public.tenant_config set auto_approve_score = p_score where tenant_id = p_tenant;
end $$;
revoke all on function public.set_auto_approve(uuid, int) from public, anon;
grant execute on function public.set_auto_approve(uuid, int) to authenticated;

-- ---------------------------------------------------------------- worker: setujui otomatis bila memenuhi
-- Dipanggil worker sesudah cek Tari. Hanya untuk tenant yang sedang di-scope (app.current_tenant()).
-- Mengembalikan true bila video disetujui otomatis; false bila tidak memenuhi (tidak ada perubahan).
create or replace function app.studio_auto_approve(p_item uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid := app.current_tenant();
  v_min int;
  r record;
begin
  if v_tenant is null then return false; end if;
  select c.auto_approve_score into v_min from public.tenant_config c where c.tenant_id = v_tenant;
  if v_min is null then return false; end if;
  select ci.id, ci.qc, ci.qc_score into r from public.content_items ci
   where ci.id = p_item and ci.tenant_id = v_tenant and ci.format = 'video_scenes'
     and ci.status = 'pending_approval' for update;
  if r.id is null or coalesce((r.qc ->> 'pass')::boolean, false) is not true
     or r.qc_score is null or r.qc_score < v_min then
    return false;
  end if;

  perform set_config('app.auto_approve_item', r.id::text, true);
  update public.content_items set status = 'approved', approved_by = null, approved_at = now() where id = r.id;
  perform set_config('app.auto_approve_item', '', true);
  insert into public.approvals (tenant_id, content_item_id, decision, note, approver)
  values (v_tenant, r.id, 'approved', format('Lolos otomatis: skor cek %s (ambang %s)', r.qc_score, v_min), null);
  insert into public.jobs (tenant_id, kind, payload) values (v_tenant, 'produce', jsonb_build_object('item_id', r.id));
  return true;
end $$;
revoke all on function app.studio_auto_approve(uuid) from public, anon, authenticated;
grant execute on function app.studio_auto_approve(uuid) to agent_runtime;
