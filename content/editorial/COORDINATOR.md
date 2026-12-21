# Vega: samordnad redaktion

## Omfattning och mandat

En återkommande körning samordnar Hönsgården och Odlingsdagboken. Konfigurationen finns i `coordinator.json`. Använd Christoffers instruktion från 10 december 2026: granskade webbpubliceringar får genomföras utan att samma publiceringstillstånd begärs igen. Befintliga åtkomstkontroller och verkliga produktionsfel måste fortfarande respekteras.

Artikelproduktion, faktakontroll, befintliga GitHub-kontroller, merge och verifierad publicering ingår. Andra projekt kopplas in först när deras publiceringsväg har en motsvarande verifierad adapter. Hönsgårdens två Soro-publiceringsjobb och Odlingsdagbokens Soro-IndexNow-jobb var avstängda vid kontroll 2026-12-10; återaktivera dem inte för att lösa ett fel. Kundanskaffning, SEO-nyheter och tidigare resultatmätningar är separata uppdrag.

Använd befintliga anslutningar. Inga nya modellnycklar, abonnemang eller betalda infrastrukturtjänster behövs för körningen. Resursgränserna i `coordinator.json` begränsar arbetets omfattning; de är inte ett uppmätt eller garanterat krontak.

## Var arbetsläget finns

Det privata PostgreSQL-schemat `editorial_control` i Hönsgårdens befintliga databas lagrar sajter, uppgifter, reservationer, kvitton och händelser för båda projekten. Läs och anropa det genom den befintliga autentiserade databasanslutningen till `control_lovable_project_id`. Schemat ska inte exponeras i webbappen eller via den publika Data API-nyckeln.

GitHub är versionskälla för texter, granskningar och kod. Databasen håller körstatus. `queue/README.md` är ämnesvägledning, inte bevis för senaste publicering. Artikel-JSON:s `status: ready` betyder redaktionellt granskad och ska inte ändras till `published`; separat körstatus anger om artikeln verkligen finns på webben.

## En körning

