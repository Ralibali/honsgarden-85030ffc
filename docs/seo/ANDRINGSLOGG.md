# SEO-ändringslogg Hönsgården

En rad per meningsfull ändring. Status följer stegen förberett → klart för granskning → publicerat → verifierat live → indexeringsstatus kontrollerad.

## 2026-12-02 – Vinterartikeln om värpning

| Fält | Innehåll |
|---|---|
| URL | https://honsgarden.se/blogg/nar-minskar-varpningen-hos-hons |
| Tidigare läge | Titel "När minskar värpningen hos höns under året?", 1 265 ord, inga källor. Meningen om Hönsgården saknade länk och sa att loggning fungerar utan täckning, vilket inte är kontrollerat. Publicerad 2026-08-24, senast ändrad 2026-09-06. |
| Belägg | GSC 2026-11-02 – 2026-11-29: 1 427 visningar, 22 klick, CTR 1,54 %, position 6,1. Synliga frågor: "värper höns på vintern" 37 visningar, 0 klick, position 4,2; "hur länge värper en höna" 30 visningar, 1 klick, position 6,6; "lägger höns ägg på vintern" 19 visningar, 0 klick. |
| Hypotes | Sidan visas för vinter- och åldersfrågor men svarar på en annan fråga i titeln. En titel och korta svar som motsvarar frågorna höjer CTR. En länk till äggloggen ger en naturlig väg till produkten. |
| Ändring | Ny titel och metatext. Korta svar först. Nya avsnitt om hur länge en höna värper, när äggen kommer tillbaka och extraljus. Sex källor i texten (Oregon State, University of Arizona, University of Wisconsin, University of Florida, Penn State, Jordbruksverket). Länkar till de närliggande artiklarna så att de inte konkurrerar om samma frågor. Länk till `/agglogg`, ett fiktivt tvåveckorsexempel och en direktväg till registreringen i appen. 1 789 ord. |
| Filer | `content/editorial/updates/nar-minskar-varpningen-hos-hons/` (`previous.html`, `next.html`, `update.json`) |
| Export | Arbetsflödet *Affiliate coverage report*, körning 46985945577, 2026-12-02 22:33 UTC. `previous_sha256` 9427c58b…. |
| Verifiering | `node scripts/editorial-update.mjs check` godkänd. Lokal produktionsbyggning mot en lokal kopia av de exporterade raderna: förrenderad HTML har ny titel, H1, metatext, canonical, `index, follow`, Article-schema med nytt `dateModified`, nio H2 och alla länkar. Ingen FAQPage läggs till. Mobil 390 px och desktop 1 280 px i Chrome utan horisontell scroll. Efter den sista byggningen ändrades en mening om orsakerna till att höns inte värper; den kontrollerades i klientrenderingen och med `editorial-update.mjs check`. Fullständig byggning stoppade i `verify:seo` eftersom den lokala kopian bara innehöll sju artiklar; det gäller inte produktion. |
| Faktagranskning | Separat granskning 2026-12-03 av varje påstående mot de sex källorna. Alla hänvisningar pekar på rätt källa. Tre formuleringar gick längre än källorna och är rättade: att de flesta höns värper på vintern, att en höna aldrig värper mer än ett ägg per dygn och dagslängden i norr kring jul. Mindre förslag om lux, skalkvalitet, fjäderplockning, frusna vattenkärl och ordval är också införda. |
| Upptäckt under verifieringen | Klientens produktlänkar gjorde ordet "värmelampa" i meningen "inte en värmelampa" till en annonslänk. Texten är omskriven så att ordet bara står i den interna länken. Se tekniskt fynd 3 i LAGE.md. |
| Status | Publicerad i artikelns databas 2026-12-04. Den hashskyddade uppdateringen gav `applied = true`. Separat kontroll av den publicerade raden bekräftade titel, tvåveckorsexempel och 1 789 ord. |
| Publicering | Efter godkännande: `node scripts/editorial-update.mjs sql nar-minskar-varpningen-hos-hons`, kör SQL:en via den autentiserade Lovable-databasanslutningen och kontrollera att sista raden visar `applied = t`. |
| Uppföljning | Direkt: kontrollera den publika URL:en. Effekt: cirka fyra veckor efter publicering, mot baslinjen ovan. Säsongen påverkar, se mätplanen i LAGE.md. |
