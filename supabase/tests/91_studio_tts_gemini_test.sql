-- Studio Video: slot key Gemini dan setelan modelnya ada; klien tidak bisa membaca daftar key platform.
\set ON_ERROR_STOP on
reset role;
do $$ begin
  if not exists (select 1 from app.provider_keys where name = 'GEMINI_API_KEY') then raise exception 'FAIL: slot GEMINI_API_KEY'; end if;
  if not exists (select 1 from app.platform_settings where name = 'STUDIO_GEMINI_TTS_MODEL' and category = 'model') then raise exception 'FAIL: setelan model Gemini'; end if;
  raise notice 'PASS: slot key Gemini dan setelan model tersedia';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
do $$ begin
  begin perform 1 from app.provider_keys; raise exception 'FAIL: klien membaca daftar key platform';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS: daftar key platform tertutup untuk klien';
end $$;
reset role;
