# Användarresan – genomgång 2026-12-09

Granskningen utgår från `c14fc88` och Juice-underlaget för hela resan. Befintliga komponenter, färger, typsnitt, priser och domänstyrt språk behålls. Juice används för tydligare formulär, synliga statusmeddelanden och återhämtning efter fel. Dess exempeldata och påståenden om planer, drift eller lagring förs inte över till produkten.

## Områden och verifiering

| Område | Granskat och ändrat | Verifiering |
| --- | --- | --- |
| Publikt | Startsida, `/demo`, `/priser`, `/blogg`, `/marknad`, `/butik` och okänd route. Befintlig struktur fungerar på mobil. | Chromium med 390 px bredd; laddning, JavaScript-fel och horisontell overflow. |
| Konto | Login, registrering, återställning och e-postbekräftelse. Formulären visar bestående fel; länkutskick kontrollerar Supabase-returens `error`. Glömt lösenord stöder Enter och webbläsarens e-postvalidering. Ny, uttrycklig handling för att skicka bekräftelselänk. | Automatisk regression samt browser: fel → återförsök → neutralt inkorgsbesked. Inget konto avslöjas genom beskedet. |
| Destination efter login | Skyddad app-länk följer med till login. Endast lokala `/app`-vägar accepteras som `returnTo`; explicit plan och etablerade verktygslänkar prioriteras. OAuth behåller befintlig callback och använder tabblokal destination med 15 minuters giltighet. Native Google/Apple fångar destinationen före asynkron sessionväxling. | Browser: `/app/hens?create=hen#details` → login → rätt sida och öppen dialog; extern destination avvisas. Tester täcker kodade separatorer, utgången destination, planprioritet, logout-rensningens hjälpfunktion och fördröjda svar efter avmontering. |
| Onboarding och vardag | Dashboard, ägg, hönor, dagbok, foder, sysslor, påminnelser, hälsa och inställningar. Hönor/foder/påminnelser/hälsa skiljer läsfel från tom historik. Flock- och hönsformulär får kopplade etiketter och bestående sparfel. Foder sparas via formulär med validerat pris/vikt. | Tomma och fyllda API-fixtures på mobil. Regression för läsfel → återförsök och befintligt flockval/stora flockar. Hälsans fel får inte visas som utebliven karens. |
| Delade statusar och dialoger | `QueryNotice` ger samma tydliga fel- och laddningsstatus med återförsök. `SuspenseFallback` annonserar status. Dialoger har begränsad dynamisk höjd, intern skroll och mobilmarginal. `PageHeader` respekterar reducerad rörelse. | Lägg-till-höna på 390 × 560: hela formuläret och Spara nås. Befintlig fokusfälla och stängning används. |
| Plus | Befintlig plan- och betalningslogik granskas. Båda hårda förhandsvisningarna i `PremiumGate` är nu `inert`, så dolda kontroller inte kan nås med tangentbord. | Browser med tangentbord och tester av webb/iOS/Android-erbjudanden. Premium-sidor granskade på mobil och desktop. |
| Admin | Behörighetsfel skiljs från faktiskt nekad åtkomst. Översikt, användare, prenumerationer, feedback, Insikter, Analys och Intäkter har synliga läsfel/återförsök. Feedback-statusfel rapporteras. Rubrikens åtgärder får plats; flikarna krymper inte ihop utan skrollas och är minst 44 px höga. | Separata fixtures för nekad, administratör, misslyckad läsning och tomma listor. Mobilbild efter rättning samt automatiska roll- och listtester. |

Browserpasset omfattar 21 publika/medlemsrutter samt fyllda lägen, fel, admin och interaktioner. Desktopkontroll är gjord vid 1440 px. Slutpasset har inga observerade JavaScript-fel eller horisontell sid-overflow. Mobilens adminflikar granskades visuellt efter rättning, eftersom överlappande flikar inte syns i enbart ett overflow-test.

## Automatiska kontroller

- Full Vitest: **206 testfiler, 1 641 tester godkända**, med `--maxWorkers=2`.
- Fokuserad resa: 13 filer/76 tester; sista auth-kontrollen: 2 filer/27 tester godkända.
- `npx tsc -b --pretty false`: godkänd.
- `npm run lint`: 0 fel, 562 varningar i kodbasen.
- `npm run build`: godkänd inklusive editorial-kontroll, prerender, SEO och routekontroll.
- `npm run test:native-push-db`: godkänd i isolerad testdatabas.
- URL- och innehållsrevision: godkända; befintliga redaktionella varningar kvarstår.
- Prestandabudget: **CSS 60/60 kB, initial laddning 342/420 kB**, entry-JS 145/200 kB, vendor 112/130 kB och UI 25/85 kB. Budgeten har inte höjts. Login-knappar återanvänder `shadow-sm` i stället för en separat specialskugga.

## Praktiska gränser

Browserkontrollerna använder isolerade Supabase-fixtures och blockerar skarpa externa anrop. Inga mejl, betalningar, användarraderingar eller Brevo-synkar utfördes. Inga produktionsdata eller databasscheman ändrades. Native-callbacks och deras händelseordning har regressionstester; ingen ny iOS-/Android-binär har byggts eller installerats i detta arbete. Installerade appar behöver en separat native-release för att få den bundlade webbändringen.

Svenska på `honsgarden.se` och projektets Vercel-domäner samt internationell språkdetektering på localhost/andra internationella domäner är befintligt avsiktligt beteende. Browser-fixtures använder svensk locale när den svenska resan granskas.
