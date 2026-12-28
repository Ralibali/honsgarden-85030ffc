/** Individually selected buying-guide resources. Product URLs always come from the live catalog. */
const product = (merchant, externalId, note) => ({ merchant, externalId, note });
const feeder = product('p-lindberg', '9061297', 'Jämför påfyllning, ätplatser och hur delarna rengörs.');
const water = product('p-lindberg', '9065351', 'Kontrollera att fem liter, påfyllningen och placeringen fungerar hos dig.');
const storage = product('p-lindberg', '9077431', 'Jämför mått och lock med säcken och platsen där fodret ska stå.');
const feed = product('firstvet', '26940', 'Läs fodertyp, målgrupp och utfodringsanvisning på den aktuella säcken.');
const nest = product('p-lindberg', '9063893', 'Kontrollera innermått, infästning och åtkomst för rengöring.');
const twoNests = product('p-lindberg', '9066924', 'Jämför två rum med utrymmet och placeringen i ditt hönshus.');
const door = product('p-lindberg', '9059042', 'Lyfter en lucka på högst 2,5 kg upp till 60 cm. Fråga om ström och ljusstyrning.');
const fence = product('bonden', '072798', 'Kontrollera näthöjd, maskor, markkontakt och vad som behöver köpas separat.');
const fenceKit = product('p-lindberg', '9072836', 'Jämför paketets delar med sträckan och platsen du vill hägna in.');
const sand = product('firstvet', '26938', 'Jämför mängd och placering för den torra sandbadplatsen.');
const brooder = product('p-lindberg', '9075046', 'För kycklinglådan: kontrollera mått och följ tillverkarens monteringsanvisning.');
const heater = product('bonden', 'DBV20', 'Kontrollera att vattenautomaten passar plattan och följ el- och monteringsanvisningen.');

const p = (id, note) => product('p-lindberg', id, note);
const incubatorSmall = p('9066846', '12 hönsägg. Vänder äggen själv. Fukten styr du genom att fylla fler vattenkärl.');
const incubatorLarge = p('9071676', '22 hönsägg. Vänder äggen själv, visar luftfuktigheten och fylls på utifrån.');
const incubatorEggtech = p('9066845', '12 hönsägg. Vänder varannan timme och har två vattenbehållare som fylls utifrån.');
const candler = p('9075393', 'Lys genom äggen för att se vilka som utvecklas.');
const brooderLarge = p('9075047', 'Större värmetak för en större kull. Jämför måtten med lådan.');
const chickFeeder = p('9075388', 'Smal öppning som är gjord för att minska spillet.');
const chickWater = p('9075384', 'Liten automat på ben. Kontrollera att kycklingarna når vattnet.');
const feederLarge = p('9061298', 'Rymmer mer än 6-kilosmodellen. Du behöver ändå titta till fodret varje dag.');
const feederCovered = p('9071242', 'Butiken anger musskydd. Fråga hur skyddet fungerar där automaten ska stå.');
const waterLarge = p('9075387', 'Tio liter på ben. En full automat väger över tio kilo.');
const waterNipple = p('9075382', 'Tolv liter för upphängning med tre nipplar. Se till att alla höns lär sig använda dem.');
const nestSmall = p('9063767', 'Butiken anger att redet passar cirka fem hönor.');
const nestSingle = p('9066923', 'Ett rum för väggmontering. Jämför innermåttet med dina höns.');
const doorSmall = p('9060295', 'Säljs som 220 × 330 mm, men sidan nämner även andra mått. Fråga före köp.');
const doorLarge = p('9060296', 'Säljs som 300 × 400 mm, men sidan nämner även andra mått. Fråga före köp.');
const netting = p('9067854', '106 cm högt och 50 meter långt. Nätet behöver ett elaggregat.');
const coop = p('9064905', 'Hönshus i trä med rede, sittpinne och utegård. Kontrollera måtten mot antalet höns.');
const coopLarge = p('9061609', 'Större hönshus med hönsgård. Jämför yta, ventilation och rengöring.');
const coopRun = p('9064906', 'Extra rastgård till ett hönshus. Kontrollera att den passar ditt hus.');

