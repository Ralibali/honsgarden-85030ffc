# Hönsgården: enklare första besök och vardag

Datum: 10 december 2026.

## Syfte och designunderlag

Beställningen är ett omtag med Juice med fokus på enkelhet: en ny besökare ska kunna prova kärnfunktionen tidigt, och en återkommande medlem ska nå dagens ägg direkt. Befintliga gårdsbilder och självhostade typsnitt återanvänds.

Granskade Juice-generationer: `gen_fmijYzU3XpWwhol2_XtWGGWa` (korrigerad startsida) och `gen_TJq9TnYqdS8ru3oHvj5arMKh` (Idag). Den första startsidesriktningen underkändes eftersom den sköt provfunktionen långt ned och innehöll påhittade funktioner. Mallarnas exempelvärden, logotyptext och statiska sparstatusar har ersatts med verkliga produktbegrepp och appdata där användaren är inloggad.

## Ändrat beteende

- Startsidan prioriterar Prova direkt. Provkortet ligger intill introduktionen på dator och före gårdsbilden på mobil. Fyra funktionsingångar ersätter upprepade funktions-, målgrupps- och säljblock. Övriga funktioner har kvar sina länkar i en öppningsbar del.
- Det tidigare tidiga Plus-erbjudandet som täckte mobilens nederkant renderas inte på startsidan. Gratis och Plus visas som två alternativ, med månad och år hämtade från PLANS och separata fungerande vägar till registreringen.
- Ägg, hönsprofiler och bokningsexempel på startsidan använder lokalt exempeldata. Det görs inga bokningar, betalningar eller skrivningar till användarkonton. Befintlig samtyckesstyrd analytics mäter användning och registreringsövergång.
- Idag har ett kompakt fotografiskt sidhuvud och äggloggen först. +1 ägg behåller den befintliga sparfunktionen; Ange antal öppnar det befintliga registreringsformuläret. Kortets demo visar inga länkar till verklig äggregistrering.
- Kom-igång ligger som en öppningsbar nästa-steg-rad efter äggkortet. Sysslor, viktiga gårdspåminnelser och äggboden är tydliga ingångar. Senaste 7 dagarna är huvudöversikten; kalendervecka, månad och insikter finns i detaljer.
- Nollregistrering och ologgad dag har olika status. Tidigare skydd för offline, kontoisolering, sparstatus, fokus och datumval är bevarade.
- Prerender återanvänder hela den synliga startsideskomponenten och samma FAQ-källa. En H1, en provyta och interna länkar finns i första HTML-svaret. FAQ och fler funktioner fungerar utan JavaScript; de interaktiva provkontrollerna behöver JavaScript.

## Dokumenterat beslut om CSS-budget

Efter säker rensning av gamla, orefererade startsidesregler och förenkling av CSS ökar den sammanlagda CSS-storleken från 61 719 till 63 675 gzip-byte jämfört med den granskade, opublicerade iterationen `8e7d6df`: 1 956 byte.

| Projektets budgetmått | 8e7d6df, opublicerad | Nytt omtag |
| --- | ---: | ---: |
| Entry-JS | 150 KB | 146 KB |
| Sammanlagd CSS | 60 KB | 62 KB |
| Samlat laddningsmått | 347 KB | 345 KB |

Mätaren summerar avrundad gzip-storlek per fil. Laddningsmåttet summerar entry, vendor, UI och samtliga CSS-chunkar; det är inte en mätning av faktisk nedladdningstid, Core Web Vitals eller första skärmvisning. Dessa siffror är inte en SHA-verifierad jämförelse med den publicerade webbplatsen.

Beslutet är att ändra endast CSS-delgränsen från 60 till 62 KB för detta beställda omtag. Den nya gränsen motsvarar det verifierade bygget och lämnar inte en större reserv för framtida ökningar. Den sammanlagda gränsen 420 KB och alla JavaScript-gränser är oförändrade. Mätmetoden är oförändrad. Båda budgetfilerna (TS och MJS) hålls i synk.

Säkra besparingar gjordes före beslutet: 251 gzip-byte togs bort från index-CSS utan ändrade designvärden. Att exkludera tester och alla sju TSX-filer utan produktionsväg från Tailwinds skanning skulle bara spara 100 byte; ingen ny speciallista eller skanningsändring infördes. Ytterligare ändringar i orelaterade appdelar görs inte för att dölja designkostnaden.

## Verifiering och publiceringsstatus

- Full testkörning: 214 testfiler, 1 729 godkända tester.
- Senare riktad slutkontroll: 15/15 för provyta, prerender och prestandabudget. Provytans 5 tester omfattar fokus efter flikbyte och när äggräknaren nått sin gräns.
- Riktade dagliga flöden: 86/86. Prerender/SEO: 30/30. Dessa är delmängder och ska inte summeras med fullkörningen.
- TypeScript-projektbygge och ESLint för ändrade TSX-filer passerar.
- Full produktionsbuild, SEO-kontroll och route-inventory passerar.
- Prestandakontrollen passerar med den dokumenterade CSS-gränsen 62 KB; samlat laddningsmått är 345 KB av 420 KB.
- Kaskaden granskades mot den senare polishfilen i ljust och mörkt läge. Onboardingradens fokusmarkering fick högre specificitet för att inte klippas.

Juiceunderlagen är visuellt granskade. Granskningswebbläsaren fick HTTP401 vid åtkomst till lokal förhandsvisning, så den integrerade appens visuella slutkontroll återstår i publicerbar preview. Ändringarna är inte publicerade vid denna antecknings tillkomst: automatisk godkännandekontroll stoppade GitHub-pushen och uttryckligt godkännande för destinationen inväntas.
