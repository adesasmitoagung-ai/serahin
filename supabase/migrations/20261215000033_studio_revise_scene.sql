-- Studio: revisi per scene. Aditif dan idempoten.
-- Approver menulis catatan untuk SATU scene video yang menunggu keputusan; Sekar menulis ulang scene itu saja
-- (worker mengganti hanya scene tersebut, scene lain dipertahankan persis), lalu Tari mengecek ulang.
-- Memakai job write_scenes yang sudah ada (klien tetap tidak bisa membuatnya langsung, lihat app.guard_job_insert).

create or replace function public.studio_revise_scene(p_item uuid, p_scene int, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_n int;
  v_note text := btrim(coalesce(p_note, ''));
begin
  select ci.id, ci.tenant_id, ci.status, ci.script, ci.studio, ci.revision into r from public.content_items ci
   where ci.id = p_item and ci.format = 'video_scenes' for update;
  if r.id is null or not app.has_role(r.tenant_id, array['owner','admin','approver']) then
    raise exception 'Hanya pemilik, admin, atau approver yang bisa meminta revisi.' using errcode = '42501';
  end if;
  if r.status <> 'pending_approval' then raise exception 'Video ini tidak sedang menunggu keputusan.' using errcode = 'P0001'; end if;
  v_n := coalesce(jsonb_array_length(r.script -> 'scenes'), 0);
  if p_scene is null or p_scene < 0 or p_scene >= v_n then raise exception 'Scene tidak dikenal.' using errcode = '22023'; end if;
  if length(v_note) < 3 or length(v_note) > 500 then raise exception 'Tulis catatan revisi (3–500 karakter).' using errcode = '22023'; end if;

  insert into public.approvals (tenant_id, content_item_id, decision, note, approver)
  values (r.tenant_id, r.id, 'rejected', format('Revisi scene %s: %s', p_scene + 1, v_note), auth.uid());
  update public.content_items
     set status = 'scripting', revision = r.revision + 1,
         reject_note = format('Revisi HANYA scene %s: %s', p_scene + 1, v_note),
         studio = r.studio || jsonb_build_object('revise_scene', jsonb_build_object('index', p_scene, 'note', v_note))
   where id = r.id;
  insert into public.jobs (tenant_id, kind, payload) values (r.tenant_id, 'write_scenes', jsonb_build_object('item_id', r.id));
end $$;
revoke all on function public.studio_revise_scene(uuid, int, text) from public, anon;
grant execute on function public.studio_revise_scene(uuid, int, text) to authenticated;