const guide = (slug, label) => ({ slug, label });
const feedingGuide = guide('foder-till-hons-guide', 'Foder till höns – märkning, åtgång och förvaring');
const feederGuide = guide('foderautomat-hons-valj-ratt', 'Välj foderautomat efter påfyllning och ätplatser');
const waterGuide = guide('vattenautomat-hons', 'Välj vattenautomat och planera rengöringen');
const storageGuide = guide('foderforvaring-hons-jamfor-behallare', 'Jämför behållare för foderförvaring');
const nestGuide = guide('varprede-hons', 'Värpreden: mått, placering och skötsel');
const doorGuide = guide('automatisk-honslucka-jamforelse', 'Jämför automatiska hönsluckor');
const runGuide = guide('honsgard-guide', 'Planera hönsgårdens nät, mark och grind');
const buildGuide = guide('bygga-honshus', 'Planera och bygg hönshuset');
const incubatorGuide = guide('aggklackningsmaskin', 'Jämför tre äggkläckningsmaskiner');
const hatchGuide = guide('klacka-agg', 'Kläck ägg hemma, dag för dag');
const chickGuide = guide('kycklingstart', 'Ta emot kycklingarna de första veckorna');
const winterGuide = guide('hons-pa-vintern', 'Planera vatten och skötsel på vintern');

export const ARTICLE_RESOURCES = {
  'skaffa-hons-nyborjare': { title: 'Jämför utrustningen till den första flocken', products: [feeder, water, sand], guides: [buildGuide, feedingGuide] },
  'bygga-honshus': { title: 'Mät för inredningen innan du beställer', products: [nest, door, water], guides: [nestGuide, doorGuide] },
  'honshus-guide': { title: 'Jämför inredning till ditt hönshus', products: [nest, door, sand], guides: [buildGuide, runGuide, doorGuide] },
  'honsgard-guide': { title: 'Jämför delar till inhägnaden', products: [netting, fence, coopRun, sand], guides: [buildGuide, doorGuide] },
  'foder-till-hons-guide': {
    title: 'Jämför foder, utfodring och förvaring',
    products: [feed, feeder, storage],
    guides: [feederGuide, storageGuide, guide('snackskal-och-grit-hons', 'Skillnaden mellan snäckskal och grit')],
  },
  'vad-ater-hons': { title: 'Kontrollera säcken och hela inköpet', products: [feed, storage], guides: [feedingGuide, storageGuide] },
  'foderautomat-hons-valj-ratt': { title: 'Jämför automaten med rutinen runt den', products: [feeder, feederLarge, feederCovered, storage], guides: [feedingGuide, waterGuide] },
  'foderforvaring-hons-jamfor-behallare': { title: 'Jämför behållaren med säcken och påfyllningen', products: [storage, feed, feeder], guides: [feedingGuide, feederGuide] },
  'vattenautomat-hons': { title: 'Jämför vattenbehållare och vinterlösning', products: [water, waterLarge, waterNipple, heater], guides: [winterGuide, feederGuide] },
  'varprede-hons': { title: 'Jämför reden före montering', products: [nestSmall, nestSingle, nest, twoNests], guides: [buildGuide, guide('sittpinnar-hons', 'Planera sittpinnarnas mått och placering')] },
  'klacka-agg': { title: 'Jämför utrustning för kläckning', products: [incubatorSmall, incubatorLarge, candler, brooder], guides: [incubatorGuide, chickGuide] },
  'automatisk-honslucka-jamforelse': { title: 'Öppnare och luckor hos P. Lindberg', products: [door, doorSmall, doorLarge], guides: [buildGuide, runGuide] },
  'hons-pa-vintern': { title: 'Jämför utrustning för vinterrutinen', products: [heater, water, storage], guides: [waterGuide, storageGuide] },
  'aggklackningsmaskin': { title: 'Se maskinerna i jämförelsen', products: [incubatorSmall, incubatorLarge, incubatorEggtech, candler], guides: [hatchGuide, chickGuide] },
  'kycklingstart': { title: 'Jämför utrustning till kycklinglådan', products: [brooder, brooderLarge, chickFeeder, chickWater], guides: [incubatorGuide, hatchGuide] },
  'varmelampa-hons': { title: 'Jämför värmetak för kycklingar', products: [brooder, brooderLarge], guides: [chickGuide, winterGuide] },
  'bast-honsras-sverige': { title: 'Utrustning till flocken du har valt', products: [coop, feeder, water, nestSmall], guides: [] },
  'kopa-hons': { title: 'Ha det här på plats innan hönsen kommer', products: [feeder, water, nestSmall], guides: [buildGuide, feedingGuide] },
  'honshus-2026-kompletta-kopguiden': { title: 'Jämför hönshus och tillbehör', products: [coop, coopLarge, coopRun, door], guides: [buildGuide, nestGuide, doorGuide] },
  'satt-att-minska-foderkostnader': { title: 'Jämför utrustning för mindre spill', products: [feeder, storage, feed], guides: [feederGuide, guide('vad-ater-hons', 'Läs fodermärkningen och jämför säckar')] },
};

