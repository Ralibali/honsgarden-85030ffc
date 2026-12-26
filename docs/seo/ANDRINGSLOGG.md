# SEO-ändringslogg Hönsgården

En rad per meningsfull ändring. Status följer stegen förberett → klart för granskning → publicerat → verifierat live → indexeringsstatus kontrollerad.

## 2026-12-26 – Rättelser i 17 artiklar och öppen kläckningskalender

| Fält | Innehåll |
|---|---|
| Urval | Alla 144 publicerade artiklar söktes igenom efter läkemedel, regler, påstådd egen erfarenhet och ”bäst i test”. 74 av dem leder om och är inte ändrade. |
| Läkemedel | `hons-varper-inte` rådde till receptfritt Flubenol, som i Sverige är godkänt för hund och katt. `kalkben-hos-hons` rådde till Tenutex, som är godkänt för människor. `kravproblem-hos-hons` rådde till olja i näbben och ett namngivet kattläkemedel. |
| Regler | `regler-hons-sverige`, `honshus-2026-kompletta-kopguiden`, `/guider/registrera-hons-jordbruksverket` och äggregler-vägvisaren sa att registreringen är gratis. Årsavgiften är 120 kronor för 2025 och 2026. `registrera-hons-jordbruksverket` hade fel startdatum. Två artiklar använde skyddsnivåer som Jordbruksverket inte använder. |
| Trovärdighet | 12 artiklar påstod egen erfarenhet, till exempel ”10+ års erfarenhet” eller ”femton år”, utan namngiven författare. Påståendena är borttagna. ”Bäst i test” utan test är borttaget ur fem artiklar. Länkar till Granngården, som saknar avtal, är borttagna i fyra av dem. |
| Kläckningskalendern | `/klackningskalender` hade 856 visningar och 6 klick på 90 dagar (ChatSEO, 25 september–23 december 2026) men ingen kalender. Nu väljer besökaren startdatum och får dag 0–21 med datum, utan konto. |
| Filer | `content/editorial/updates/<slug>/` för varje artikel, `src/components/tools/HatchCalendar.tsx`, `src/lib/tools/hatchCalendar.ts` |
| Källor | Jordbruksverket, Livsmedelsverket, EU:s databas över djurläkemedel, Läkemedelsverkets bipacksedel för Tenutex och Tennessee Department of Agriculture. Länkarna står i artiklarna. |
| Granskning av sakkunnig | Inte gjord. En veterinär bör läsa `kravproblem-hos-hons` och `kalkben-hos-hons`. |
| Status | Klart för granskning. SQL är inte körd. |
| Uppföljning | `/klackningskalender`: visningar, klick och position fyra veckor efter publicering. |

## 2026-12-05 – Byggguiden för hönshus

