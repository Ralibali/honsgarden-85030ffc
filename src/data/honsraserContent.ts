// Långform-innehåll för SEO-landningssidor om hönsraser.
// Skrivet i jag-perspektiv av en hönsägare med ~10 års erfarenhet av
// svenska hobbyflockar. Tonen ska vara konkret, ärlig och praktisk –
// inte uppslagsverk. Inga uppfunna siffror; värpsiffror och äggvikter
// är vedertagna riktvärden för raserna, inte unika mätningar.

export interface BreedRow {
  namn: string;
  ursprung: string;
  vikt: string;
  agg_per_ar: string;
  aggfarg: string;
  temperament: string;
  passar: string;
}

export interface ContentSection {
  id?: string;
  links?: { href: string; label: string }[];
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LongformPage {
  slug: string;
  path: string;
  title: string;            // <60 tecken
  description: string;      // 50–160 tecken
  h1: string;
  eyebrow: string;
  intro: string[];          // 2–3 stycken
  toc: string[];            // tankestreck för innehåll
  sections: ContentSection[];
  facts?: { label: string; value: string }[];
  sources?: { href: string; label: string }[];
  photoAlt?: string;
  breedTable?: BreedRow[];
  faq: { q: string; a: string }[];
  relatedLinks: { href: string; label: string }[];
  breedName?: string;       // om satt: koppling till breedLayingRates för värpstat
  canonicalPath?: string;   // om satt: canonical pekar hit istället för path
}

const standardRelated = [
  { href: '/blogg/bast-honsras-sverige', label: 'Bästa hönsraserna i Sverige – 12 raser jämförda' },
  { href: '/blogg/skaffa-hons-nyborjare', label: 'Skaffa höns – nybörjarguide' },
  { href: '/blogg/foder-till-hons-guide', label: 'Foder till höns – komplett guide' },
  { href: '/honskalender', label: 'Hönskalender och rutiner' },
  { href: '/blogg/kopa-hons', label: 'Köpa höns – så hittar du en bra säljare' },
  { href: '/verktyg/vad-kostar-hons', label: 'Vad kostar det att skaffa höns?' },
  { href: '/blogg/klacka-agg', label: 'Kläcka ägg hemma – dag för dag' },
];

// ---------- Hönsraser lista (140/mån, position 21) ----------
const honsraserLista: LongformPage = {
  slug: 'honsraser-lista',
  path: '/honsraser-lista',
  title: 'Hönsraser A–Ö – jämför stora och små raser | Hönsgården',
  description:
    'Lista över hönsraser i Sverige: svenska lantraser, klassiska hobbyraser, dvärgraser och hybrider med vikt, äggfärg och temperament.',
  h1: 'Hönsraser A–Ö – stora och små raser i Sverige',
  eyebrow: 'A–Ö-lista',
  intro: [
    'Jämför svenska lantraser, stora höns och dvärghöns utifrån äggfärg, storlek och temperament. I listan A–Ö hittar du rasporträtten och i tabellen kan du jämföra raser sida vid sida.',
  ],
  toc: [
    'Svenska lantraser',
    'Klassiska hobbyraser',
    'Dvärgraser',
    'Prydnadshöns',
    'Produktionshybrider',
    'Stor jämförelsetabell',
    'Vanliga frågor',
  ],
  sections: [
    {
      heading: 'Svenska lantraser',
      paragraphs: [
        'De svenska lantraserna är genbankshöns som bevaras av Svenska Lanthönsklubben. De är historiskt anpassade till vårt klimat och har överlag bra hälsa, även om värpningen är blygsammare än hybrider.',
      ],
      bullets: [
        'Skånsk blommehöna – blommig fjäderdräkt, omkring 150 ägg/år.',
        'Hedemora – mycket tålig, fjäderrik, perfekt för kalla vintrar.',
        'Bohuslän–Dals svarthöna – mörkt skinn och ben, ovanlig.',
        'Öländsk dvärghöna – kompakt och pigg.',
        'Gotlandshöna – smal, aktiv och en duktig värpare för en lantras.',
        'Åsbohöna – sällsynt, samlarintresse.',
        'Kindahöna – pigga och självständiga.',
        'Orusthöna – sällsynt västsvensk ras.',
      ],
    },
    {
      heading: 'Stora hönsraser',
      id: 'stora-honsraser',
      paragraphs: ['Brahma och cochin hör till de tyngre raserna. Jämför den vuxna hönans storlek med luckan, sittpinnarna och utrymmet framför redet innan du väljer. Här avses den stora varianten av varje ras.'],
      links: [
        { href: '/honsraser/brahma', label: 'Brahma – tung höna med fjädrar på benen' },
        { href: '/honsraser/orpington', label: 'Orpington – rund, fyllig fjäderdräkt' },
        { href: '/honsraser/cochin', label: 'Cochin – kraftigt befjädrad även på fötterna' },
        { href: '/honsraser/plymouth-rock', label: 'Plymouth Rock – amerikansk kombinationsras' },
        { href: '/honsraser/sussex', label: 'Sussex – nyfiken brittisk gårdshöna' },
        { href: '/honsraser/wyandotte', label: 'Wyandotte – rund kroppsform och roskam' },
      ],
    },
    {
      heading: 'Små hönsraser',
      id: 'dvargraser',
      paragraphs: [
        'Dvärgraserna tar mindre plats, äter mindre och passar små tomter, barnfamiljer och pedagogiskt syfte. De värper mindre ägg som ofta väger 35–45 gram istället för 60+.',
      ],
      bullets: [
        'Sebright – liten med tydligt kantade fjädrar. Läs mer: /honsraser/sebright',
        'Holländsk dvärg – pigg och liten.',
        'Wyandotte bantam – samma lugn som standard, halva storleken.',
        'Dvärgorpington – liten variant av orpington. Läs mer: /honsraser/orpington',
        'Öländsk dvärghöna – svensk dvärglantras. Läs mer: /honsraser/dvarghons',
        'Booted bantam – fjäderbenta dvärgar.',
      ],
    },
    {
      heading: 'Prydnadshöns',
      paragraphs: [
        'Här hamnar raser som man har för att de är vackra eller speciella, snarare än för produktion. Värpningen är ofta låg men de tillför karaktär.',
      ],
      bullets: [
        'Silkeshöna – ulligt fjäderdräkt, fantastisk ruvare.',
        'Polverara / Polish – höga fjädertofsar på huvudet.',
        'Houdan – tofs och muff.',
        'Frizzle – krullig fjäderdräkt.',
        'Ayam Cemani – helsvart inifrån och ut, sällsynt.',
      ],
    },
    {
      heading: 'Rasguider A–Ö',
      paragraphs: [
        'Här är alla enskilda rasguider vi har skrivit. Klicka dig vidare för fördjupning: värpning, temperament, vinterhärdighet i svenskt klimat, ljudnivå, nybörjarvänlighet och FAQ per ras.',
      ],
      bullets: [
        'Araucana – blå/gröna ägg, pigg. Läs mer: /honsraser/araucana',
        'Australorp – lugn högvärpare (~250). Läs mer: /honsraser/australorp',
        'Barnevelder – mörkbruna ägg, snäll. Läs mer: /honsraser/barnevelder',
        'Bielefelder – modern autosexande allroundras. Läs mer: /honsraser/bielefelder',
        'Bohuslän-Dals svarthöna – svensk lantras, svart. Läs mer: /honsraser/bohuslan-dals-svarthona',
        'Brahma – lugn jätte. Läs mer: /honsraser/brahma',
        'Cochin – fluffig ruvare. Läs mer: /honsraser/cochin',
        'Dvärghöns – översikt av dvärgraser. Läs mer: /honsraser/dvarghons',
        'Faverolle – lugn skäggig fransk ras. Läs mer: /honsraser/faverolle',
        'Frisisk höna – pigg gammal lantras. Läs mer: /honsraser/frisisk-hona',
        'Gotlandshöna – svensk lantras, aktiv. Läs mer: /honsraser/gotlandshona',
        'Hedemorahöna – extremt vinterhärdig svensk lantras. Läs mer: /honsraser/hedemorahona',
        'Kindahöna – östgötsk svensk lantras. Läs mer: /honsraser/kindahona',
        'Maran – chokladbruna ägg. Läs mer: /honsraser/maran',
        'New Hampshire – snällare version av RIR. Läs mer: /honsraser/new-hampshire',
        'Orpington – fluffig allroundras. Läs mer: /honsraser/orpington',
        'Plymouth Rock – trygg amerikansk klassiker. Läs mer: /honsraser/plymouth-rock',
        'Rhode Island Red – härdig brunvärpare. Läs mer: /honsraser/rhode-island-red',
        'Sebright – vacker prydnadsdvärg. Läs mer: /honsraser/sebright',
        'Silkeshöns – världens bästa ruvare. Läs mer: /honsraser/silkeshons',
        'Skånsk blommehöna – sydsvensk lantras. Läs mer: /honsraser/skansk-blommehona',
        'Sussex – nyfiken engelsk allroundras. Läs mer: /honsraser/sussex',
        'Vit leghorn – italiensk högvärpare. Läs mer: /honsraser/vit-leghorn',
        'Vorwerk – ovanlig tysk bicolour. Läs mer: /honsraser/vorwerk',
        'Welsumer – terrakotta-bruna prickiga ägg. Läs mer: /honsraser/welsumer',
        'Wyandotte – kompakt lugn allroundras. Läs mer: /honsraser/wyandotte',
        'Öländsk höna – svensk lantras-dvärg. Läs mer: /honsraser/olandsk-hona',
      ],
    },
    {
      heading: 'Produktionshybrider',
      paragraphs: [
        'Hybriderna är inte “raser” i strikt mening utan korsningar avlade för maximal äggvolym. De är vanliga att köpa unga från större uppfödare.',
      ],
      bullets: [
        'ISA Brown – ~300 ägg år 1, snäll, brun ägg.',
        'Lohmann Brown – mycket lik ISA, stabil värpning.',
        'Bovans Brown – brunbrukshöna.',
        'Hisex – vitvärpande hybrid.',
        'Dekalb White – vita ägg, livlig.',
      ],
    },
  ],
  breedTable: [
    { namn: 'Skånsk blommehöna', ursprung: 'Sverige', vikt: '2–3,5 kg', agg_per_ar: '~150', aggfarg: 'Benvit till ljusbrun', temperament: 'Lugn', passar: 'Familj' },
    { namn: 'Hedemora', ursprung: 'Sverige', vikt: '1,5–2,5 kg', agg_per_ar: '~150', aggfarg: 'Benvit till ljusbrun', temperament: 'Tålig', passar: 'Kall vinter' },
    { namn: 'Bohusläns svarthöna', ursprung: 'Sverige', vikt: '1,5–2 kg', agg_per_ar: '~150', aggfarg: 'Krämvit', temperament: 'Pigg', passar: 'Ovanlig samling' },
    { namn: 'Öländsk dvärghöna', ursprung: 'Sverige', vikt: '0,6–0,9 kg', agg_per_ar: '~120', aggfarg: 'Vit', temperament: 'Aktiv', passar: 'Liten tomt' },
    { namn: 'Orpington', ursprung: 'England', vikt: '3–4,5 kg', agg_per_ar: '~180', aggfarg: 'Beige', temperament: 'Mjuk', passar: 'Barnfamilj' },
    { namn: 'Wyandotte', ursprung: 'USA', vikt: '2,5–3,5 kg', agg_per_ar: '~200', aggfarg: 'Krämbeige', temperament: 'Lugn', passar: 'Allround' },
    { namn: 'Sussex', ursprung: 'England', vikt: '3,2–4,1 kg', agg_per_ar: '~200', aggfarg: 'Beige till brun', temperament: 'Social', passar: 'Frigående' },
    { namn: 'Plymouth Rock', ursprung: 'USA', vikt: '2,5–3,5 kg', agg_per_ar: '~200', aggfarg: 'Beige', temperament: 'Trygg', passar: 'Hobby' },
    { namn: 'Rhode Island Red', ursprung: 'USA', vikt: '2,5–3,5 kg', agg_per_ar: '~250', aggfarg: 'Brun', temperament: 'Aktiv', passar: 'Värpning' },
    { namn: 'Marans', ursprung: 'Frankrike', vikt: '2,6–4 kg', agg_per_ar: '150–200', aggfarg: 'Mörkbrun', temperament: 'Lugn', passar: 'Vackra ägg' },
    { namn: 'Araucana', ursprung: 'Chile', vikt: '1,8–2,3 kg', agg_per_ar: '~200', aggfarg: 'Blå', temperament: 'Pigg', passar: 'Försäljning' },
    { namn: 'Brahma', ursprung: 'USA/Asien', vikt: '4,3–5,4 kg', agg_per_ar: '~140', aggfarg: 'Ljusbrun', temperament: 'Lugn jätte', passar: 'Sällskap' },
    { namn: 'Silkeshöna', ursprung: 'Asien', vikt: '0,8–1,5 kg', agg_per_ar: '~100', aggfarg: 'Krämvit', temperament: 'Mycket lugn', passar: 'Ruvning' },
    { namn: 'Sebright (dvärg)', ursprung: 'England', vikt: '0,5–0,7 kg', agg_per_ar: '~80', aggfarg: 'Liten vit', temperament: 'Aktiv', passar: 'Prydnad' },
    { namn: 'ISA Brown (hybrid)', ursprung: 'Frankrike', vikt: '2 kg', agg_per_ar: '~300', aggfarg: 'Brun', temperament: 'Snäll', passar: 'Äggvolym' },
    { namn: 'Lohmann Brown (hybrid)', ursprung: 'Tyskland', vikt: '2 kg', agg_per_ar: '~300', aggfarg: 'Brun', temperament: 'Snäll', passar: 'Äggvolym' },
  ],
  faq: [
    { q: 'Hur många hönsraser finns i Sverige?', a: 'Drygt 25–30 räknas som vanliga i hobbyflockar, plus de svenska lantraserna och ett antal sällsynta utställningsraser.' },
    { q: 'Vilken hönsras är vanligast i Sverige?', a: 'Bland hobbyflockar är orpington, wyandotte och sussex bland de absolut vanligaste. I produktion dominerar ISA Brown och Lohmann Brown.' },
    { q: 'Är hybridhöns en egen ras?', a: 'Nej, det är korsningar mellan olika linjer som avlats för stora ägg eller mycket kött. De är inte stamboksförda raser.' },
    { q: 'Vilken ras lägger blå ägg?', a: 'Araucana, Cream Legbar och vissa korsningar (ibland kallade Easter Eggers) lägger blå eller grönaktiga ägg.' },
  ],
  relatedLinks: standardRelated,
};

// ---------- Dvärghöns (480/mån, position 30) ----------
const dvarghons: LongformPage = {
  slug: 'dvarghons',
  path: '/honsraser/dvarghons',
  title: 'Dvärghöns – små höns för tomten | Hönsgården',
  description:
    'Dvärghöns är perfekta för små tomter, barnfamiljer och de som vill ha färre ägg men mer charm. Guide till raser, skötsel och ägg.',
  h1: 'Dvärghöns – små höns med stor personlighet',
  eyebrow: 'Guide till dvärghöns',
  intro: [
    'Dvärghöns – eller bantamhöns som många säger – är en favoritkategori för många hobbyhönsägare. De tar mindre plats, äter mindre, är ofta otroligt charmiga och passar familjer där hönsen ska vara en del av vardagen snarare än en äggfabrik. Jag har själv haft öländska dvärghöns och wyandotte bantam i mindre flockar och kan varmt rekommendera dem till nybörjare.',
    'Den här guiden går igenom vad dvärghöns egentligen är, vilka raser som finns, hur mycket ägg du kan räkna med, hur du sköter dem och vad du ska tänka på om du redan har stora höns och funderar på att blanda.',
  ],
  toc: [
    'Vad är dvärghöns?',
    'Populära dvärgraser',
    'Hur många ägg lägger en dvärghöna?',
    'Skötsel och hönshus för dvärgar',
    'Att blanda dvärghöns med stora höns',
    'Vanliga frågor',
  ],
  sections: [
    {
      heading: 'Vad är dvärghöns?',
      paragraphs: [
        'Dvärghöns delas i två grupper: äkta dvärgraser (true bantams) som bara finns i miniatyr, och miniatyrer av större raser. Sebright, holländsk dvärg och öländsk dvärghöna är exempel på äkta dvärgar. Wyandotte bantam, orpington bantam och plymouth rock bantam är miniatyrversioner av sina större kusiner.',
        'En dvärghöna väger typiskt mellan 600 gram och 1,2 kilo. Det är ungefär en tredjedel av en standardhöna. Äggen är också mindre, ofta 35–45 gram istället för 55–65 gram, men ändå fullt användbara i köket. Jag brukar säga till nybörjare att “två dvärghönsägg är ett vanligt ägg” – det stämmer inte riktigt matematiskt, men praktiskt ofta bra.',
      ],
    },
    {
      heading: 'Populära dvärgraser',
      paragraphs: [
        'Det finns dussintals dvärgraser. Här är de som du oftast ser i Sverige och som jag rekommenderar att titta på:',
      ],
      bullets: [
        'Öländsk dvärghöna – svensk lantras, kompakt, värper hyfsat, klarar vintern fint.',
        'Wyandotte bantam – samma lugn som stora wyandotte, halva storleken, kommer i många färger.',
        'Orpington bantam – fluffig och snäll, perfekt familjehöna.',
        'Sebright – små guld- eller silverspetsade, mer prydnad än värphöna.',
        'Holländsk dvärg – pigg, social, lägger flitigt små ägg.',
        'Booted bantam – fjäderbenta, charmiga.',
        'Silkeshöna – tekniskt en lättviktsras snarare än dvärg, men ofta i samma kategori.',
      ],
    },
    {
      heading: 'Hur många ägg lägger en dvärghöna?',
      paragraphs: [
        'Räkna med 100–180 ägg per år beroende på ras. Öländsk dvärghöna och holländsk dvärg ligger högt, sebright och booted lägre. Äggen är mindre men ofta otroligt smakrika och passar utmärkt till bakning, frukost eller äggröra om man tar två istället för ett.',
        'En liten flock med fem dvärghöns räcker bra för en familj som äter ägg några gånger i veckan. Det blir inte de stora säljvolymerna, men det blir alltid något i äggkorgen.',
      ],
    },
    {
      heading: 'Skötsel och hönshus för dvärgar',
      paragraphs: [
        'Dvärghöns behöver lite mindre yta än stora höns men principerna är samma: torrt och dragfritt hönshus, sittpinne, rede, rastgård och rovdjurssäkring. Eftersom de är små kan de bli byten för katter, kråkor och måsar mer än stora höns – tänk extra på taknät eller överbyggd rastgård.',
        'Foderåtgången är cirka en tredjedel av en stor höna, runt 70–90 gram per dygn. De äter samma värpfoder som vanliga höns, gärna kompletterat med musselskal för bra äggskal. Vinterhärdigheten är ras-beroende: hedemora-släkten och fjäderrika raser klarar kyla mycket bra, sebright är känsligare.',
        'Det enda jag tycker man särskilt ska tänka på är att dvärghöns ofta vill ruva. Sätt rätt antal ägg under en ruvande dvärghöna (6–8 räcker) och låt henne inte ruva igen direkt efteråt, för det sliter på små höns.',
      ],
    },
    {
      heading: 'Att blanda dvärghöns med stora höns',
      paragraphs: [
        'Det går att blanda – men introducera dem försiktigt. Stora höns kan hacka och köra över små i hierarkikampen, särskilt vid kommande matplats och sittpinne. Min erfarenhet är att blandning fungerar bäst när:',
      ],
      bullets: [
        'Du har gott om plats, både i hönshus och rastgård.',
        'Du introducerar nya genom delad rastgård i några dagar innan ihopsläpp.',
        'Du har flera matskålar och vattenkällor utspridda.',
        'Du har sittpinnar i flera höjder.',
        'De stora hönsens raser har lugnt temperament – orpington och wyandotte funkar bra, en aggressiv leghorn kanske inte.',
      ],
    },
  ],
  faq: [
    { q: 'Hur många ägg lägger en dvärghöna per år?', a: 'Vanligen 100–180 ägg per år beroende på ras. Äggen är mindre, ofta 35–45 gram.' },
    { q: 'Klarar dvärghöns svensk vinter?', a: 'Ja, de flesta klarar svensk vinter bra om hönshuset är torrt och dragfritt. Fjäderrika och svenska raser är extra härdiga.' },
    { q: 'Hur mycket plats behöver dvärghöns?', a: 'Räkna med minst 1 kvm hönshus per 3–4 höns och en rastgård på minst 5–10 kvm per höna för bra trivsel.' },
    { q: 'Kan dvärghöns vara med stora höns i flocken?', a: 'Ja, men introducera dem gradvis och säkerställ flera mat- och vattenplatser så hierarkin inte blir orättvis.' },
    { q: 'Vad är skillnaden mellan dvärghöns och bantam?', a: 'Det är samma sak. Bantam är det engelska ordet, dvärghöns det svenska.' },
  ],
  relatedLinks: standardRelated,
};

import { BREED_NEXT_STEP_LINKS, documentTitleForPath } from '../lib/prerenderTopicPages';
import { BREED_PROFILES, buildBreedPage, breedHref, breedLabel } from './honsraserBreedProfiles.ts';

const staticPages: Record<string, LongformPage> = {
  'honsraser-lista': honsraserLista,
  dvarghons,
};

const breedPages: Record<string, LongformPage> = Object.fromEntries(
  BREED_PROFILES.map((b) => [b.slug, buildBreedPage(b)]),
);

export const longformPages: Record<string, LongformPage> = {
  ...staticPages,
  ...breedPages,
};

interface ReviewedGuide {
  name: string;
  description: string;
  intro: string;
  facts: NonNullable<LongformPage['facts']>;
  sections: ContentSection[];
  faq: LongformPage['faq'];
  related: string[];
  sources: NonNullable<LongformPage['sources']>;
  photoAlt: string;
}
const reviewed = import.meta.glob<ReviewedGuide>('./breed-guides/*.json', { eager: true, import: 'default' });
for (const [file, guide] of Object.entries(reviewed)) {
  const slug = file.split('/').pop()!.replace('.json', '');
  const path = '/honsraser/' + slug;
  const name = guide.name;
  longformPages[slug] = {
    slug, path, eyebrow: 'Rasguide', toc: guide.sections.map(section => section.heading),
    breedName: name, h1: name + ' – ägg, temperament och skötsel',
    title: documentTitleForPath(path, name + ' – ägg, temperament och skötsel | Hönsgården'),
    description: guide.description, intro: [guide.intro], facts: guide.facts, photoAlt: guide.photoAlt,
    sections: guide.sections, faq: guide.faq, sources: guide.sources,
    relatedLinks: [
      { href: '/honsraser-lista', label: 'Alla hönsraser A–Ö' },
      ...guide.related.map(r => ({ href: breedHref(r), label: breedLabel(r) })),
      { href: '/blogg/vad-kostar-en-hona', label: 'Vad kostar en höna att köpa?' },
      ...BREED_NEXT_STEP_LINKS,
    ],
  };
}

export const longformSlugs = Object.keys(longformPages);
export const breedLongformSlugs = Object.keys(breedPages);