const SHOPS = { 'p-lindberg': ['do.p-lindberg.se', 'P. Lindberg'], bonden: ['pin.bonden.se', 'Bonden'], firstvet: ['do.shop.firstvet.com', 'FirstVet'] };
const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function articleResourcesFor(slug) {
  return Object.hasOwn(ARTICLE_RESOURCES, slug) ? ARTICLE_RESOURCES[slug] : null;
}

/** Exact SKU + merchant only; no substitute, fabricated price or static availability fallback. */
export function articleProducts(slug, catalog = []) {
  return (articleResourcesFor(slug)?.products ?? []).flatMap(ref => {
    const item = catalog.find(p => p.advertiser === ref.merchant && p.externalId === ref.externalId && p.source === 'database' && p.inStock === true);
    if (!item) return [];
    try {
      const url = new URL(item.trackingUrl);
      if (url.protocol !== 'https:' || url.username || url.password || url.hostname !== SHOPS[ref.merchant][0] || url.searchParams.get('as') !== '2056181186') return [];
    } catch { return []; }
    return [{ ...item, note: ref.note, shop: SHOPS[ref.merchant][1] }];
  });
}

/** Shared browser/prerender editorial links, restricted to published target articles. */
export function injectArticleGuideLinks(html, slug, publishedPosts = []) {
  const resources = articleResourcesFor(slug);
  if (!resources || html.includes('data-article-guide-links')) return html;
  const published = new Set(publishedPosts.map(post => post.slug));
  const linked = new Set([...html.matchAll(/href=["'](?:https?:\/\/(?:www\.)?honsgarden\.se)?\/blogg\/([^"'/?#]+)[^"']*["']/gi)].map(match => match[1]));
  const guides = resources.guides.filter(item => item.slug !== slug && published.has(item.slug) && !linked.has(item.slug));
  if (!guides.length) return html;
  const block = `<aside data-article-guide-links="${escape(slug)}" class="my-7 rounded-lg border border-border p-4"><p class="font-semibold">Nästa steg i hönsgården</p><ul>${guides.map(item => `<li><a href="/blogg/${escape(item.slug)}">${escape(item.label)}</a></li>`).join('')}</ul></aside>`;
  const sources = /<h2\b[^>]*>\s*Källor(?:\s|<|$)/i.exec(html);
  return sources ? html.slice(0, sources.index) + block + html.slice(sources.index) : html + block;
}
