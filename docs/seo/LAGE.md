# SEO-läge Hönsgården

Uppdaterad 2026-12-02 av Claude (arbetsomgång 1). Kompletterad 2026-12-05 med publiceringen av vinterguiden, en rättelse och läget för de tekniska fynden. Bygger vidare på [VAR-2027-SEO.md](../VAR-2027-SEO.md) och [content/editorial/README.md](../../content/editorial/README.md). Ändringar loggas i [ANDRINGSLOGG.md](ANDRINGSLOGG.md).

Märkning: **V** = kontrollerad 2026-12-02, **T** = tidigare uppgift som inte är kontrollerad i dag, **?** = okänd.

## Läget 2026-12-28 (ChatSEO)

Search Console via ChatSEO, 2026-11-27 – 2026-12-24 mot de 28 dagarna före: 405 klick (−23 %), 26 632 visningar (+9 %), position 7,4.

- **`/blogg/bast-honsras-sverige` står för mer än halva tappet:** 97 → 26 klick. Visningarna gick från 813 till 178 i veckan från 30 november, samma dag som titeln byttes från "Vilka hönsraser passar bäst i Sverige?" till "Bästa hönsrasen för nybörjare i Sverige". Tiden stämmer, men orsaken är inte bevisad: sidan låg på 335–409 visningar i veckan också i oktober. En uppdatering som breddar sidan igen ligger i `content/editorial/updates/bast-honsras-sverige/`.
- **Delning mot raslistan:** `/honsraser-lista` äger "hönsraser" och "hönsraser a ö". Bästa-guiden hjälper besökaren att välja.
- **Brahma är redan löst.** `/blogg/brahma-hons` leder med 301 till `/honsraser/brahma`. Google läste bloggadressen senast 2026-11-28. Följ inte ChatSEO:s förslag om en omdirigering åt andra hållet, det ger en slinga.
- **`/priser` är okänd för Google** enligt inspektionen 2026-12-27, trots sitemap och länk från startsidan. Begär indexering i Search Console.
- **Domänen har DR 3 och 12 länkande domäner.** Länkar från föreningar, uppfödare och lokalpress behövs för bredare sökord.

Baslinje för bästa-guiden: 26 klick, 1 211 visningar, position 9,7. Jämför 28 dagar efter att Google har läst om sidan.

## Annonslänkar 2026-12-28

- **Utgångsläge:** 65 registrerade klick på 90 dagar, varav 5 de senaste 28, från besökare som godkänt mätning. Flest på vattenautomat, bästa hönsraser, brahma och kalkben. Provision syns bara i Adtraction.
- **Ny köpguide** `/blogg/aggklackningsmaskin`: "äggkläckningsmaskin" 590 och "äggkläckare" 1 000 sökningar i månaden (ChatSEO). Ingen sida i topp 3 jämför modeller med pris.
- **Produktrutan** visar bild och pris ur butikens flöde. Priset döljs när flödet är äldre än tre dagar. Rutan finns på 20 guider, tidigare 14.
- **Rassidorna** länkar till bestämda produkter, inte till butikens startsida.
- **Utanför med avsikt:** guider om sjukdom och behandling.
- PR #131 (automatiska kort i alla artiklar) är ersatt av den här ändringen. Slå inte ihop den.

## Hönsluckeguiden 2026-12-28

- **Utgångsläge** (ChatSEO, 2026-09-27 – 2026-12-25): 3 klick, 259 visningar, position 7,7. "automatisk hönslucka bäst i test": 44 visningar, position 8,3. Sökvolym per månad: "automatisk hönslucka" 390, "hönslucka" 390, "bäst i test" 110.
- **Ändring:** `/blogg/automatisk-honslucka-jamforelse` var en checklista utan modeller. Den jämför nu sex luckor med pris, även från butiker utan annonsavtal.
- **Annonser:** bara P. Lindberg har en lucköppnare i lager bland våra butiker, och den är dyrast i jämförelsen. Bondens tre varor var slut 2026-12-28. Ett avtal med en butik som säljer kompletta set skulle passa sidan bättre.
- **Priserna i tabellen** är lästa 2026-12-28. Läs om dem före våren.
- Jämför 28 dagar efter att Google har läst om sidan.

## Startsidans hastighet 2026-12-28

