# Butik: design

Butiken på `/butik` är byggd i egen kod och följer hur vanliga, väl testade webbutiker är uppbyggda. Ingen Shopify behövs. Färger och typsnitt kommer från honsgarden.se: Young Serif i rubriker, Inter i text, grönt `#3B724F` och ljus bakgrund.

## Sidorna

- **Startsidan:** rad överst om frakt och ångerrätt, fast sidhuvud med sökfält, favoriter och varukorg, stor bild med rubrik, fyra löften (frakt, leverans, ångerrätt, kortbetalning), kategorier med bilder, hela sortimentet med filter, en vara som går att göra personlig och en sidfot med kundservice och säljarens uppgifter.
- **Produktsidan** har en egen adress, `/butik/vara/SKU`. Den visar stor bild, pris, lagerstatus, varianter, fält för egen text, antal och köpknapp. Under köpknappen visas fraktmätare, löften, "Passar ihop med ditt val", text om varan och tillverkare och säkerhet. Produktinformation och leverans ligger i fällbara rader. Längst ned visas fler varor i samma kategori. På mobilen visas en köprad längst ned när köpknappen inte syns.
- **Varukorgen** glider in från höger med fraktmätare, varor, summa, godkännande av villkor och knapp till kassan.
- **Stängd butik** visar bild, rubrik, ett fält för butikskod och knappar för ånger, integritet och kontakt. Med rätt kod kan man se hela butiken och prova kassan utan att köpa. Koden skickas inte och sparas inte. "Lås butiken" i raden överst stänger visningen.

## Val och skäl

| Val | Skäl |
| --- | --- |
| Kategorier med bilder på startsidan | Baymard rekommenderar kategorier med bilder på startsidan. |
| Filter i sidopanel på dator och i en panel som glider in på mobilen. Valda filter visas som knappar med "Rensa allt". | Baymard: kunder ska se vilka filter som gäller och kunna ta bort dem. |
| "Visa fler" i stället för oändlig rullning. Tillbaka från en produkt går till samma plats i listan. | Baymard: kunder ska kunna nå sidfoten och hitta tillbaka i listan. |
| Fri frakt syns överst, på produktsidan och i varukorgen | Baymard: många butiker gör fraktvillkoren lätta att missa. |
| Produktinformation i fällbara rader, inte flikar | Baymard: kunder missar oftare innehåll i flikar. |
| Tillverkare och säkerhet syns öppet på produktsidan | GPSR artikel 19 kräver att uppgifterna visas tydligt. |

Effekten på försäljningen är inte mätt. Mät hur många besökare som köper när butiken har öppnat.

## Filer och kontroller

- `src/butik/Store.tsx` och `src/butik/shop.css`. `shop.css` ersätter `juice.css`, `store.css` och `catalog.css`. Butiken renderas i Shadow DOM som tidigare.
- Omslagsbilden är `/blog-images/hens-garden.jpg` tills admin väljer en egen i `cover`.
- Typsnitten laddas av webbplatsens `index.html`. Butiken hämtar inget från Google. Därför saknar `theme.json` och temat i `preview.json` fälten `font` och `hero`.
- `scripts/butik-check.mjs` provar kategorier, produktsidans adress, tillbakaknappen, filterpanelen med tangentbord, köpraden på mobilen, varukorgen och provkassan. Granskningsfilen `butik-hons.html` får omslagsbild och typsnitt inbäddade.
- `scripts/butik-contract-check.mjs` provar kassa, villkorsversioner, ånger och butikskoden, även i en byggd version för produktion.

## Källor

- Baymard: [Avoid horizontal tabs](https://baymard.com/blog/avoid-horizontal-tabs)
- Baymard: [Product list and filtering](https://baymard.com/research-articles/current-state-product-list-and-filtering)
- Baymard: [Product page UX](https://baymard.com/research-articles/current-state-ecommerce-product-page-ux)
- Baymard: [Homepage UX](https://baymard.com/research-articles/ecommerce-homepage-ux)
- Shopify: [temats delar, till exempel aviseringsrad, stor bild och utvalda varor](https://help.shopify.com/en/manual/online-store/themes/theme-structure/theme-features)
- Omlet: [tydliga kategorier för hönsskötsel](https://www.omlet.co.uk/shop/chicken-keeping-products/)
