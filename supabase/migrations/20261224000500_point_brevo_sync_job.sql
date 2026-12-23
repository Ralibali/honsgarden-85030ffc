-- Låter synken till Brevo gå via public.invoke_cron_function().
--
-- Synken litade på rubriken x-cron, som vem som helst kan skicka. Nu löser den
-- in databasens engångskod, som de andra schemalagda funktionerna.
--
-- Driftsätt sync-brevo först och kör sedan filen direkt i databasen. Jobbet
-- ändras bara om det finns och anropar den väntade funktionen. Det går att köra
-- filen flera gånger.
DO $repair$
DECLARE
  job record;
  new_command constant text := 'select public.invoke_cron_function(''sync-brevo'', ''{}''::jsonb, 60000);';
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'Schemaläggaren finns inte här, inget jobb ändras';
    RETURN;
  END IF;

  SELECT j.jobid, j.command INTO job FROM cron.job j WHERE j.jobname = 'sync-brevo-daily';
  IF NOT FOUND THEN
    RAISE NOTICE 'Jobbet sync-brevo-daily finns inte här';
  ELSIF position('https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/sync-brevo''' IN job.command) = 0 THEN
    RAISE NOTICE 'Jobbet sync-brevo-daily anropar något annat eller är redan ändrat';
  ELSE
    PERFORM cron.alter_job(job.jobid, command := new_command);
  END IF;
END $repair$;