- **Utgångsläge** (PageSpeed Insights, mobil, 16:27): riktiga besökare får vänta 2,9 s på det största innehållet (LCP). Gränsen är 2,5 s. Labbvärden: prestanda 95, SEO 92.
- **Ändring:** gårdsbilden för mobil 193 → 76–91 kB, skripten hämtas efter bilden, typsnittsreglerna ligger i sidan och fem "Läs mer" har fått tydlig text.
- **Eget labb, långsamt nät:** bilden hämtad efter 1,9 s mot 3,8 s före. SEO 100.
- Besökarnas siffra i PageSpeed bygger på 28 dagar. Jämför den tidigast 2027-01-25.

## Interna länkar 2026-12-28

- **Utgångsläge:** ingen guide länkade i brödtexten till rasguiden, hönsluckeguiden eller guiden om äggkläckningsmaskiner.
- **Ändring:** 16 guider länkar nu dit. Listorna "Läs vidare" i `honshus-guide`, `regler-hons-sverige` och `hons-varper-inte` saknade länkar och är klickbara.
- **Kvar:** `brahma-hons` påstår egen erfarenhet som avsändaren inte kan styrka. Skriv om den eller sätt ett verkligt namn på den innan den ändras i övrigt.
- Jämför målsidornas position 28 dagar efter ändringen.

## Projektregister

| Uppgift | Värde | Status |
|---|---|---|
| Publik domän | https://honsgarden.se (canonical och robots `index, follow` på startsidan) | V |
| Repo | Ralibali/honsgarden-85030ffc. Ralibali/honsgarden är en äldre kopia utan commits sedan 2026-09-20. | V |
| Produktion | main → Vercel Production (GitHub-deployments). Andra grenar får Preview. | V |
| Artiklar | Ligger i databasen (`blog_posts`). Nya artiklar via `editorial-publisher.mjs`, ändringar via hashskyddad SQL i `content/editorial/updates/`. | V |
| Analys | Search Console via ChatSEO (egendom `https://honsgarden.se/`) fram till 2026-12-02. Nästa uttag ska göras med direkt åtkomst eller export från Search Console, inte via ChatSEO. Den åtkomsten finns inte här ännu. Cookiebannern nämner GA4 och Meta Pixel med samtycke. Ingen åtkomst till GA4 eller Plausible. | V |
| Viktigaste konvertering | Registrering → första flock eller ägglogg → återkommande användning → Plus | T |

## Search Console

Källa: ChatSEO:s GSC-koppling, uttag 2026-12-02. Webbsökning, alla länder och enheter. Sista fullständiga dag: 2026-11-29.

| Period | Klick | Visningar | CTR | Position |
|---|---|---|---|---|
| 2026-11-02 – 2026-11-29 | 503 | 24 967 | 2,01 % | 6,6 |
| 2026-10-05 – 2026-11-01 | 416 | 18 112 | 2,30 % | 6,7 |
| 2026-09-01 – 2026-11-29 (90 d) | 1 467 | 63 598 | 2,31 % | 6,8 |
| 2025-11-02 – 2025-11-29 | inga data i egendomen | | | |

- 65 % av klicken saknar synlig sökfråga. Sidlistan omfattar 148 sidor och frågelistan 672 frågor; uttaget visade de 25 respektive 30 största. Det är alltså inte en fullständig export.
- Varumärkessökningar: 7 klick (1,4 %).
- Mobil står för 82 % av klicken.
- Frågor om app, ägglogg, äggbok, dagbok och hönsapp: 0 rader på 90 dagar. 31 bloggsidor om appar och journaler gav tillsammans 8 klick. Att skriva fler sådana sidor ger inte trafik.
- Rassidor och rasguider står för huvuddelen av klicken. Rasguiderna ändrades 2026-11-30, så effekten syns inte i perioden ovan.

## Kontrollerat i databasen 2026-12-02

