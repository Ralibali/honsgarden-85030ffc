# Butik: publicering med stängd försäljning

Webbklienten kan publiceras medan butikskanalen är stängd. `VITE_AURORA_BUTIK` lämnas oförändrad, så sidfotslänken förblir dold om flaggan inte uttryckligen är `true`. Klienten läser kanalens `opened` från den gemensamma serverfunktionen. Den ändrar inte katalog, saldo, priser, produktbilder eller serverns öppningsgränser.

## Produktion och provbygge

En vanlig Vite-produktionsbuild använder alltid serverkatalogen. `?forhandsvisa=1`, en Vercel-adress och `file:` kan inte slå på provvaror eller simulerad ånger i en sådan build.

Utvecklingsservern tillåter förhandsvisning med `?forhandsvisa=1`. Den separata HTML-fil som butikens CI skapar är ett uttryckligt provbygge: dess esbuild-anrop sätter `import.meta.env.DEV` till `true`, bäddar in befintliga produktbilder och spärrar anrop till butikens API. Den filen är inte produktionsbygget. De befintliga 39 produkterna och deras fotofiler har inte ändrats av denna integration.

## Kassan och ångerflödet

Kassan kräver både godkännande och en villkorsversion från serverns katalog. Ett svar med HTTP 409 hämtar om katalogen och återställer godkännandet. En ny villkorsversion ger ett nytt reservations-ID. Ett transportfel behåller reservations-ID så att ett redan mottaget anrop kan återupptas utan en extra reservation.

Ångerformuläret nås utan appinloggning på `/butik/angra`, även när katalogen är stängd. Ett granskningssteg föregår anropet. Mottagningsbevis visas först när servern svarar med `ok: true`, en positiv heltalstid och ett booleskt `sent`. `sent: false` visas som registrerat utan bekräftat e-postutskick. Formuläret säger inte att en återbetalning har genomförts.

`/butik`, `/butik/angra`, `/butik/integritet` och `/butik/villkor` öppnar butikens fristående webbvy. Befintliga community-, inloggnings- och kontorutter finns kvar. Butikssidorna omfattas av butikens befintliga spärr mot användningsmätning och reklamspårning.

## Kontroller

`scripts/butik-contract-check.mjs` kör komponenten vid 375 och 1440 px med lokala svar. Det kontrollerar godkännande, versionsbyte, återförsök, avvisade och felaktiga mottagningsbevis samt offentlig ånger med stängd katalog. Därefter bygger det en riktig Vite-produktionsversion och bekräftar att förhandsvisningsfrågan fortfarande läser serverkatalogen och använder serverns kvittens.

Inga köp, ångeranmälningar, mejl, katalogändringar eller lagerändringar görs i produktion av dessa tester. Den befintliga visuella butikskontrollen ligger kvar i CI.

[iOS-körningen 49400936180](https://github.com/Ralibali/honsgarden-85030ffc/actions/runs/49400936180) på det tidigare PR-headet fick ingen macOS-runner: GitHub rapporterade kapacitetsbrist och jobbet hade inga körda steg. Den gav inget kompileringsresultat. Denna publicering gäller webben; den innebär ingen signerad app, TestFlight- eller App Store-release.
