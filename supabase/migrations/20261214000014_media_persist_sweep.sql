-- Permanent storage for provider media without SUPABASE_SECRET_KEY in Vercel.
-- APIMart image/video links expire after ~24 h. The Edge Function media-persist
-- (supabase/functions/media-persist, deployed with verify_jwt = false) copies
-- them into tenant-files with the function's built-in secret key and fills
-- assets.storage_path. Every 5 minutes pg_cron calls it, only when something is
-- waiting, with the Vault cron_secret, so the secret never leaves the database.
-- Skipped where pg_cron / pg_net / Vault are missing (CI's plain Postgres).
do $mig$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net')
     and to_regclass('vault.decrypted_secrets') is not null then
    if exists (select 1 from cron.job where jobname = 'media-persist-sweep') then
      perform cron.unschedule('media-persist-sweep');
    end if;
    perform cron.schedule('media-persist-sweep', '*/5 * * * *', $job$
      select net.http_post(
        url := 'https://zbbvxwpcyyycwnimwago.supabase.co/functions/v1/media-persist',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
        body := '{"limit": 20}'::jsonb,
        timeout_milliseconds := 150000)
      where exists (
        select 1 from public.assets
        where provider = 'apimart' and status = 'ready' and storage_path is null and url is not null
          and (expires_at is null or expires_at > now())
          and coalesce((meta->>'store_attempts')::int, 0) < 5
          and coalesce((meta->>'superseded')::boolean, false) = false)
    $job$);
  end if;
end $mig$;