1. Läs senaste `main`, tillämpliga `AGENTS.md`, sajtens `README.md`, denna fil och `coordinator.json`. Kontrollera aktuell tid i Europe/Stockholm. Använd en unik `worker_id` för denna körning.
2. Läs `editorial_control.site_status` för båda sajterna och återuppta först jobb som väntar på verifiering eller har ett osäkert publiceringsresultat. Ett misslyckat försök får aldrig skapas om med ny slug eller nytt innehålls-ID.
3. Kontrollera de verkliga publicerade artikelposterna och tillgänglig offentlig sajt. Upptäcks en senare publicering från en annan godkänd arbetsväg ska den verifieras och föras in som extern/befintlig publicering innan nästa nya artikel väljs. Ett nytt CMS-datum eller en artikel på bloggens listningssida är inte ensamt tillräckligt bevis.
4. Välj högst två uppgifter totalt och högst en ny artikel per sajt. Högst två innehållsarbetare får arbeta samtidigt. Grundtakten är en ny artikel per sajt varannan kalenderdag i Europe/Stockholm. Den automatiska samordnaren skapar bara nya artiklar. Förbättringar av befintliga artiklar ska sparas som separata förslag tills en adapter skyddar hela raden, även metadata, mot samtidiga ändringar. Publicera inte ikapp flera missade dagar samtidigt.
5. Hämta tillgängliga färska Search Console-data för prioriteringen. Spara exakt period och källa. Saknad åtkomst eller ofullständiga dagar får inte tolkas som noll. Läs hela artikelinventeringen och sajtens eventuella sammanslagningar. Jämför verklig sökavsikt, inte bara exakt stavade sökord. När data saknas, välj en tydligt obesvarad läsarfråga från inventeringen och ange att valet saknar färsk trafikdata.
6. Skapa ett stabilt jobb med `enqueue_task`, mål-URL, innehålls-ID, ämnesnyckel och åtgärd `create`. Automatiska uppdateringar är avstängda; använd inte en uppdatering för att kringgå ett befintligt ämne eller en slugkonflikt. Ändra inte pris-, betalnings- eller inloggningsflöden inom detta redaktionella uppdrag.
7. Ta jobbet med `claim_task`. Spara returnerad `task_id`, `fencing_token` och utgångstid. Förnya före mindre än fem minuter återstår. Alla senare anrop ska använda den aktuella reservationen. Efter utgången reservation krävs ny claim och nytt läst arbetsläge; ett gammalt resultat får inte skickas in med gammal token.
8. Gör research och skriv enligt sajtens redaktionella instruktioner. Nya artiklar ska följa Christoffers önskemål om minst 1 500 ord, med verkligt användbart innehåll hela vägen; fyll inte ut en för tunn idé bara för att nå längden. Varje text ska lösa en verklig läsaruppgift, med primärkällor och en användbar checklista, mall eller jämförelse. Hitta inte på egna tester, expertgranskning, erfarenheter, priser, trafik eller försäljning. Bevara riktiga originaldatum.
9. Låt en separat granskning pröva den faktiska texten, produktpåståenden, källor, överlappande avsikt och internlänkar. Befintliga automatiska validatorer kompletterar granskningen; ett grönt test är inte i sig bevis på korrekta fakta. Påstå inte att AI-granskning är mänsklig expertgranskning. Kvarstående sakfel ska rättas eller markeras blockerade.
10. Kontrollera Adtraction-programmet för exakt sajtkanal före nya kommersiella länkar. Spara verifierad destination och artikelns EPI. Kontrollera synlig annonsinformation och `rel="sponsored"`. Ett program godkänt för Hönsgården ger inte automatiskt rätt att använda det på Odlingsdagboken.
11. Kör sajtens `editorial:check`, nya relevanta tester och obligatorisk CI. Commit:a den granskade artikelkällan och skapa en release från exakt den committen med `node scripts/editorial-release.mjs --slugs=<slug>`. Spara commit-pinnad GitHub-blob-URL som `draft_ref`, SHA-256 av `content_html` som `target_hash` och publicerarens deterministiska databas-UUID som `content_id` när jobbet markeras `ready`. Artikel-JSON:s logiska `content_id` är inte databasens UUID. Det senare beräknas av publiceraren från sajt och logiskt ID. Dessa värden är låsta för återförsök; byt aldrig text eller till en ny main-version i ett påbörjat jobb. Nya artiklars `published_at` ska avse den verkliga publiceringsdagen, inte ett gammalt utkastdatum. Läs ut aktuell publicerad version igen före `begin_publication`.
12. `begin_publication` reserverar publiceringsplatsen för just denna sajt och uppgift. Kör bara den befintliga create-only-publiceraren `editorial-publisher.mjs`, från samma commit och artikelbytes som låstes i `ready`. Denna samordnare får inte anropa uppdateringsverktyget eller göra en generell upsert. Databasen kontrollerar även sajtens tvådagarstakt innan ett nytt publiceringsförsök får börja.
13. Läs tillbaka publicerad databasrad och jämför innehålls-ID, slug, titel, text-hash och publiceringsstatus med den granskade versionen. Spara `database_written` med ett stabilt idempotens-ID. Slutför PR/merge enligt aktuella regler. Hönsgårdens publika domän betjänas av Vercel; kontrollera senaste GitHub-deploy och bygg om via den faktiska befintliga driftvägen vid behov. En Lovable-preview är inte ett kvitto på Vercel-domänen. För Odlingsdagboken: verifiera aktuell värd och synkad commit innan publicering via den befintliga Lovable-vägen. Spara eventuell deploymentreferens separat.
14. Kör `verify-editorial-live.mjs` med rätt release, databasjämförelse, offentlig HTML och webbläsarkontroll på den riktiga domänen. Bara en rapport med `status: live_verified`, rätt ursprung, rätt version och inga fel får ge ett `live_verified`-kvitto i kön. Spara rapporten i kvittots evidence eller med en beständig artefaktreferens. `--database-only`, lokal preview eller HTTP 200 ensam är inte en färdig publicering.
15. Rapportera kort på svenska: vad som ändrats, den verkliga URL:en och verifieringens utfall. Vid fel ange senaste bekräftade steg och exakt blockerare. Upprepa inte oförändrade blockerare som om nytt arbete gjorts.

