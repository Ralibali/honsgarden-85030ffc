# Beroenden: säkerhetsöverlämning för UX-PR:n

## Bedömning inför release

PR:n minskar kända beroenderisker med tre avgränsade uppdateringar. Kvarvarande fynd kräver separata migrationer och ett dokumenterat releasebeslut, framför allt för React Router som används i den publika klienten. En grön funktionssvit visar att beteendet fungerar; den avgör inte om en advisory är exploaterbar. Denna genomgång innehåller ingen verifierad exploatering och innebär ingen fullständig säkerhetsgranskning.

Underlaget kan återskapas med `npm audit --package-lock-only --json` och `npm audit --package-lock-only --omit=dev --json`, tillsammans med npm-registrymetadata, låsfilsmetadata och koden i denna PR. Baseline var commit `0b5129c`; tabellen nedan är en ögonblicksbild för dessa låsändringar. Advisorydatabasen kan ändras vid en senare körning. Siffrorna räknar sårbara paketposter, inklusive transitiva överlapp, och ska inte tolkas som lika många oberoende angrepp.

## Avgränsade uppdateringar

| Paket | Tidigare låst version | Ny låst version |
| --- | --- | --- |
| DOMPurify | 3.4.17 | 3.5.1 |
| cross-spawn | 7.0.6 | 7.1.2 |
| ws | 8.21.3 i npm, 8.19.0 i Bun | 8.23.1 |

Versionerna ryms inom befintliga beroendeintervall enligt registryunderlaget. npm- och Bun-låsfilerna är synkroniserade; semantisk diff och npm-paritet är kontrollerade för exakt dessa tre paketposter. Den fulla CI-körningen för slutliga låsfiler kvarstår som releasegrind. DOMPurify har en verklig innehållsväg i bland annat [GuideArticle](../src/pages/GuideArticle.tsx), HTML-hjälpare och export. cross-spawn ligger i verktygskedjor; ws kommer via Supabase Realtime och jsdom. Versionsnärvaro ensam avgör därför inte var koden körs.

| Auditomfattning | Totalt före → efter | Critical | High | Moderate |
| --- | --- | --- | --- | --- |
| Hela låsfilen | 35 → 32 | 4 → 3 | 8 → 6 | 23 → 23 |
| `--omit=dev` | 13 → 10 | 1 → 0 | 5 → 3 | 7 → 7 |

`--omit=dev` motsvarar inte faktisk webbläsarexponering. `dependencies` innehåller exempelvis `vite-plugin-pwa`, vars graf omfattar byggverktyg. Vite/esbuild, Workbox/glob och Terser kan därför finnas i denna rapport utan att deras sårbara server- eller byggfunktioner körs hos besökaren. Omvänt omfattar npm-auditen inte automatiskt separata Deno-importer.

## Prioriterade kvarvarande åtgärder

### 1. React Router 6.30.6: klientens navigering

[App.tsx](../src/App.tsx) använder `BrowserRouter` och `Routes`; komponenterna navigerar med bland annat `Link`. [ReDoS i route-matchning](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) omfattar även deklarativ routing och kan förbruka CPU i webbläsaren. Detta har en relevant kodväg här. Auditen omfattar också [öppen omdirigering](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6); separat [SSR-hydrering](https://github.com/advisories/GHSA-337j-9hxr-rhxg) har ingen påvisad motsvarande kodväg i appens klientstart med `createRoot`.

Planera migration till en korrigerad 7.x-version **minst 7.18.3** för rapporterade matchnings-/redirectfynd. Grinden behöver täcka inloggningens returvägar, skyddade rutter, bakåt/framåt, direktlänkar till bokningsportal och blogg, sökparametrar samt route-/canonical-verifiering. Releaseansvarig behöver uttryckligen bedöma kvarvarande klientrisk tills migrationen är klar.

### 2. Zod 3.25.76: samordnad schemamigration

[Advisoryn om minnesuttömning](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) anger fix **4.6.6**. Den granskade [reportPeriod](../src/lib/reportPeriod.ts) använder `object`, `string` och `enum`; inga arrayvalidatorer hittades i denna kodväg. Därmed har advisoryns beskrivna samlingsvalidering inte påvisats här. Migrera ändå till korrigerad 4.x med tester för felmeddelanden, datumgränser och ogiltig indata. [Edge-spegeln](../supabase/functions/_shared/reportPeriod.ts) importerar separat `zod@3.23.8` via esm.sh och måste uppdateras och verifieras tillsammans med klienten.

### 3. Vite 5.4.21: utvecklingsservern

Fynden omfattar [filåtkomst via utvecklingsservern](https://github.com/advisories/GHSA-4w7w-66w2-5vf9) och [Windows-specifik kommandoinjektion via launch-editor](https://github.com/advisories/GHSA-587h-7wmj-h5pm). Konfigurationen binder `host: "::"`; nätverkets faktiska åtkomst är inte verifierad här. Begränsa åtkomsten till utvecklingsservern tills uppgraderingen är klar. Välj en korrigerad Vite-version tillsammans med kompatibla React-/PWA-verktyg och Node-version. Verifiera produktionsbygge, prerender, SEO, URL-inventering, CSS-budget och offline-/uppdateringsbeteende för service worker.

### 4. Vitest 3.2.7 och Tinypool 1.1.1: testmiljön

Auditen rapporterar kritiska [Tinypool-gadgets för kodkörning](https://github.com/advisories/GHSA-85c8-ppgw-ccpr), vilka kräver ytterligare förutsättningar som prototype pollution, samt [Vitest mocker-filåtkomst](https://github.com/advisories/GHSA-82fw-gwwq-j7x9). Detta är testverktyg, inte appens browser-runtime. Uppgradera Vitest med dess kompatibla worker-/mockerberoenden, inklusive Tinypool **minst 2.1.2**, i en separat ändring. Verifiera hela sviten, jsdom, modulmockar, falska timers och att workerprocesser avslutas korrekt.

### 5. tar och sharp: native- och bildbyggen

Låsfilen innehåller tar **6.2.1/7.5.22** och sharp **0.32.6/0.33.5**, via Capacitor assets/CLI respektive direkt bildgenerering. tar har bland annat [katalogflykt vid extrahering](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) och flera ytterligare auditfynd; att bara välja en senare 7.x löser inte hela rapporten. Uppgradera ägarpaketen och verifiera arkivhantering, assetgenerering och native sync.

sharp har [sårbara native-bildbibliotek](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). Prerenderscriptet bearbetar en lokal OG-basbild och genererad, escapad SVG. Migrera båda sharp-installationerna till korrigerade versioner och verifiera OG-bildernas mått, text, färg och felhantering. Granskningen har inte fastställt någon publik HTTP-bildbehandling med sharp.

## Avslut av uppföljningen

Kör om båda auditomfattningarna från frysta, synkroniserade låsfiler efter varje migration och spara resultatet med CI-körningen. Följ även återstående moderata verktygsfynd i samma arbete. Undvik en automatisk `audit fix --force`: rapporten föreslår också större versionsbyten och nedgraderingar. Stäng respektive fynd först när rätt beroendegren och dess regressionsgrind är verifierade; dokumentera kvarvarande riskägare och beslut i releaseunderlaget.
