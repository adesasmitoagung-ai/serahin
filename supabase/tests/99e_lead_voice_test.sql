-- Pesan suara lead: kolom ada, path suara wajib di folder tenant sendiri, setelan Qwen tersedia.
\set ON_ERROR_STOP on
reset role;
do $$
declare t1 uuid; t2 uuid; c uuid;
begin
  if not exists (select 1 from app.platform_settings where name = 'QWEN_WORKSPACE_ID' and category = 'model') then raise exception 'FAIL: setelan QWEN_WORKSPACE_ID'; end if;
  if not exists (select 1 from app.platform_settings where name = 'QWEN_TTS_MODEL' and category = 'model') then raise exception 'FAIL: setelan QWEN_TTS_MODEL'; end if;
  select id into t1 from public.tenants order by created_at limit 1;
  select id into t2 from public.tenants where id <> t1 order by created_at limit 1;
  insert into public.contacts (tenant_id, segment, status, name) values (t1, 'lead', 'new', 'Uji suara') returning id into c;
  update public.contacts set reply_audio_path = t1::text || '/leads/' || c::text || '-1.mp3', reply_audio_at = now() where id = c;
  begin
    update public.contacts set reply_audio_path = t2::text || '/leads/x.mp3' where id = c;
    raise exception 'FAIL: path suara tenant lain diterima';
  exception when check_violation then null; end;
  begin
    update public.contacts set reply_audio_path = t1::text || '/leads/../kb/x.pdf' where id = c;
    raise exception 'FAIL: path dengan .. diterima';
  exception when check_violation then null; end;
  delete from public.contacts where id = c;
  raise notice 'PASS: path suara lead terkunci di folder tenant sendiri; setelan Qwen tersedia';
end $$;
