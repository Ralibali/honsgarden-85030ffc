# Personliga framsteg och frivillig delning

## Problem och ändrat beteende

Startsidan tog tidigare bort kom-igång-kortet när det fanns en höna och en äggrad,
trots att introduktionen hade fler steg. Sju äggrader behandlades dessutom som en
veckas underlag. Nu avgör checklistans grundsteg när den är klar och sju **olika
kalenderdagar** krävs för det sista steget. Dagarna behöver inte vara i följd.
Foderregistrering är frivillig och blockerar inte slutförandet.

Nolldagar räknas när användaren faktiskt har registrerat 0. Saknat antal,
negativa/icke-heltalsvärden och framtida datum blir inte nya framstegsdagar.
Samma datakvalitetsregel används av streak/veckoring och månadsöversikten.
Ingen tidigare registrering ändras.

Snabbloggningen bekräftar först efter varaktig server- eller lokal lagring. Då
visas antal loggade dagar och en frivillig väg till dagboken. Ett fel eller en
fortfarande pågående sparning ger inget framstegsbesked. Flera ägg samma dag
ökar inte antalet loggade dagar. Offlinebeskedet anger fortsatt att synk återstår.

## Månadsbild

Knappen **Dela månadsbild** finns under Flockens vecka när förra månaden har
minst fem loggade dagar. Den är tillgänglig hela månaden även om det större
månadsbokslutet har dolts eller det inte längre är månadens första vecka.
Funktionen ingår tillsammans med den befintliga fria sammanfattningen.

- Juice-dialogen förhandsvisar exakt den PNG som kan exporteras, 1080 × 720.
- Bild och text visar månad/år, registrerade ägg och loggade dagar av månadens
  kalenderdagar. Dagar utan registrering beskrivs som saknade, inte som nollor.
- Hönnamn, gårdsnamn, bilder, plats, kontoid och ekonomiska uppgifter ingår inte.
- Inget publiceras automatiskt. Användaren väljer delning, nedladdning eller
  kopiering. Avbruten systemdelning gör ingen annan åtgärd.
- PNG skapas på enheten. Förhandsvisningens objekt-URL frisläpps när dialogen
  stängs; kontobyte stänger den redan vid renderingen. Sena asynkrona svar ger
  inga nya UI- eller analysuppdateringar på nästa konto.
- Provflockens exporter märks **Exempeldata** både i bild, filnamn och text.

Delningstexten leder till den befintliga isolerade provflocken på
`https://honsgarden.se/demo?source=month_recap_share`. Den godkända källan följer
med genom Idag/Dagbok och länken till registrering. Godtyckliga sökparametrar
förs inte vidare. Den befintliga demon räckte för ett snabbt första produktvärde;
ingen ny provflock eller ny modul behövdes.

## Årsbild

**Mitt hönsår** (`/app/year-report`) gäller innevarande år och visar det avslutade
året hela januari. Den som inte loggade något då ser sitt nya år i stället för en
tom rapport. Reglerna finns i `src/lib/yearRecap.ts`.

Ett kort på Idag leder dit 26 december–31 januari när året har minst fem loggade
dagar och minst ett ägg. Det kan döljas per konto och år och visas inte i
provflocken. Årsbilden visar användarens namn, till skillnad från månadsbilden;
namnet syns i förhandsvisningen före delning.

Delning, nedladdning och kopiering följer samma regler som månadsbilden, och
länken går till `https://honsgarden.se/demo?source=year_recap_share`.

## Webb och installerad app

Webben erbjuder bilddelning när `navigator.canShare` faktiskt godtar filen,
annars PNG-nedladdning och text/länk. iOS-appen delar på samma sätt som webben.

Androids WebView saknar `navigator.share`. Där öppnar `NativeSharePlugin.java`
Androids egen delningsmeny, och `src/lib/androidShare.ts` ger den samma gränssnitt
som webben. Därför behöver delningsknapparna inga egna undantag för Android.
Bilden sparas i appens cachemapp, och bara den app som användaren väljer får läsa
den. Appens egna sidor delas med adressen på honsgarden.se.

