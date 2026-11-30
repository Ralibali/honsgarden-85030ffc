-- Ändra bara de granskade textavsnitten och behåll senare redigeringar av resten.
DO $editorial$
DECLARE
  edit record;
  current_body text;
BEGIN
  FOR edit IN SELECT * FROM (VALUES
    ('bast-honsras-sverige', '# Vilka hönsraser passar bäst i Sverige? 12 raser jämförda 2026

**Kort svar:** För maximal värpning — välj Bovans Goldline eller Hy-Line Brown (280–320 ägg/år). För bevarande och härdighet — välj Hedemora eller Bohuslän-Dals svarthöna (150–200 ägg/år men lever 8–10 år). Bäst kombination för nybörjare i Sverige: en blandflock med 2–3 hybrider för äggproduktion och 2 lantrashönor för härdighet och kulturarv.

Den här guiden jämför 12 hönsraser som fungerar bra i svenskt klimat, utifrån värpning, temperament, vinterhärdighet, livslängd och pris.

', '# Bästa hönsrasen för nybörjare i Sverige – 12 raser jämförda

För en första flock är Sussex ett bra val om du vill ha en lugn, nyfiken höna som värper regelbundet. Hedemorahönan passar dig som gärna håller en svensk lantras. Har du lågt i hönshuset eller lite plats på sittpinnarna spelar hönans storlek större roll än antalet ägg.

Här jämför vi tolv alternativ utifrån plats, temperament och skötsel. I vår [lista över hönsraser](/honsraser-lista) kan du också gå direkt till varje ras och se äggfärg, vikt och vanliga frågor.

', 'Bästa hönsrasen för nybörjare i Sverige – 12 raser jämförda', 'Vilken höna passar din första flock? Jämför tolv raser för svenska förhållanden utifrån temperament, ägg, utrymme och skötsel.'),
    ('fjaderplockning-hons', '<div class="intro-block"><p>Fjäderplockning är ett av de mest frustrerande problemen i en flock, just för att det sällan har en enda orsak. Jag har sett det uppstå av trängsel, tristess, fel flockdynamik, näringsbrister och ibland efter att en vana bara fått fäste. Därför behöver man vara metodisk, inte desperat.</p></div>', '<div class="intro-block"><p>Höns kan börja plocka fjädrar när de har för lite att sysselsätta sig med, konkurrerar om plats eller foder, utsätts för starkt ljus eller får en obalanserad foderstat. Se vilka individer som plockar, var i hönshuset det händer och om någon har sår. Om en höna är skadad behöver hon skydd från fortsatt hackande och vid behov bedömas av veterinär.</p></div>', 'Fjäderplockning hos höns – varför de plockar fjädrar och vad du kan göra', 'Höns kan börja plocka fjädrar när de har för lite att sysselsätta sig med, konkurrerar om plats eller foder, utsätts för starkt ljus eller får en obalanserad foderstat.'),
    ('varfor-sjunker-aggproduktionen-plotsligt', '<p>Du går ut till redena som vanligt och märker direkt att något inte stämmer. Där det brukar ligga fem eller sex ägg finns kanske bara ett eller två. Om du undrar varför sjunker äggproduktionen plötsligt, är du långt ifrån ensam. För hobbyhönsägare kommer tappet ofta snabbt, men orsaken är i många fall fullt möjlig att hitta om du börjar i rätt ände.</p>', '<p>Du går ut till redena som vanligt och märker direkt att något inte stämmer. Där det brukar ligga fem eller sex ägg finns kanske bara ett eller två. Om du undrar varför sjunker äggproduktionen plötsligt, är du långt ifrån ensam. För hobbyhönsägare kommer tappet ofta snabbt, men orsaken är i många fall fullt möjlig att hitta om du börjar i rätt ände.</p>
<p><a href="/agglogg">Följ värpningen per höna</a> för att se om tappet gäller en enskild höna eller hela flocken.</p>', NULL, NULL),
    ('hons-varper-inte', '

## Innehåll', '

[Följ värpningen per höna](/agglogg) och jämför med din egen flocks tidigare veckor.

## Innehåll', NULL, NULL),
    ('mobilapp-vs-excel-for-hons', '<h2>Mobilapp vs Excel för höns i vardagen</h2>', '<h2>App, papper eller kalkylblad i hönshuset?</h2><p>På papper räcker en rad med datum, antal ägg och ett fält för avvikelser. Lägg boken där du samlar äggen och låt den som sköter flocken skriva direkt. Ett kalkylblad passar när du vill summera per vecka eller dela en tabell. I appen kan äggen kopplas till hönan och visas tillsammans med hennes historik.</p><h2>Mobilapp vs Excel för höns i vardagen</h2>', 'App, papper eller Excel för höns – välj flockjournal', 'Jämför tre sätt att föra flockjournal. Se hur du antecknar dagens ägg, delar skötseln och följer foderkostnaden på papper, i Excel eller i mobilen.'),
    ('guide-till-halsologgning-honsflock', '<h2>Varför logga hönsens hälsa?</h2>', '<h2>Så kan en rad i hälsojournalen se ut</h2><p>”30 november, morgon. Vera stannade kvar vid sittpinnen när de andra gick till fodret. Gick själv till vattnet. Vid lunch var hon med flocken igen.” Skriv det du såg, klockslaget och vad som hände vid nästa tillsyn. Om fler personer sköter hönsen underlättar det att också ange vem som gjorde observationen.</p><h2>Varför logga hönsens hälsa?</h2>', NULL, NULL),
    ('bast-honsras-sverige', '

- **Värpning:** 150–200 ägg/år
- **Äggfärg:** Vita till krämfärgade
- **Vikt:** Höna 2 kg, tupp 2,5 kg
- **Temperament:** Lugn, nyfiken, mycket tam
- **Härdighet:** Extrem — klarar Norrlands vintrar
- **Pris:** 200–400 kr per värpfärdig höna
- **Bäst för:** Norrländska hönsgårdar, familjer med barn, långsiktiga hållare

Hedemora är den hårdaste svenska rasen — den klarar temperaturer ner mot -30°C utan problem. Fjäderdräkten är tät och varm, och hönorna är lugna och lätta att hantera.
', '

- **Värpning:** cirka 150 ägg/år för en höna som inte ruvar
- **Äggfärg:** Benvita till ljust bruna
- **Vikt:** Höna cirka 1,5–2 kg, tupp 2–2,5 kg
- **Temperament:** Lugn, nyfiken, mycket tam
- **Härdighet:** Tät fjäderdräkt. Hönshuset behöver vara torrt och dragfritt
- **Pris:** Fråga uppfödaren om pris för genbanksdjur
- **Bäst för:** Norrländska hönsgårdar, familjer med barn, långsiktiga hållare

[Hedemorahönan](/honsraser/hedemorahona) har tät fjäderdräkt. Kontrollera att alla hönor kommer åt torrt strö och frostfritt vatten, också när det är kallt.
', NULL, NULL),
    ('bast-honsras-sverige', '

- **Värpning:** 180–220 ägg/år
- **Äggfärg:** Krämfärgade till ljusbruna
- **Vikt:** Höna 2,2 kg, tupp 2,8 kg
- **Temperament:** Livlig, självständig, bra fodersökare
- **Härdighet:** God
- **Pris:** 200–400 kr
- **Bäst för:** Sydsvenska hönsgårdar med fri utevistelse

Flerfärgad vacker ras som gärna söker mat själv i trädgården. Värper förvånansvärt bra för en lantras.
', '

- **Värpning:** cirka 150 ägg/år
- **Äggfärg:** Krämfärgade till ljusbruna
- **Vikt:** Höna 2–2,5 kg, tupp 2,5–3,5 kg
- **Temperament:** Livlig, självständig, bra fodersökare
- **Härdighet:** God
- **Pris:** Fråga uppfödaren om pris för vuxna genbankshöns
- **Bäst för:** Sydsvenska hönsgårdar med fri utevistelse

[Skånsk blommehöna](/honsraser/skansk-blommehona) känns igen på de vita fjäderspetsarna. Fråga uppfödaren om värpning och temperament i den egna flocken.
', NULL, NULL),
    ('bast-honsras-sverige', '

- **Värpning:** 180–220 ägg/år
- **Äggfärg:** Mörkt chokladbruna — rasens stora fördel
- **Vikt:** Höna 2,8 kg, tupp 3,5 kg
- **Temperament:** Aktiv men lugn, självständig
- **Härdighet:** God
- **Pris:** 300–600 kr
- **Bäst för:** Den som vill ha mörkbruna ägg att visa upp

Fransk ras berömd för sina nästan svartbruna ägg. Kopparhalsvarianten är extremt vacker.
', '

- **Värpning:** cirka 150–200 ägg/år
- **Äggfärg:** Mörkt chokladbruna — rasens stora fördel
- **Vikt:** Höna 2,8 kg, tupp 3,5 kg
- **Temperament:** Aktiv men lugn, självständig
- **Härdighet:** God
- **Pris:** 300–400 kr som jämförpris för unghöna respektive värpande höna i den granskade prislistan
- **Bäst för:** Den som vill ha mörkbruna ägg att visa upp

[Maran](/honsraser/maran) är känd för mörkt bruna ägg. Nyanserna varierar med linjen och under värpperioden.
', NULL, NULL),
    ('bast-honsras-sverige', '

- **Värpning:** 240–260 ägg/år
- **Äggfärg:** Ljusbruna
- **Vikt:** Höna 2,8 kg, tupp 3,5 kg
- **Temperament:** Lugn, nyfiken, barnvänlig
- **Härdighet:** Mycket god
- **Pris:** 250–450 kr
- **Bäst för:** Familjer, balans mellan värpning och utseende

Brittisk dubbelnyttoras (bra för både ägg och kött). Vit fjäderdräkt med svart på hals och stjärt.
', '

- **Värpning:** omkring 200 ägg/år
- **Äggfärg:** Ljusbruna
- **Vikt:** Höna cirka 3,2 kg, tupp 4,1 kg
- **Temperament:** Lugn, nyfiken, barnvänlig
- **Härdighet:** Mycket god
- **Pris:** 300–450 kr som jämförpris för rashöns från 16 veckor
- **Bäst för:** Familjer, balans mellan värpning och utseende

[Sussex](/honsraser/sussex) är en brittisk kombinationsras. Ljus sussex har vit fjäderdräkt med svart på hals och stjärt.
', NULL, NULL),
    ('bast-honsras-sverige', '| Hedemora | 150–200 | Vit/kräm | ★★★★★ | 8–10 år | 200–400 |', '| Hedemora | ca 150 | Benvit–ljusbrun | ★★★★★ | 8–10 år | Fråga genbanken |', NULL, NULL),
    ('bast-honsras-sverige', '| Skånsk blommehöna | 180–220 | Kräm/brun | ★★★★ | 8 år | 200–400 |', '| Skånsk blommehöna | ca 150 | Benvit–ljusbrun | ★★★★ | 8 år | Fråga genbanken |', NULL, NULL),
    ('bast-honsras-sverige', '| Maran (kopparhals) | 180–220 | Choklad | ★★★ | 6–8 år | 300–600 |', '| Maran (kopparhals) | ca 150–200 | Mörkbrun | ★★★ | 6–8 år | 300–400 |', NULL, NULL),
    ('bast-honsras-sverige', '| Sussex | 240–260 | Ljusbrun | ★★★★ | 6–8 år | 250–450 |', '| Sussex | ca 200 | Beige–brun | ★★★★ | 6–8 år | 300–450 |', NULL, NULL),
    ('bast-honsras-sverige', '3 Bovans Goldline + 2 Hedemora. Du får 5 ägg om dagen under högsäsong, och Hedemora-hönorna står kvar när hybriderna fasas ut.', 'Tre Bovans Goldline och två hedemorahönor ger en blandning av värphybrider och svensk lantras. Anteckna flockens värpning vecka för vecka så ser du hur mycket den varierar över året.', NULL, NULL)
  ) AS edits(slug, previous, revised, title, summary) LOOP
    SELECT content INTO STRICT current_body FROM public.blog_posts WHERE slug = edit.slug FOR UPDATE;
    IF position(edit.revised in current_body) > 0 THEN CONTINUE; END IF;
    IF position(edit.previous in current_body) = 0 THEN
      RAISE EXCEPTION 'Texten i % har ändrats sedan granskningen', edit.slug;
    END IF;
    UPDATE public.blog_posts SET content = replace(current_body, edit.previous, edit.revised),
      title = coalesce(edit.title, title), meta_title = coalesce(edit.title, meta_title),
      excerpt = coalesce(edit.summary, excerpt), meta_description = coalesce(edit.summary, meta_description),
      updated_at = now() WHERE slug = edit.slug;
  END LOOP;
  UPDATE public.blog_posts SET is_published = false, updated_at = now()
    WHERE is_published AND slug IN ('packlista-vandring-sverige', 'kompostera-hemma', 'bygga-eldstad-tradgard', 'svampplockning-sverige');
  UPDATE public.blog_posts SET tags = array_remove(tags, 'eldplats trädgård')
    WHERE 'eldplats trädgård' = ANY(tags);
END;
$editorial$;
