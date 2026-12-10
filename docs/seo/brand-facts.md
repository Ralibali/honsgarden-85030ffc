# Hönsgården: produktfakta för webb och sök

Kontrollerat 10 december 2026 mot `main` på `7a6f0640ed38de56d9b7b151c16c2e3caecf5315` och den här ändringens publika texter. Tabellen skiljer funktioner och visningspriser från faktisk betalning. Kontrollera källorna igen före nästa ändring av erbjudandet.

| Uppgift | Verifierat underlag | Källa |
| --- | --- | --- |
| Namn och domän | Hönsgården, `https://honsgarden.se` | [Gemensam beskrivning](../../src/data/brandDescription.mjs), [publik startsida](https://honsgarden.se/) |
| Ansvarig verksamhet | Aurora Media AB, org.nr 559272-0220 | [Om-sidan](../../src/pages/About.tsx) |
| Målgrupp | Svenska hönshållare som vill logga ägg, följa sin flock och räkna på foderkostnaden | [Gemensam beskrivning](../../src/data/brandDescription.mjs) |
| Gratisversion | Äggloggning, upp till tio hönor, hälsologg, grundstatistik och dagbok enligt den publika planjämförelsen | [Planjämförelse](../../src/components/PublicPricing.tsx) |
| Plus på webben | 39 kr per månad eller 299 kr per år; prissidan anger inklusive moms | [Plankatalog](../../src/lib/entitlements.ts), [prissida](../../src/pages/Prices.tsx) |
| Provperiod | Nya konton erbjuds sju dagars Plus utan kortuppgifter vid registrering | [Prissida](../../src/pages/Prices.tsx), [registrering](../../src/pages/Login.tsx), [registreringsmigration](../../supabase/migrations/20260823180000_fix_signup_trial_grant.sql) |
| Foderkalkylator | Publik beräkning på `/foderkostnad-hons`, utan konto | [Kalkylator](../../src/components/FeedCostCalculator.tsx) |
| Foderjournal | Sparade foderinköp och uppföljning i appen kräver Plus | [Fodersidan med PremiumGate](../../src/pages/Feed.tsx), [behörighetsgrind](../../src/components/PremiumGate.tsx) |
| Native-köp | Apple eller Google visar pris och period i sitt köpflöde | [Villkor](../../src/pages/Terms.tsx), [Plus](../../src/pages/Premium.tsx) |

Plankatalogen innehåller visningspriser. Webbcheckout använder serverns pris-ID:n. Den här kontrollen har inte läst Stripe live eller gjort ett köp. Nya prisuppgifter måste stämma med både katalog, prissida och checkout innan de används i text eller strukturerade data.

## Ändringen den 10 december

Foderlandningen visar nu vid registreringslänken att kalkylatorn är gratis och att foderjournalen ingår i Plus. Länken till [priser](https://honsgarden.se/priser) låter läsaren jämföra planerna före registrering. Samma text används i React och i HTML som skapas vid bygget.

Äggguidens inloggningsflöde, fodermängdsberäkningen och bloggartiklarna har egna öppna PR:er. Kontrollera deras status innan en ny ändring görs på samma yta. Den här omgången lämnar deras innehåll och flöden till respektive granskning.

## Uppföljning

1. Spara baslinjen från Search Console i projektets privata arbetsunderlag: exakt URL, sökfrågor, period, klick, visningar och position. Lägg inte kontodata i detta publika repo.
2. Notera publicerad commit och datum först när `/foderkostnad-hons` visar rätt text och länken till `/priser` fungerar.
3. Följ registrering med befintliga `sign_up`- och `signup_completed`-definitioner. Det senare bevisar inte bekräftad e-post eller första användning. Se [mätdefinitionerna](../analytics-ga4.md).
4. Bedöm faktisk användning med bekräftade sparningar, till exempel `egg_log_saved`, samt behörigt lästa produktdata. Blanda inte demoanvändning, klick och sparade poster.
5. Jämför samma sökfrågor efter tillräcklig datamängd. Registreringar och användning behövs för att bedöma nyttan; en låg CTR ensam motiverar inte en omskrivning.

GA4 kräver samtycke. Uteblivna händelser före samtycke får inte återskapas eller tolkas som att användaren inte gjorde något. Den här omgången lägger inte till någon mätleverantör eller nya händelser.

## Underlag för innehåll

Använd produktens verkliga funktioner, offentliga planvillkor och egna dokumenterade exempel. Märk räkneexempel som exempel. Publicera inte användarantal, kundresultat eller påstådda AI-rekommendationer utan kontrollerbart underlag. Använd befintlig sida för samma sökintention innan en ny URL skapas.