Vi använder inte `@capacitor/share`, eftersom den bara delar filer som redan är
sparade. Då krävs även `@capacitor/filesystem`, som drar in Kotlin och ett
ION-bibliotek i ett Android-bygge som annars är ren Java.

Apparna visar ingen nedladdningsknapp, eftersom en nedladdning i en WebView inte
sparar något. Saknas fildelning ändå visas textdelning/kopiering och en förklaring
om bildexport i webbläsaren. Ingen falsk bekräftelse om sparad bild ges. Om urklipp
saknas eller nekas går den synliga texten att markera och kopiera manuellt.

Git-push/publicering av webben uppdaterar inte redan installerade native-appar.
För dem krävs en ny byggd och distribuerad appversion.

## Mätning

Samtyckesstyrda, typade händelser använder bara lågt varierande värden:

- `Recap Share Opened`: om underlaget är exempeldata.
- `Recap Exported`: `native_image`, `native_text` eller startad `download`.
- `Recap Link Copied`: endast efter lyckad urklippskopiering.
- `Year Recap Card Shown` och `Year Recap Card Clicked`: kortet på Idag.
- `Year Recap Viewed`: Mitt hönsår öppnat med registreringar.
- `Year Recap Exported`: `native_image` eller startad `download`.
- `Year Recap Link Copied`: endast efter lyckad urklippskopiering.
- `Demo Opened`, `Demo To Signup` och registrerings-CTA bevarar källan
  `month_recap_share` eller `year_recap_share`.
- Onboardingens första registrerade dag heter `first_log_day`; gamla
  `first_egg`-värdet finns kvar i eventtypen för befintliga anrop.

Export/delning bevisar inte att ett inlägg publicerats eller att någon har sett
det. Inga äggantal, datum, namn eller kontoid skickas i de nya analysparametrarna.

## Referral och publicering

Det befintliga referral-programmets kod granskades men ändrades inte. Migrationen
`20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql` registrerar värvningar och
ger belöning vid den första äggraden, med ett tak på 12 belönade värvningar per
365 dagar. Liveinstallerad migration och samtidiga belöningsutfall ingick inte i
den här verifieringen. Månadsbilden lovar därför ingen värvningsbelöning.

Ingen databasändring eller ny extern tjänst krävs. Ändringen kan återställas
genom att återställa kodcommitten; användarnas registreringar påverkas inte.

## Verifiering

- Regressioner täcker unika datum, explicita nollor/saknade värden, frivilligt
  foder, snabb dubbelregistrering, offline, kontobyte, annullerad delning,
  urklippsfel, exportens dataminimering och källan till registrering.
- Hela Vitest-sviten: **200 testfiler, 1 601 tester godkända** med två workers.
  Standardkörningen avbröts av `ERR_IPC_CHANNEL_CLOSED` utan assertion-fel;
  den fullständiga omkörningen med begränsad parallellitet slutfördes.
- `npm run typecheck` och `npx tsc --noEmit -p tsconfig.app.json`.
- CI:s `npx tsc -b --pretty false`, lint och isolerade native-push-DB-test.
- `npm run build`, inklusive redaktionella kontroller, prerender, SEO och routes.
- URL/index- och innehållsrevision utan blockerande fel. Befintliga lint- och
  redaktionella varningar är utanför denna ändrings omfattning.
- Samtliga prestandabudgetar håller: CSS 60 kB av 60 kB. Befintliga dialog- och
  formulärstilar återanvänds; ingen budget höjdes.
- Verklig Chromium-kontroll vid 390 px: provflock → ägglogg → återkoppling →
  månadsdialog → hämtad PNG → Escape. Inga JavaScript-fel eller horisontell
  overflow. PNG och förhandsvisning granskades visuellt.