Publicerade rader exporterades med arbetsflödet *Affiliate coverage report* (körning [46985945577](https://github.com/Ralibali/honsgarden-85030ffc/actions/runs/46985945577)).

| Slug | Läge |
|---|---|
| foder-till-hons-guide | Uppdateringen är körd (2026-11-30). |
| hons-varper-inte, bast-honsras-sverige | Uppdaterade 2026-11-30. |
| bygga-honshus | **Uppdateringen i `content/editorial/updates/bygga-honshus/` är inte körd.** Innehållet har fortfarande `previous_sha256` a91c9fdb…. |
| kopa-hons | Oförändrad sedan april, 600 ord. |
| brahma-hons | Raden är oförändrad, men `/blogg/brahma-hons` leder nu med 301 till `/honsraser/brahma` (vercel.json på main). |

## Kontrollerat i databasen 2026-12-04

Export med *Affiliate coverage report* 2026-12-04 23:18 UTC (körning [47445713646](https://github.com/Ralibali/honsgarden-85030ffc/actions/runs/47445713646)).

| Slug | Läge |
|---|---|
| nar-minskar-varpningen-hos-hons | Publicerad 2026-12-04 19:33:43 UTC. Texten är `next.html` från PR #133 (sha256 5476d1a5…). |
| bygga-honshus | Uppdateringen är fortfarande inte körd. Innehållet har `previous_sha256` a91c9fdb…. |

## Tekniska fynd

1. **Verktygssidor utan innehåll i HTML.** I en lokal produktionsbyggning av main har `/verktyg/vad-kostar-hons`, `/verktyg/klackningskalkylator`, `/verktyg/aggkalkylator` och `/verktyg/aggregler-vagvisare` rätt titel men bara 21 ord i HTML och H1 "Hönsgården". Innehållet kommer först med JavaScript. Öppna PR #126 och #95 tar upp detta men är inte mergade. **Åtgärd: PR #137** renderar sidorna med React vid bygget. Klart för granskning.
2. **Inaktuell omdirigering i `content/editorial/live-release.json`.** Filen anger `/honsraser/brahma` → `/blogg/brahma-hons`, men main omdirigerar åt andra hållet. Nästa körning av *Editorial live verification* kommer att rapportera fel. Rätta posten till `"/blogg/brahma-hons": "/honsraser/brahma"` när releasen uppdateras. **Rättad i PR #134.** Klart för granskning.
3. **Automatiska länkar i klienten.** `GuideArticle.tsx` länkar ord ur andra artiklars titlar, till exempel "friska" → `/blogg/kopa-hons` och "orsaker" → `/blogg/hons-varper-inte`. `inTextProductLinks.ts` länkar första omnämnandet av en produkt till en annons, även när texten avråder från produkten. Den förrenderade HTML:en saknar dessa länkar, så bara besökare och crawlers som kör JavaScript ser dem. Bör ses över som en separat kodändring med tester. **Åtgärd: PR #135.** Klart för granskning.
4. **Startsidans HTML länkar inte vidare.** Den förrenderade startsidan har fyra länkar: hoppa till innehållet, registrering och två annonslänkar (med `rel="sponsored"`). Meny, sidfot och länkar till raser, blogg och verktyg kommer först med JavaScript (lokal byggning av main och WebFetch 2026-12-02). Google kan hitta länkarna efter rendering, men crawlers som inte kör JavaScript ser dem inte. PR #126 löser inte detta. **Åtgärd: PR #137** lägger in menyn och sidfoten som React renderar dem. Klart för granskning.

5. **Förrenderad HTML ändras bara vid bygge.** Artiklarna förrenderas när Vercel bygger, så ett bygge som körs före SQL:en serverar den gamla texten tills nästa bygge. Vinterguiden blev rätt eftersom bygget efter mergen av PR #133 startade 19:34:20 UTC, efter databasändringen 19:33:43 UTC. **Åtgärd: PR #134** gör ordningen till en del av flödet: databasen kontrolleras först, sedan startas ett nytt bygge, och sist kontrolleras HTML-svaret och sidan i en webbläsare.

## Arbetsomgång 1: vinterartikeln

Se ANDRINGSLOGG.md. Kort: `/blogg/nar-minskar-varpningen-hos-hons` får ny titel, korta svar och källor. Ändringen ligger som hashskyddad uppdatering i `content/editorial/updates/nar-minskar-varpningen-hos-hons/` och **publicerades i databasen 2026-12-04**. Se ändringsloggen för de slutliga tilläggen. Stycket om kala fläckar återger bara en av två källor. En rättelse ligger som ny hashskyddad uppdatering i samma mapp och är inte publicerad. Vilka påståenden som fortfarande behöver granskas av en människa står i `GRANSKNING.md` i samma mapp.

## Prioriterade åtgärder

| # | Åtgärd | URL | Belägg | Insats | Risk |
|---|---|---|---|---|---|
| 1 | Kör SQL för bygga-honshus efter rättelserna i faktagranskningen | /blogg/bygga-honshus | Förberedd 2026-11-29, inte körd (export 2026-12-04) | Liten | Låg, hashskyddad |
| 2 | Granska och kör rättelsen av vinterartikeln | /blogg/nar-minskar-varpningen-hos-hons | Publicerad 2026-12-04. Källorna om kala fläckar är oeniga. | Liten | Låg, hashskyddad |
| 3 | Granska PR #137 (verktyg och startsidans meny i HTML). Stäng #95 och dela upp #126. | /verktyg/*, / | Tekniska fynd 1 och 4 | Granskning | Låg |
| 4 | Bygg ut köpguiden inför vårens hönsköp (pris, var man köper, checklista, registrering) | /blogg/kopa-hons | 600 ord, inte indexerad vid ChatSEO:s kontroll i november | Medel | Låg |
| 5 | Granska PR #135 (automatiska länkar) | alla artiklar | Tekniskt fynd 3 | Granskning | Medel, påverkar annonsintäkter |
| 6 | Utvärdera rasguiderna från 2026-11-30 | /honsraser/* | Ändrade 2026-11-30 | Liten | Ingen |
| 7 | Undersök överlapp mellan rasöversikterna | /honsraser-lista, /blogg/bast-honsras-sverige | Båda visas för "hönsraser" och "svenska hönsraser" | Liten | Ingen |

## Mätplan för vinterartikeln

- Baslinje 2026-11-02 – 2026-11-29: 22 klick, 1 427 visningar, CTR 1,54 %, position 6,1. "värper höns på vintern": 37 visningar, 0 klick, position 4,2. "hur länge värper en höna": 30 visningar, 1 klick, position 6,6. 83 % av visningarna saknar synlig fråga.
- Hypotes att följa upp: en titel och korta svar som motsvarar vinterfrågorna ger högre CTR utan att positionen sjunker. Underlaget är litet: 1 427 visningar gäller hela sidan, och huvudfrågan "värper höns på vintern" hade 37 visningar och inga klick. Länken till `/agglogg` kan ge fler starter av äggloggen från artikeln.
- Direkt efter publicering: HTTP 200, ny titel och H1, canonical, texten i HTML-svaret, länkarna fungerar.
- Effekt: publicerad 2026-12-04. Jämför 28 dagar efter att Google har läst om sidan mot baslinjen, alltså tidigast i början av januari 2027. Jämför CTR och position per fråga. Vinterfrågorna ökar i december och minskar mot våren, så klick ensamt säger lite.
- Konvertering: klick på länken till `/agglogg` och registreringar från artikeln. Kräver åtkomst till GA4 eller Plausible, som saknas i denna omgång.

## Förslag på veckorytm

- Måndag: hämta GSC för 28 dagar mot föregående 28 och uppdatera tabellen ovan.
- Tisdag–torsdag: en avgränsad åtgärd med PR och granskning.
- Fredag: kontrollera det som har publicerats på de publika URL:erna.
- En gång i månaden: jämför `content/editorial/updates/` och `live-release.json` med en databasexport, så att förberett och publicerat inte blandas ihop.

Befintliga uppföljningar: arbetsflödet *Editorial live verification* och den återkommande redaktionella uppgiften i `content/editorial/README.md`. Ingen ny schemaläggning är skapad.

## Portföljregister 2026-12-02

| Projekt | Domän | Repo | Publicering | Data | Läge |
|---|---|---|---|---|---|
| Hönsgården | honsgarden.se (V) | honsgarden-85030ffc (V) | main → Vercel (V) | GSC via ChatSEO (V) | Vinterguiden publicerad 2026-12-04. Rättelse och PR #134, #135 och #137 klara för granskning. |
| Odlingsdagboken | odlingsdagboken.com (V) | garden-magic-bloom (V) | Lovable-hosting (T) | Ingen GSC-åtkomst | Såkalender 2027 live med innehåll i HTML (V). PR #44 öppen sedan 2026-11-11. |
| Updro | updro.se (V) | updro (V) | main → Vercel (V) | Ingen GSC-åtkomst | Stor SEO-omläggning 2026-11-30. Bygget hämtar data ur databasen och går inte att köra här. |
| Aurora Transport | auroratransport.se (V) | aurora-k (V) | main och Lovable-publicering är separata steg (V) | Ingen GSC-åtkomst | PR #67 (SEO vecka 1) väntar på godkännande |
| Aurora Media | auroramedia.se (repo) | aurora-media-lead-generation (V) | vercel.json finns (T) | ? | Inte kontrollerad live |
| Bergs Slussar Glamping | goglampingsweden.se (repo) | g-ta-kanal-glamping (V) | ? | ? | Bokningsflödet ändras just nu; inga SEO-ändringar |
| StayBoost | stayboost.se (repo) | stayboost-guest-flow (V) | Dockerfile, DEPLOY.md (T) | ? | Aktiv utveckling; inga SEO-ändringar |
| Cykelhjälpen | cykelhjalpen.se (repo) | cykelhjalpen (V) | vercel.json (T) | ? | Affärsmodellen ska kontrolleras först |

"repo" betyder att domänen kommer från canonical i repot men inte är kontrollerad live i dag.
