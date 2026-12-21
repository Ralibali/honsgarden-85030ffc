# Hönsgården: mobilstartsida efter återställd dashboard

Datum: 10 december 2026.

## Beställning och avgränsning

Användaren bad att dashboarden skulle återställas till versionen tidigare samma dag och att den publika mobilstartsidan skulle göras om med Juice. Återställningen är separat publicerad i PR #178, main `000018493f45cb38449392c604ac58be99191fb5`. Denna ändring utgår från samma träd och ändrar startsidan. De femton återställda dashboardfilerna är oförändrade, liksom appens typsnitt och sparfunktioner.

Den äldre granskningen JUICE_SIMPLICITY_REVIEW_2026-12-10.md beskriver det tidigare omtaget och är historik. Dashboarddelen i det omtaget har återställts enligt användarens instruktion.

## Design och beteende

Visuellt underlag: Juice `gen_GlDdYgF2dIVbNr-uvJ4AeoLj`. En tidigare ny generation underkändes. Det valda underlagets fotografiska hero, varma bakgrund, Lora-rubriker, DM Sans, dämpad lila och öppna funktionsrader har anpassats till den verkliga produkten.

- Den befintliga gårdsbilden ligger först. Menyn och inloggningen ligger över bilden; mobilmenyn behåller tangentbord, Escape, klick utanför och fokusbeteende.
- En fungerande provgård innehåller ägg, hönsprofiler och bokningsexempel. Provfunktionen använder enbart lokalt exempeldata. Inga riktiga bokningar, betalningar eller kontoskrivningar görs.
- Upprepade kortinramningar har tagits bort. Priserna hämtas fortfarande från PLANS, och FAQ, guider, registreringsvägar och samtyckesstyrd analytics behålls.
- Ny sidfot på startsidan använder samma gårdsbild och befintlig nyhetsbrevsfunktion. Andra publika sidor behåller sin navigation och sidfot.
- Huvudinnehållet är synligt från första renderingen. Juice-underlagets dolda entréanimationer används inte. Prerender använder rätt navigation för respektive route och samma scope som startsidans klientversion.
- Självhostade OFL-typsnitt använder egna familjenamn för att inte ändra appens typografi. De tre nya fontfilerna är sammanlagt 80 836 byte före överföringskomprimering och laddas efter behov. Licenser och ursprung finns i public/fonts.

## Uttryckligt beslut om CSS-budget

Den faktiska produktionsbuilden jämfördes med den lokalt verifierade dashboardåterställningen som publicerades i PR #178. Samma Node gzipSync och oförändrade mätskript används.

| Mått | Återställd dashboard och tidigare startsida | Ny mobilstartsida |
| --- | ---: | ---: |
| Sammanlagda CSS-byte, gzip | 63 979 | 65 045 |
| CSS enligt projektets avrundade mått | 62 KB | 63 KB |
| Entry-JS | 146 KB | 146 KB |
| Samlat laddningsmått | 345 KB | 346 KB |

Skillnaden är 1 066 gzip-byte. Säker rensning av ärvda och dubbla regler gjordes före beslutet. En oberoende genomgång fann inga ytterligare stora, oanvända publika stilmallar som kunde tas bort utan att riskera pris-, blogg- eller appvyer. Gamla home-v2-filer ingår redan inte i bygget.

Beslut: CSS-delgränsen ändras uttryckligen från 62 till 63 KB för den beställda mobilstartsidan. Ingen extra reserv läggs till. Den sammanlagda gränsen 420 KB, alla JavaScript-gränser och själva mätmetoden behålls. Båda budgetfilerna är uppdaterade. Att flytta CSS utanför mätningen eller ändra återställda appstilar för att dölja tillägget görs inte.

Mätaren summerar avrundad gzip-storlek per CSS-fil, inklusive senare laddade delar. Det samlade måttet summerar entry, vendor, UI och CSS; det mäter inte faktisk laddningstid eller Core Web Vitals och omfattar inte fontfiler eller fotografier.

## Lokal verifiering före preview

- 35 riktade tester för provgård, prerender, ämnessidor och analytics passerade. Ytterligare 5 tester för budgetutvärderaren passerade.
- TypeScript-projektbygge och riktad lint passerade.
- Full produktionsbuild, redaktionella förkontroller, SEO och route-inventory passerade.
- Faktisk prestandagrind: CSS 63/63 KB, samlat mått 346/420 KB.
- Separat kodgranskning av routing, CSS-scope, prislänkar och återställda dashboardfiler fann ingen blockerande regression.

Visuell kontroll av den integrerade previewn och GitHub-kontroller återstår vid denna antecknings tillkomst och ska vara klara före merge. Produktionsstatus redovisas i PR:en.
