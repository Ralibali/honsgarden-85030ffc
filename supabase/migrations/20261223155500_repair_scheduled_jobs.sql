-- Schemalagda jobb som inte kom fram.
--
-- Funktionerna kräver CRON_SECRET. De här jobben skickade bara den publika
-- nyckeln, eller läste hemligheten ur vault innan den fanns där, och fick 401
-- varje gång.
--
-- Kör 20261110111000_cron_secret_from_vault.sql först. Den lägger in
-- hemligheten i vault och skapar public.invoke_cron_function().
--
-- Den här migrationen:
--   1. låter jobben gå via public.invoke_cron_function(), med en tidsgräns som
--      räcker. pg_net ger annars upp efter fem sekunder,
--   2. ger betalningspåminnelsen både en giltig JWT och hemligheten, för den
--      funktionen har verify_jwt = true,
--   3. markerar gamla hälsobesked som skickade, så att ingen får dem nu.
--
-- Ett jobb ändras bara om det finns och anropar den väntade funktionen. Det går
-- att köra migrationen flera gånger.

DO $repair$
DECLARE
  base constant text := 'https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/';
  target record;
  job record;
  new_command text;
BEGIN
  IF to_regclass('cron.job') IS NULL OR to_regclass('vault.decrypted_secrets') IS NULL THEN
    RAISE NOTICE 'cron eller vault finns inte här, inga jobb ändras';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'CRON_SECRET' AND decrypted_secret <> ''
  ) THEN
    RAISE NOTICE 'CRON_SECRET saknas i vault, inga jobb ändras';
    RETURN;
  END IF;

  FOR target IN
    SELECT * FROM (VALUES
      ('process-egg-notifications',         'process-egg-notifications',    15000),
      ('error-alert-digest-15min',          'error-alert-digest',           15000),
      ('process-egg-subscriptions',         'process-egg-subscriptions',    15000),
      ('marketplace-alerts-dispatch',       'marketplace-alerts-dispatch',  15000),
      ('dispatch-egg-alerts-hourly',        'dispatch-egg-alerts',          15000),
      ('process-egg-subscriptions-daily',   'process-egg-subscriptions',    30000),
      ('reko-pickup-reminder-daily',        'reko-pickup-reminder',         30000),
      ('day-2-activation-email',            'day-2-activation-email',       30000),
      ('health-schedule-reminders-daily',   'health-schedule-reminders',    30000),
      ('marketplace-expire-listings-daily', 'marketplace-expire-listings',  30000),
      ('daily-admin-digest',                'daily-admin-digest',           30000),
      ('premium-expiry-notify',             'premium-expiry-notify',        30000),
      ('trial-email-sequence',              'trial-email-sequence',         30000),
      -- Frågar Stripe eller AI en gång per medlem.
      ('daily-premium-expiry-check',        'premium-expiry-cron',         120000),
      ('daily-subscription-health-check',   'subscription-health-check',   120000),
      ('weekly-report-email-monday',        'weekly-report-email',         120000)
    ) AS t(jobname, edge_function, timeout_ms)
  LOOP
    SELECT j.jobid, j.command INTO job FROM cron.job j WHERE j.jobname = target.jobname;
    IF NOT FOUND THEN
      RAISE NOTICE 'Jobbet % finns inte här', target.jobname;
      CONTINUE;
    END IF;

    IF position(base || target.edge_function || '''' IN job.command) = 0
       AND position('invoke_cron_function(''' || target.edge_function || '''' IN job.command) = 0 THEN
      RAISE NOTICE 'Jobbet % anropar något annat och lämnas orört', target.jobname;
      CONTINUE;
    END IF;

    new_command := format(
      'select public.invoke_cron_function(%L, %L::jsonb, %s);',
      target.edge_function, '{}', target.timeout_ms
    );
    IF job.command IS DISTINCT FROM new_command THEN
      PERFORM cron.alter_job(job.jobid, command := new_command);
    END IF;
  END LOOP;

  SELECT j.jobid, j.command INTO job FROM cron.job j WHERE j.jobname = 'send-payment-reminder-daily';
  IF FOUND AND position(base || 'send-payment-reminder''' IN job.command) > 0 THEN
    IF EXISTS (
      SELECT 1 FROM vault.decrypted_secrets
      WHERE name = 'email_queue_service_role_key' AND decrypted_secret <> ''
    ) THEN
      PERFORM cron.alter_job(job.jobid, command := $job$select net.http_post(
  url := 'https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/send-payment-reminder',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'email_queue_service_role_key' limit 1),
    'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET' limit 1)
  ),
  body := '{"mode":"cron"}'::jsonb,
  timeout_milliseconds := 30000
);$job$);
    ELSE
      RAISE NOTICE 'Servernyckeln saknas i vault, betalningspåminnelsen lämnas orörd';
    END IF;
  END IF;
END $repair$;

-- Karens som tog slut och scheman som förföll för mer än en vecka sedan.
UPDATE public.health_events
SET karens_end_notified = true
WHERE karens_end_notified = false
  AND egg_safe_from < current_date - 7;

UPDATE public.health_schedules
SET last_reminded_due = next_due_date
WHERE is_active
  AND next_due_date < current_date - 7
  AND last_reminded_due IS DISTINCT FROM next_due_date;
