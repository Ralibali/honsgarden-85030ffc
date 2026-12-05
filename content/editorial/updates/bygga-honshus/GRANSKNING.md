# Granskningsstatus: bygga-honshus

Uppdaterad 2026-12-05. Uppdateringen är inte publicerad. En export 2026-12-04 visar att databasen fortfarande har den tidigare texten (sha256 a91c9fdb…).

| Granskning | Status |
|---|---|
| AI-faktagranskning | Gjord. 2026-12-04 granskade en separat Claude-agent varje påstående. 2026-12-05 kontrollerades rättelserna mot Länsstyrelsen i Västmanlands sida om höns i hobbybesättning, 2 kap. 16–17 §§ djurskyddsförordningen (2019:66; 17 § i lydelse enligt SFS 2025:948) och Jordbruksverkets sida om registrering. Påståendena från Länsstyrelsen och förordningen kontrollerades igen 2026-12-05 innan PR:en öppnades. |
| Mänsklig sakkunnig granskning | **Inte gjord.** Ingen veterinär, byggkunnig eller jurist har läst texten. |
| Produktägarens granskning | **Inte gjord.** Påståendet om appen (logga ägg, notera städning, påminnelser om ströbyte och tillsyn) är inte bekräftat. |

## Rättat efter faktagranskningen

| Före | Efter | Grund |
|---|---|---|
| Kommunens tillstånd behövs "redan för en höna" | Vanligtvis tillstånd i detaljplanerat område. Kraven står i kommunens lokala föreskrifter. | Länsstyrelsen skriver "vanligtvis". Antalet nämns inte. |
| Måtten är skrivna för stora besättningar, och den som har få djur behöver mer plats | Måtten är minimimått som Länsstyrelsen hänvisar även hobbyhönsägare till. Hönsen kan med fördel ha betydligt mer plats. | Länsstyrelsen. Reglerna gäller även små flockar. |
| Dagsljus gör huset trevligare | Hönshuset ska ha fönster som släpper in dagsljus. | Länsstyrelsen |
| Upphöjt golv är svårare för råttor att bo under | Lämna ett högt, öppet utrymme eller stäng det med nät. Ett lågt, mörkt hålrum lockar råttor. | Det ursprungliga påståendet kan vara fel åt andra hållet. |
| Sittpinnar 50–80 cm upp | 4–5 cm breda och 50–70 cm upp för medelstora raser, 30–50 cm för tunga, 25–30 cm till väggen | Sajtens publicerade sittpinneguide |
| Vid fågelinfluensa kan foder och vatten behöva stå inomhus | Höns får inte utfodras utomhus utan skyddande tak. | Länsstyrelsen |
| Jordbruksverket förbjuder eltråd. Stäm av el mot rovdjur med länsstyrelsen. | Elstötar för att styra beteendet är förbjudna i hönshuset (2 kap. 16 §). Fysiska elstängsel runt inhägnader utomhus är undantagna (17 §). | Djurskyddsförordningen |
| En smal dörr är "den vanligaste anledningen" till att städningen blir av | En smal dörr gör städningen tyngre. | Superlativ utan belägg |
| Ventilation, "se nästa avsnitt" | "se avsnittet om ventilation nedan" | Nästa avsnitt handlar om grund och stomme. |
| "vara rädd om fukten", "kycklingnät", "redelåda" | "se upp med fukten", "hönsnät", "rede" | Språk och enhetliga ord |

## Påståenden som bör granskas av en människa

| # | Påstående | Vem | Varför |
|---|---|---|---|
| 1 | En frisk flock klarar vintern i ett oisolerat men dragfritt hus i stora delar av landet. Isolering kan behövas i kalla lägen eller små hus. | Veterinär | Ingen källa i texten. När räcker ett oisolerat hus, till exempel i Norrland eller för raser med stora kammar, och när behövs värme? |
| 2 | Ångspärr på insidan av isoleringen | Byggkunnig | Rätt sida, men texten säger inget om vindskydd och luftspalt på utsidan, eller om kondens under plåttak i ett ouppvärmt och fuktigt djurhus. |
| 3 | "Svetsat nät med liten maska" över öppningar | Byggkunnig | Ingen maskstorlek anges. Ett vanligt råd är cirka 12 mm, men det är inte kontrollerat. |
| 4 | El i hönshuset | Elinstallatör eller brandkunnig | Texten säger inte att el som hönsen når ska skyddas eller att fast el ska dras av ett registrerat elinstallationsföretag. Föreslås som tillägg efter kontroll mot SJVFS 2019:23 och elsäkerhetslagen. |
| 5 | Ombyggnad av lekstuga eller förråd | Kommun eller jurist | Texten säger nu "Fråga kommunen om ombyggnaden kräver lov". Bör bekräftas att ändrad användning kan kräva lov. |
| 6 | Riktmärket minst 1 m² per höna | Produktägaren | Samma som i honshus-guide, men appens snabbsvar i `src/lib/agdaQuickAnswers.ts` säger 0,5 m². Sajten bör ge ett besked. |
| 7 | Appen: logga ägg, notera städning, påminnelser om ströbyte och tillsyn | Produktägaren | Ska stämma med appen i dag. |

## Källor som inte gick att läsa

Jordbruksverkets sidor om mått och om skötsel och stallmiljö kunde inte läsas i granskningen 2026-12-04–05. Texten länkar till dem men tillskriver dem inga påståenden. Länsstyrelsen och förordningstexten står för påståendena.
