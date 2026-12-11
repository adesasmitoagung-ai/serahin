-- Worker auth without copying the cron secret around: the secret lives only in
-- Supabase Vault (name 'cron_secret'); the app asks Postgres to verify a token.
create or replace function app.verify_cron_token(token text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare s text;
begin
  if token is null or length(token) < 32 then return false; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  return s is not null and s = token;
end $$;

revoke all on function app.verify_cron_token(text) from public;
grant execute on function app.verify_cron_token(text) to agent_runtime;
