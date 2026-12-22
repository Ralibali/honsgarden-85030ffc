# Hönsgården 1.0 – underlag för bygge 4

Uppdaterat 22 december 2026. Vi fortsätter med befintliga Capacitor-projekt, butiksposter, produkt-ID:n och signeringsnycklar. Apparna innehåller en kopia av webbkoden. En publicering av sajten ändrar därför inte ett uppladdat bygge.

| Plattform | App | Senast känt | Nästa kontroll |
| --- | --- | --- | --- |
| iOS | `se.honsgarden.app`, Apple-ID `6809292574` | Version 1.0 (3) granskad. Abonnemangssidan laddade inte klart, 2.1(b). | Kontrollera avtalsstatus och prova båda priserna i TestFlight. |
| Android | `se.auroramedia.honsgarden` | Bygge 2 i internt test vid förra kontrollen. | Kontrollera senaste versionskod, Plus och butikssidan i Play Console. |

Byggnummer 4 i källkoden betyder att nästa paket är förberett. Kontrollera ledigt byggnummer i respektive konsol före uppladdning. Dokumenten från september nedan beskriver tidigare läge. Utgå från [de svenska butikstexterna](butikstexter-sv.md) för aktuella texter.

## Kontrollera det som stoppade iOS

1. Kontrollera att avtalet för betalappar i App Store Connect har status **Active**. Kontrollera pris, språk, tillgängliga länder och abonnemangsgrupp för `se.honsgarden.plus.monthly` och `se.honsgarden.plus.yearly`. Kontrollera även att båda följer med versionen vid ny granskning.
2. Bygg från den granskade koden. Kör `npm ci`, `npm run build`, `npm run native:sync:ios` och `node scripts/native-readiness.mjs --check`. Arkivera schemat App i Xcode med rätt team. Bekräfta version och byggnummer i arkivet före TestFlight.
3. Installera via TestFlight. Logga in med avsett testkonto utan betalt Plus. Öppna Plus efter kallstart. Båda lokala priserna ska visas. Öppna köpbladet för respektive period och kontrollera belopp och period. Saknas en produkt, kontrollera [Apples felsökning av sandbox](https://developer.apple.com/documentation/technotes/tn3186-troubleshooting-in-app-purchases-availability-in-the-sandbox) innan ny granskning.
4. Testa först utan nät och slå sedan på nätet igen. Kontrollera att priserna kan hämtas och att inget köp startar på egen hand. Genomför köp och återställning i sandbox med skilda testkonton för respektive plan. Kontrollera Plus efter omstart och kontobyte. Se [serververifiering](BILLING.md). Prisförfrågan sker före kvittoverifieringen.
5. Kontrollera granskningskontot, inloggning, lösenordsåterställning och övriga steg i butikskonsolen. Dokumentera utfallet från den signerade appen och besvara granskningsmeddelandet först när felet är verifierat löst.

## Android

Bygg om från samma kod med `npm run native:sync:android` efter webbbygget. Använd befintlig privat signering och rätt Firebase-fil enligt [Android](ANDROID.md). Kontrollera internt test med en licenstestare. Bekräfta `honsgarden_plus` med basplanerna `monthly` och `yearly`, båda priserna, köp, serververifiering och återställning. Kontrollera att skärmbilder, butikstext, appåtkomst, näringsidkarstatus och övriga deklarationer är kompletta.

---

## Historik från 8 september 2026

### Läget då

**Hönsgården är inte inskickad eller publicerad i App Store.** Ett signerat utvecklingsbygge har körts på ägarens iPhone. Ägaren har bekräftat att layouten för Idag, Dagbok och Plus ser bra ut. Senare lokala ändringar för Android och native OAuth är ännu inte färdigtestade och ingår inte i den bekräftelsen.

Appen finns i App Store Connect: Apple ID **6809292574**, bundle **se.honsgarden.app**, version **1.0**, SKU **honsgarden-ios-001** och svenska som primärt språk. Utvecklarmedlemskapet är aktivt och Xcode är konfigurerat. App-ID har In-App Purchase, Push Notifications och Sign in with Apple.

Plus-gruppen **22364905** innehåller båda prenumerationerna:

| Produkt | Produkt-ID | Svenskt pris |
| --- | --- | --- |
| Månad, 6809294113 | se.honsgarden.plus.monthly | 39 SEK/månad |
| År, 6809432659 | se.honsgarden.plus.yearly | 299 SEK/år |

Paid Apps Agreement står fortfarande som **New**. Säljaren visas fortfarande som ett personligt konto medan konverteringen till bolagskonto väntar på Apple. Bank- och skatteuppgifter behöver slutföras för rätt juridisk säljare. I DSA-flödet har kontaktmejl och telefon verifierats; styrkande namndokument återstår. DSA-verifieringen är därmed inte färdig.

StoreKit har ännu inte returnerat riktiga produkter i det installerade bygget. Ett genomfört köp, återställning och abonnemangets livscykel är därför **inte verifierade**. Appen visar ett tydligt meddelande och en återförsöksknapp när priser saknas.

### Förberett och bevarat

- Dagboken läser samma lagrade dagboksanteckningar som tidigare, med paginering för äldre historik. Designarbetet flyttar eller raderar inga anteckningar.
- Appen startar i `/app`, använder inloggningskontroll och har anpassade marginaler för telefonens statusfält och nedersta meny.
- Priser kommer från respektive appbutik i native-appen. Webbpriser används inte som ersättning när en butik inte svarar.
- Backend för Apples signerade transaktioner och servernotifikationer har driftsatts. Driftkod och enhetstester ersätter inte ett verkligt sandbox-köp.
- Native OAuth med extern webbläsare och PKCE är förberett lokalt. Redirect-adresser och hela inloggningsflödet måste verifieras innan nästa releasebygge.
- Android-arbetet och dess återstående krav beskrivs i [ANDROID.md](ANDROID.md).
- Det senaste lokala webbbygget och 859 automatiska tester passerar. Frontend och pushserver klarar typkontrollerna. Det aktuella webbpaketet är synkat till båda nativeprojekten; enhetstester och butiksbyggen återstår.
- Fjärrnotiser för iOS och Android har förberetts lokalt. Ny sessionsbunden registrering, APNs/FCM-utskick och avregistrering är testade med testdata. Konfiguration, driftsättning och verkliga enhetstester återstår enligt [PUSH.md](PUSH.md).

### Dåvarande plan inför App Review

1. Slutför Apples bolagsbyte, juridiska säljaruppgifter, Paid Apps Agreement, bank/skatt och DSA-dokumentation.
2. Slutför och testa de lokala kodändringarna. Bygg webbpaketet, synka iOS och arkivera Release med rätt team, rätt byggnummer och produktionsentitlements.
3. Ladda upp till TestFlight och testa registrering, inloggning, äldre dagbokshistorik, omstart, nätavbrott, foto, Plus-köp, återställning, abonnemangshantering och kontoradering med avsedda testkonton. Kontrollera stödda iPad-layouter.
4. Ta butiksskärmbilder från samma binär. Slutför butikstext, integritetsdeklaration, åldersfrågor, communityrapportering/blockering och granskningskonto utifrån faktisk funktion.
5. Skicka det verifierade paketet till App Review och hantera Apples eventuella återkoppling.

Ett lokalt bygge, ett grönt test eller en TestFlight-uppladdning betyder inte att appen är publicerad. Kontrollera den faktiska statusen i App Store Connect efter varje steg.

## Referenser

- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [App Store Connect](https://appstoreconnect.apple.com/)
- [StoreKit-produkter i sandbox](https://developer.apple.com/documentation/technotes/tn3186-troubleshooting-in-app-purchases-availability-in-the-sandbox)
- [Apples bildspecifikationer](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
