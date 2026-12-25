# Schemalagda jobb och CRON_SECRET

## Så startar databasen en funktion

Jobben anropar `public.invoke_cron_function()`. Den skapar en engångskod för varje anrop och skickar den i `x-cron-ticket`. Funktionen löser in koden med `scheduledCallAllowed()` i `supabase/functions/_shared/scheduledCall.ts`. Koden gäller en gång, för en funktion, i tio minuter. Inget jobb behöver skicka en nyckel.

Lägg till ett nytt jobb så här:

1. Börja funktionen med kontrollen:

   ```ts
   if (!(await scheduledCallAllowed(req, "<funktionens namn>"))) {
     return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
   }
   ```
2. Sätt `verify_jwt = false` för funktionen i `supabase/config.toml`.
3. Lägg till funktionens namn i `tests/server/cronFunctionAccess.test.ts`.
4. Driftsätt funktionen och kör sedan direkt i databasen:

   ```sql
   select cron.schedule('<jobbets namn>', '0 6 * * *',
     $$select public.invoke_cron_function('<funktionens namn>', '{}'::jsonb, 30000);$$);
   ```

   Det sista talet är tidsgränsen i millisekunder. Lovables migreringsverktyg tar inte emot schemalagda anrop.

Läs svaren efteråt. Databasen sparar dem i ungefär sex timmar:

```sql
select created, status_code, left(content, 200) from net._http_response order by id desc limit 20;
```

## Ta bort CRON_SECRET

`CRON_SECRET` är den äldre nyckeln, som jobben skickade i `x-cron-secret`. Funktionerna godtar den så länge den finns bland projektets hemligheter i Lovable.

Tre filer har flyttat jobben till engångskoder: `20261223155600_point_scheduled_jobs.sql`, `20261224000500_point_brevo_sync_job.sql` och `20261225120000_point_last_jobs.sql`. Kontrollera att inget jobb skickar nyckeln:

```sql
select jobname from cron.job where command ilike '%x-cron-secret%';
```

Ger frågan inga rader kan du ta bort `CRON_SECRET` under Secrets i Lovable. Då slutar den gälla i alla funktioner på en gång. Inget nytt värde behövs.

## Kör inte

`20261110111000_cron_secret_from_vault.sql` har aldrig körts i produktion. Den ersätter `invoke_cron_function()` med en äldre version som läser nyckeln ur vault.
