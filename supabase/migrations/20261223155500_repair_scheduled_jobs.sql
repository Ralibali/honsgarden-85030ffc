-- Schemalagda jobb som inte kom fram.
--
-- Funktionerna släppte bara in den som skickade serverns nyckel. De här jobben
-- skickade den publika, eller ingen alls, och fick 401 varje gång. Den dagliga
-- äggpåminnelsen anropade dessutom en databasfunktion som saknades.
--
-- Nu skapar databasen en engångskod för varje anrop. Funktionen löser in den i
-- supabase/functions/_shared/scheduledCall.ts. Koden gäller en gång, för en
-- funktion, i tio minuter. Inget jobb behöver bära en nyckel.
--
-- Ett jobb ändras bara om det finns och anropar den väntade funktionen. Det går
-- att köra migrationen flera gånger.

-- 1. Engångskoderna. Ingen roll utom ägaren når tabellen.
CREATE SCHEMA IF NOT EXISTS app_private;

CREATE TABLE IF NOT EXISTS app_private.cron_tickets (
  ticket uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edge_function text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE app_private.cron_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE app_private.cron_tickets FROM PUBLIC, anon, authenticated, service_role;

-- 2. Jobben anropar sina funktioner genom den här. pg_net ger upp efter fem
--    sekunder om inget annat anges, och det räcker inte när en funktion startar.
CREATE OR REPLACE FUNCTION public.invoke_cron_function(
  _function text,
  _body jsonb DEFAULT '{}'::jsonb,
  _timeout_ms integer DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_ticket uuid;
BEGIN
  IF _function IS NULL OR _function !~ '^[a-z0-9][a-z0-9-]{0,62}$' THEN
    RAISE EXCEPTION 'Ogiltigt funktionsnamn: %', _function;
  END IF;

  DELETE FROM app_private.cron_tickets WHERE created_at < now() - interval '1 hour';
  INSERT INTO app_private.cron_tickets (edge_function) VALUES (_function)
  RETURNING ticket INTO new_ticket;

  -- Koden skickas bara till det här projektets egna funktioner.
  RETURN net.http_post(
    url := 'https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/' || _function,
    body := COALESCE(_body, '{}'::jsonb),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-ticket', new_ticket),
    timeout_milliseconds := COALESCE(_timeout_ms, 30000)
  );
END;
$$;

-- Bara databasens egna jobb får starta funktioner. API:t når den inte.
REVOKE ALL ON FUNCTION public.invoke_cron_function(text, jsonb, integer)
  FROM PUBLIC, anon, authenticated, service_role;

-- 3. Funktionerna löser in koden. Den försvinner när den används.
CREATE OR REPLACE FUNCTION public.claim_cron_ticket(_ticket uuid, _function text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH used AS (
    DELETE FROM app_private.cron_tickets
    WHERE ticket = _ticket
      AND edge_function = _function
      AND created_at > now() - interval '10 minutes'
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM used);
$$;

REVOKE ALL ON FUNCTION public.claim_cron_ticket(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_cron_ticket(uuid, text) TO service_role;

-- 4. Jobben. Den dagliga äggpåminnelsen anropar redan invoke_cron_function().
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

-- 5. Karens som tog slut och scheman som förföll för mer än en vecka sedan
--    räknas som skickade, så att ingen får gamla besked nu.
UPDATE public.health_events
SET karens_end_notified = true
WHERE karens_end_notified = false
  AND egg_safe_from < current_date - 7;

UPDATE public.health_schedules
SET last_reminded_due = next_due_date
WHERE is_active
  AND next_due_date < current_date - 7
  AND last_reminded_due IS DISTINCT FROM next_due_date;
