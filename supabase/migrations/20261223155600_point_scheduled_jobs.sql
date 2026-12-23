-- Låter 13 schemalagda jobb gå via public.invoke_cron_function().
--
-- Kör 20261223155500_scheduled_call_codes.sql först, och driftsätt funktionerna
-- som löser in koden. Den dagliga äggpåminnelsen anropar redan rätt funktion.
--
-- Lovables utkast kan inte ändra schemalagda anrop. Kör därför filen direkt i
-- databasen när utkastet är inne.
--
-- Ett jobb ändras bara om det finns och anropar den väntade funktionen. Det går
-- att köra filen flera gånger.
DO $repair$
DECLARE
  base constant text := 'https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/';
  target record;
  job record;
  new_command text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'Schemaläggaren finns inte här, inga jobb ändras';
    RETURN;
  END IF;

  FOR target IN
    SELECT * FROM (VALUES
      ('error-alert-digest-15min',          'error-alert-digest',           15000),
      ('process-egg-subscriptions',         'process-egg-subscriptions',    15000),
      ('process-egg-subscriptions-daily',   'process-egg-subscriptions',    30000),
      ('day-2-activation-email',            'day-2-activation-email',       30000),
      ('health-schedule-reminders-daily',   'health-schedule-reminders',    30000),
      ('marketplace-expire-listings-daily', 'marketplace-expire-listings',  30000),
      ('daily-admin-digest',                'daily-admin-digest',           30000),
      ('premium-expiry-notify',             'premium-expiry-notify',        30000),
      ('trial-email-sequence',              'trial-email-sequence',         30000),
      ('send-payment-reminder-daily',       'send-payment-reminder',        30000),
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
END $repair$;
