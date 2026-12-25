-- Låter de sex sista schemalagda jobben gå via public.invoke_cron_function().
--
-- Två av dem skickade en nyckel som funktionen inte godtar och fick 401. Fyra
-- skickade CRON_SECRET. Efteråt skickar inget jobb den, och den kan tas bort.
--
-- Driftsätt de sex funktionerna först och kör sedan filen direkt i databasen.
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
      ('pickup-reminder-daily',       'pickup-reminder',             30000),
      ('send-review-request-daily',   'send-review-request',         30000),
      ('reko-pickup-reminder-daily',  'reko-pickup-reminder',        30000),
      ('process-egg-notifications',   'process-egg-notifications',   30000),
      ('marketplace-alerts-dispatch', 'marketplace-alerts-dispatch', 60000),
      ('dispatch-egg-alerts-hourly',  'dispatch-egg-alerts',         60000)
    ) AS t(jobname, edge_function, timeout_ms)
  LOOP
    SELECT j.jobid, j.command INTO job FROM cron.job j WHERE j.jobname = target.jobname;
    IF NOT FOUND THEN
      RAISE NOTICE 'Jobbet % finns inte här', target.jobname;
    ELSIF position(base || target.edge_function || '''' IN job.command) = 0 THEN
      RAISE NOTICE 'Jobbet % anropar något annat eller är redan ändrat', target.jobname;
    ELSE
      new_command := format(
        'select public.invoke_cron_function(%L, %L::jsonb, %s);',
        target.edge_function, '{}', target.timeout_ms
      );
      PERFORM cron.alter_job(job.jobid, command := new_command);
    END IF;
  END LOOP;
END $repair$;