## SQL-anrop utan egna nycklar

`scripts/editorial-control.mjs` genererar en avgränsad, typad SQL-funktionskallelse från en JSON-fil. Det gör inga nätverksanrop och lagrar inga inloggningsuppgifter. Kör den genererade SQL:en genom den autentiserade kontrollanslutningen, inte genom sajtens publika klient.

Exempel, läs aktuellt läge:

```json
{"site":"honsgarden"}
```

```bash
node scripts/editorial-control.mjs status --request=/tmp/editorial-status.json
```

För `claim`: `site`, `worker_id`, valfri `task_key`, `lease_seconds` (30–900).
För `renew`, `ready`, `begin`, `receipt` och `fail`: `task_id`, `worker_id` och aktuell `fence` från claim-resultatets `fencing_token`.
För `ready`: dessutom commit-pinnad `draft_ref`, `target_hash` och destinationens `content_id` (UUID).
För `receipt`: dessutom `phase`, stabil `idempotency_key` och `evidence` enligt SQL-funktionens kontrakt. Kvittot måste ange exakt `canonical_url`, `content_id` och `content_hash`. Ett livekvitto ska härledas ur den faktiska rapporten, med `verification_status: live_verified`, `database_verified: true`, `html_verified: true`, `browser_verified: true`, `release_id`, `checked_at`, `published_at` samt rapporten eller dess beständiga artefaktreferens. Sätt aldrig dessa flaggor manuellt för att passera en kontroll. Samma nyckel med annan data är en konflikt som ska utredas.

## Avbrott, versioner och dubbla anrop

Ett tidsbegränsat arbetslås kan inte avbryta ett redan skickat HTTP-anrop till en annan databas. Därför ligger sajtens publiceringsplats kvar vid ett osäkert utfall. En ny arbetare får ta över samma uppgift och först läsa vad som faktiskt hände. Den får inte öppna nästa publicering för att en timeout inträffade. Den frysta committen, det förväntade innehålls-ID:t, text-hashen och create-only-kontrollerna används även vid återförsök.

Fencing skyddar köövergångar för samordnade arbetare. Det är inte ett förbud mot andra behöriga administratörers databasändringar. Läs om faktisk version före skrivning och synka externa publiceringar vid varje körnings start.

Högst tre försök per uppgift. Funktionen `operator_retry_stopped` är endast för en uttryckligt utredd operatörsåtgärd, aldrig en automatisk väg runt försöksgränsen. Efter ett bestående fel eller osäkert ändringsutfall ska körningen spara arbetsläget och rapportera. Stanna nya uppgifter när körningens tidsgräns nås. Behåll utkast och bevis; hitta inte på en lyckad slutstatus.

## Mätning efter leverans

Indexering och affärsresultat är separata observationer efter `live_verified`. Vänta inte på indexering innan nästa planerade artikel får arbetas fram. Använd befintliga uppföljningar för Search Console. Följ perioder, klick, visningar och riktiga konverteringar med hänsyn till säsong. Affiliate-klick, väntande provision och godkänd provision är olika mått. Ett godkänt bygge eller skickad sitemap är inte bevis för Google-indexering eller intäkt.

## Drift och ändringar i schemat

Det ska finnas exakt en aktiv återkommande samordnare för dessa två sajter. Läs aktuella ChatGPT-uppgifter och databasens cron innan en ersättare skapas. Förändra inte befintlig SEO-bevakning eller kundanskaffning för att starta innehållsarbetet.

Kontrollschemat införs genom en versionshanterad migration. Hönsgården har `drizzle/migrations`; DDL ska därför gå genom projektets registrerade migrationsflöde, inte en oregistrerad SQL-fråga. Senare körningar får läsa och anropa redan installerade funktioner men ska inte skapa tabeller, ändra behörigheter eller reparera schema på eget initiativ.