| Fält | Innehåll |
|---|---|
| URL | https://honsgarden.se/blogg/bygga-honshus |
| Tidigare läge | Cirka 480 ord, påstådd egen erfarenhet, "bäst i test" i taggar och metatitel, sponsrad länk utan avtal. Databasen hade den texten enligt exporten 2026-12-04 (körning 47445713646, sha256 a91c9fdb…). |
| Ändring | Byggguiden förbereddes 2026-11-29. Faktagranskad 2026-12-04–05: kommunens tillstånd, minimimått, dagsljus, utfodring under tak och elstötar bygger nu på Länsstyrelsen i Västmanland och 2 kap. 16–17 §§ djurskyddsförordningen. Sittpinnarna följer sittpinneguiden. Generella råd om oisolerade hus och ångspärr samt obekräftade apppåminnelser är borttagna. Elsäkerhetsverkets vägledning är länkad. |
| Filer | `content/editorial/updates/bygga-honshus/` (`next.html`, `update.json`, `GRANSKNING.md`) |
| Verifiering | `node scripts/editorial-update.mjs check` godkänd. Lokalt med verifieringsskriptet från PR #134: SQL inte körd stoppar, bygge före SQL stoppar, nytt bygge efter SQL godkänt i databas, HTML och Chrome (390 och 1440 px). `verify-seo` godkänd. |
| AI-faktagranskning | Gjord 2026-12-04 och 2026-12-05. Se `GRANSKNING.md`. |
| Mänsklig sakkunnig granskning | Inte gjord. Kvarvarande granskningspunkter och råd som tagits bort eller förtydligats finns i GRANSKNING.md. |
| Status | Publicerad och verifierad på den publika domänen 2026-12-05 09:05 UTC. Indexeringsstatus inte kontrollerad. |
| Publicering | SQL via den autentiserade databasen gav `applied = true` 09:04:07 UTC, följt av [PR #140](https://github.com/Ralibali/honsgarden-85030ffc/pull/140) och nytt produktionsbygge. |
| Verifierat live | Databasens sha256 `420d7302f2cd…`, titel, H1, canonical, granskad text och länkar stämmer. Chromium i 390 och 1440 px, inga sidfel. |
| Uppföljning | Position och klick för "bygga hönshus" cirka fyra veckor efter publicering, med ett uttag direkt från Search Console. |

## 2026-12-02 – Vinterartikeln om värpning

| Fält | Innehåll |
|---|---|
| URL | https://honsgarden.se/blogg/nar-minskar-varpningen-hos-hons |
| Tidigare läge | Titel "När minskar värpningen hos höns under året?", 1 265 ord, inga källor. Meningen om Hönsgården saknade länk och sa att loggning fungerar utan täckning, vilket inte är kontrollerat. Publicerad 2026-08-24, senast ändrad 2026-09-06. |
| Belägg för hela sidan | GSC 2026-11-02 – 2026-11-29 (via ChatSEO): 1 427 visningar, 22 klick, CTR 1,54 %, position 6,1. Siffrorna gäller alla frågor som sidan visades för. 83 % av visningarna saknar synlig fråga. |
| Belägg per fråga | "värper höns på vintern" 37 visningar, 0 klick, position 4,2. "hur länge värper en höna" 30 visningar, 1 klick, position 6,6. "lägger höns ägg på vintern" 19 visningar, 0 klick. Frågorna som den nya titeln riktar sig till står alltså för en liten del av visningarna. |
| Hypotes att följa upp | Titeln och de korta svaren riktar sig till vinterfrågorna. Att de ger fler klick är en hypotes, inte ett belägg: huvudfrågan hade 37 visningar och inga klick. Följ upp CTR och position per fråga och jämför med säsongen, enligt mätplanen i LAGE.md. Om länken till äggloggen ger fler starter av äggloggen går bara att mäta med GA4 eller Plausible. |
| Ändring | Ny titel och metatext. Korta svar först. Nya avsnitt om hur länge en höna värper, när äggen kommer tillbaka och extraljus. Sex källor i texten (Oregon State, University of Arizona, University of Wisconsin, University of Florida, Penn State, Jordbruksverket). Länkar till de närliggande artiklarna så att de inte konkurrerar om samma frågor. Länk till `/agglogg`, ett fiktivt tvåveckorsexempel och en direktväg till registreringen i appen. 1 789 ord. |
| Filer | `content/editorial/updates/nar-minskar-varpningen-hos-hons/` (`previous.html`, `next.html`, `update.json`) |
| Export | Arbetsflödet *Affiliate coverage report*, körning 46985945577, 2026-12-02 22:33 UTC. `previous_sha256` 9427c58b…. |
| Verifiering | `node scripts/editorial-update.mjs check` godkänd. Lokal produktionsbyggning mot en lokal kopia av de exporterade raderna: förrenderad HTML har ny titel, H1, metatext, canonical, `index, follow`, Article-schema med nytt `dateModified`, nio H2 och alla länkar. Ingen FAQPage läggs till. Mobil 390 px och desktop 1 280 px i Chrome utan horisontell scroll. Efter den sista byggningen ändrades en mening om orsakerna till att höns inte värper; den kontrollerades i klientrenderingen och med `editorial-update.mjs check`. Fullständig byggning stoppade i `verify:seo` eftersom den lokala kopian bara innehöll sju artiklar; det gäller inte produktion. |
| AI-faktagranskning | En separat Claude-agent granskade 2026-12-03 varje påstående mot de sex källorna. Alla hänvisningar pekar på rätt källa. Tre formuleringar gick längre än källorna och är rättade: att de flesta höns värper på vintern, att en höna aldrig värper mer än ett ägg per dygn och dagslängden i norr kring jul. Mindre förslag om lux, skalkvalitet, fjäderplockning, frusna vattenkärl och ordval är också införda. Meningen om kala fläckar återger bara Oregon State. Den rättas i posten 2026-12-05 nedan. |
| Mänsklig sakkunnig granskning | Inte gjord. Nio påståenden som en veterinär eller annan sakkunnig bör läsa står i `content/editorial/updates/nar-minskar-varpningen-hos-hons/GRANSKNING.md`. |
| Upptäckt under verifieringen | Klientens produktlänkar gjorde ordet "värmelampa" i meningen "inte en värmelampa" till en annonslänk. Texten är omskriven så att ordet bara står i den interna länken. Se tekniskt fynd 3 i LAGE.md. |
| Status | Publicerad i artikelns databas 2026-12-04. Den hashskyddade uppdateringen gav `applied = true`. Separat kontroll av den publicerade raden bekräftade titel, tvåveckorsexempel och 1 789 ord. |
| Databasen efter publicering | Export 2026-12-04 23:18 UTC (körning [47445713646](https://github.com/Ralibali/honsgarden-85030ffc/actions/runs/47445713646)): `updated_at` 19:33:43 UTC, sha256 5476d1a5…. Det är `next.html` från PR #133 utan avslutande radbrytning, som `editorial-update.mjs` räknar den. |
| HTML efter publicering | Produktionsbygget efter mergen av PR #133 startade 19:34:20 UTC, efter databasändringen. HTML-svaret hade ny titel och H1, tvåveckorsexemplet, canonical och länken till registreringen (WebFetch 2026-12-05). |
| Verifierat live | 2026-12-04 23:58 UTC med *Editorial live verification* från PR #134 (körning [47450627035](https://github.com/Ralibali/honsgarden-85030ffc/actions/runs/47450627035)): databasraden har den granskade texten, HTML-svaret har rätt H1 och canonical, och sidan i Chrome har rätt titel, H1 och text i 390 och 1440 px utan sidfel. Indexeringsstatus är inte kontrollerad. |
| Publicering | `node scripts/editorial-update.mjs sql nar-minskar-varpningen-hos-hons` kördes via den autentiserade Lovable-databasanslutningen. Nya uppdateringar följer flödet i `content/editorial/README.md`: SQL, nytt produktionsbygge och sedan *Editorial live verification* (PR #134). |
| Uppföljning | Direkt: kontrollera den publika URL:en. Effekt: cirka fyra veckor efter publicering, mot baslinjen ovan. Säsongen påverkar, se mätplanen i LAGE.md. |

## 2026-12-05 – Rättelse om ruggning och kala fläckar

| Fält | Innehåll |
|---|---|
| URL | https://honsgarden.se/blogg/nar-minskar-varpningen-hos-hons |
| Tidigare läge | Den publicerade texten säger: "Kala fläckar beror enligt Oregon State nästan alltid på fjäderplockning och inte på ruggning." |
| Belägg | Källorna säger olika saker. Oregon State skriver att ruggning inte ger avgränsade kala fläckar. University of Arizona skriver att en del hönor tappar fjädrar fläckvis under ruggningen. Meningen återger bara den ena källan och låter fjäderförlustens utseende avgöra orsaken. |
| Ändring | Stycket redovisar båda källorna, säger att utseendet inte räcker för att avgöra orsaken och anger vad man ska titta efter. Arizonas råd om mer protein under ruggningen är tillagt. Raden om när källorna kontrollerades anger den nya kontrollen. Titel, metatext och länkar är oförändrade. 1 920 ord. |
| Filer | `content/editorial/updates/nar-minskar-varpningen-hos-hons/` (`previous.html` är den publicerade texten, `next.html`, `update.json`, `GRANSKNING.md`) |
| Export | Körning 47445713646, 2026-12-04 23:18 UTC. `previous_sha256` 5476d1a5…, `next_sha256` a570293c…. |
| Verifiering | `node scripts/editorial-update.mjs check` godkänd. |
| AI-faktagranskning | Stycket kontrollerat 2026-12-05 mot källtexterna från Oregon State och University of Arizona. |
| Mänsklig sakkunnig granskning | Inte gjord. Rad 6 i GRANSKNING.md (vad man ska titta efter vid kala fläckar) bör läsas av veterinär eller erfaren fjäderfärådgivare. |
| Status | Publicerad och verifierad på den publika domänen 2026-12-05 09:05 UTC. Indexeringsstatus inte kontrollerad. |
| Publicering | SQL via den autentiserade databasen gav `applied = true` 09:03:07 UTC, följt av [PR #139](https://github.com/Ralibali/honsgarden-85030ffc/pull/139) och nytt produktionsbygge. |
| Verifierat live | Databasens sha256 `a570293c6740…`, titel, H1, canonical, granskad text och länkar stämmer. Chromium i 390 och 1440 px, inga sidfel. |
