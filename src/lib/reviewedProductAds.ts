type ReviewedProductAd = {
  shop: string;
  advertiser: string;
  body: string;
  label: string;
  href: string;
};

// Add only an exact product that fits the guide, is available, and has a
// verified tracking link for the Hönsgården channel. Do not copy into CMS HTML.
const reviewedProductAds = new Map<string, ReviewedProductAd>([
  ['vattenautomat-hons', {
    shop: 'P. Lindberg',
    advertiser: 'p-lindberg',
    body: 'Om din mätning visar att fem liter passar kan du jämföra den här behållaren med den du redan har. Kontrollera hur den fylls, diskas och får plats där hönsen dricker.',
    label: 'Se vattenbehållaren på 5 liter hos P. Lindberg',
    href: 'https://do.p-lindberg.se/t/t?a=1954027467&as=2056181186&t=2&tk=1&url=www.p-lindberg.se/vattenbehaallare-5-liter-9065351/',
  }],
  ['foderautomat-hons-valj-ratt', {
    shop: 'P. Lindberg',
    advertiser: 'p-lindberg',
    body: 'Jämför den här modellen på 6 kg om du behöver fylla på mer sällan. Kontrollera att alla höns kommer åt fodret och att automaten är lätt att plocka isär och rengöra.',
    label: 'Se foderautomaten på 6 kg hos P. Lindberg',
    href: 'https://do.p-lindberg.se/t/t?a=1954027467&as=2056181186&t=2&tk=1&url=www.p-lindberg.se/foderautomat-6-kg-9061297/',
  }],
  ['klacka-agg', {
    shop: 'P. Lindberg',
    advertiser: 'p-lindberg',
    body: 'För kycklinglådan efter kläckning, om kycklingarna föds upp utan höna: jämför måtten på värmetaket med utrymmet i lådan. Följ monteringsanvisningen och lämna en svalare del som kycklingarna kan gå till.',
    label: 'Se Willabs värmetak 25 × 25 cm hos P. Lindberg',
    href: 'https://do.p-lindberg.se/t/t?a=1954027467&as=2056181186&t=2&tk=1&url=www.p-lindberg.se/willab-vaermetak-25x25-cm-9075046/',
  }],
  ['automatisk-honslucka-jamforelse', {
    shop: 'Bonden',
    advertiser: 'bonden',
    body: 'Jämför monteringsmåtten för Kerbls kompletta set med öppningen i ditt hönshus. Prova att öppning och stängning fungerar med de inställningar du tänker använda innan du förlitar dig på automatiken.',
    label: 'Se Kerbls kompletta automatiska hönslucka hos Bonden',
    href: 'https://pin.bonden.se/t/t?a=1960530620&as=2056181186&t=2&tk=1&url=www.bonden.se/luckoeppnare/72195-honslucka-automatisk-komplett-till-honshus-kerbl-7389512094121.html',
  }],
]);

export function reviewedProductAdForArticle(slug: string): ReviewedProductAd | undefined {
  return reviewedProductAds.get(slug);
}
