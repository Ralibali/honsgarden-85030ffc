import { SEO_LANDING_PAGES } from '../src/data/seoLandingPages.mjs';
import { existsSync, readFileSync, readdirSync } from "node:fs";
import {
  assertDemoPageHtml,
  assertHomePageHtml,
  assertTopicPageHtml,
  extractH1Texts,
  extractRootInnerHtml,
  extractTitle,
  escapeHtml,
} from "../src/lib/prerenderTopicPages.mjs";
import { CONTEXTUAL_CTAS, assertContextualRegisterCta } from "../src/lib/contextualRegisterCtas.mjs";

const required = [
  "dist/index.html",
  "dist/404.html",
  "dist/sitemap.xml",
  "dist/blogg/index.html",
  "dist/honsraser-lista/index.html",
  "dist/salja-agg/index.html",
  "dist/demo/index.html",
  "dist/integritet/index.html",
  "dist/terms/index.html",
];

for (const file of required) {
  if (!existsSync(file)) throw new Error(`SEO-build saknar ${file}`);
}

// Both URLs are used by App Store Connect and must work before the SPA boots.
for (const [route, heading] of [['integritet', 'Integritetspolicy'], ['terms', 'Användarvillkor']]) {
  const html = readFileSync(`dist/${route}/index.html`, 'utf8');
  const body = extractRootInnerHtml(html);
  if (extractH1Texts(body)[0] !== heading || !body.includes('Personuppgiftsansvarig') ||
      !body.includes('mailto:info@auroramedia.se') || !html.includes('name="robots" content="noindex') ||
      !html.includes(`rel="canonical" href="https://honsgarden.se/${route}"`)) {
    throw new Error(`Fel innehåll eller metadata för /${route} utan JavaScript`);
  }
}

const sitemap = readFileSync("dist/sitemap.xml", "utf8");
if (!sitemap.includes("<urlset")) throw new Error("sitemap.xml är inte giltig XML");
if (!sitemap.includes("https://honsgarden.se/blogg/bast-honsras-sverige")) {
  throw new Error("sitemap.xml saknar /blogg/bast-honsras-sverige");
}
if (/https:\/\/honsgarden\.se\/app(?:<|\/)/.test(sitemap)) {
  throw new Error("sitemap.xml innehåller /app");
}
if (/https:\/\/honsgarden\.se\/(?:login|reset-password|inbjudan|demo)(?:<|\/|\?)/.test(sitemap)) {
  throw new Error("sitemap.xml innehåller robots-blockerad URL");
}

// Every PDF sales route must survive the final prerender sitemap overwrite.
for (const slug of ['mina-forsta-hons', 'vinterklar-honsgard', 'aggbodens-saljpaket', 'klackdagboken', 'fran-honsgard-till-aggbod']) {
  const path = `/guider/${slug}`;
  const html = readFileSync(`dist${path}/index.html`, 'utf8');
  if (!sitemap.includes(`<loc>https://honsgarden.se${path}</loc>`)) throw new Error(`Sitemap saknar PDF-produkten ${slug}`);
  if (!html.includes(`rel="canonical" href="https://honsgarden.se${path}"`)) throw new Error(`Fel canonical för ${slug}`);
  const headings = extractH1Texts(html);
  if (headings.length !== 1 || headings[0] === 'Hönsgården' || !extractTitle(html).startsWith(headings[0] + ' –')) throw new Error(`Fel produkt-H1 för ${slug}`);
  if (!html.includes('-smakprov.pdf')) throw new Error(`Smakprov saknas för ${slug}`);
}

const excluded = new Set(["kategori", "tagg", "bast-honsras-sverige", "foder-till-hons-guide"]);
const articles = readdirSync("dist/blogg", { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !excluded.has(entry.name));
if (articles.length < 5) throw new Error(`För få prerenderade bloggartiklar: ${articles.length}`);

assertHomePageHtml(readFileSync("dist/index.html", "utf8"));
assertDemoPageHtml(readFileSync("dist/demo/index.html", "utf8"));

const topicPages = [
  {
    file: "dist/honsraser/orpington/index.html",
    path: "/honsraser/orpington",
    topicH1: "Orpington",
    titleIncludes: ["Orpington-höna", "~180"],
  },
  {
    file: "dist/honsraser/sussex/index.html",
    path: "/honsraser/sussex",
    topicH1: "Sussex",
    titleIncludes: ["Sussex höns", "~200"],
  },
  {
    file: "dist/blogg/berakna-foderkostnad-for-hons/index.html",
    path: "/blogg/berakna-foderkostnad-for-hons",
    topicH1: "Beräkna foderkostnad för höns enkelt",
    titleIncludes: ["foderkostnad", "kalkyl"],
  },
];

for (const page of topicPages) {
  if (!existsSync(page.file)) throw new Error(`SEO-build saknar ${page.file}`);
  assertTopicPageHtml(readFileSync(page.file, "utf8"), page);
}

for (const cta of CONTEXTUAL_CTAS) {
  const file = `dist${cta.path}/index.html`;
  if (!existsSync(file)) throw new Error(`SEO-build saknar ${file}`);
  assertContextualRegisterCta(readFileSync(file, "utf8"), cta);
}

function decodeHtml(value = "") {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function extractQuotedField(block, field) {
  const match = block.match(new RegExp(`${field}:\\s*'((?:\\\\'|[^'])*)'`));
  if (!match) throw new Error(`Saknar ${field} i SaljaAgg.tsx useSeo`);
  return match[1].replace(/\\'/g, "'");
}

function parseSaljaAggUseSeo() {
  const source = readFileSync("src/pages/SaljaAgg.tsx", "utf8");
  const match = source.match(/useSeo\(\{([\s\S]*?)\n {2}\}\);/);
  if (!match) throw new Error("SaljaAgg.tsx saknar useSeo-anrop");
  return {
    title: extractQuotedField(match[1], "title"),
    description: extractQuotedField(match[1], "description"),
  };
}

function attr(html, pattern, label) {
  const match = html.match(pattern);
  if (!match) throw new Error(`/salja-agg saknar ${label}`);
  return decodeHtml(match[1]);
}

const saljaAggSeo = parseSaljaAggUseSeo();
const saljaAggHtml = readFileSync("dist/salja-agg/index.html", "utf8");
const saljaAggBody = extractRootInnerHtml(saljaAggHtml);
const saljaAggHeadings = extractH1Texts(saljaAggBody);
if (saljaAggHeadings.length !== 1 || !saljaAggHeadings[0].includes("Sälj ägg") ||
    !saljaAggBody.includes("Dela länken till säljsidan") ||
    !saljaAggBody.includes("Köparen bokar förpackningar på säljsidan") ||
    !saljaAggBody.includes("Kontrollera i din bank eller Swish") ||
    !saljaAggBody.includes('href="/login?mode=register"')) {
  throw new Error("/salja-agg saknar synlig bokningsguide, betalningskontroll eller registreringslänk före JavaScript");
}
const saljaAggTitle = attr(saljaAggHtml, /<title>([\s\S]*?)<\/title>/i, "title");
const saljaAggDescription = attr(saljaAggHtml, /<meta name="description" content="([^"]*)"/i, "meta description");
const saljaAggOgTitle = attr(saljaAggHtml, /<meta property="og:title" content="([^"]*)"/i, "og:title");
const saljaAggOgDescription = attr(saljaAggHtml, /<meta property="og:description" content="([^"]*)"/i, "og:description");
const saljaAggTwitterTitle = attr(saljaAggHtml, /<meta name="twitter:title" content="([^"]*)"/i, "twitter:title");
const saljaAggTwitterDescription = attr(saljaAggHtml, /<meta name="twitter:description" content="([^"]*)"/i, "twitter:description");
const saljaAggJsonLdRaw = attr(
  saljaAggHtml,
  /<script type="application\/ld\+json" id="json-ld-prerendered">([\s\S]*?)<\/script>/i,
  "prerenderad WebPage JSON-LD",
);
const saljaAggJsonLd = JSON.parse(saljaAggJsonLdRaw);

if (saljaAggTitle !== saljaAggSeo.title) {
  throw new Error(`/salja-agg title matchar inte useSeo: ${saljaAggTitle}`);
}
if (saljaAggDescription !== saljaAggSeo.description) {
  throw new Error("/salja-agg meta description matchar inte useSeo");
}
if (saljaAggOgTitle !== saljaAggSeo.title || saljaAggOgDescription !== saljaAggSeo.description) {
  throw new Error("/salja-agg og-taggar matchar inte useSeo");
}
if (saljaAggTwitterTitle !== saljaAggSeo.title || saljaAggTwitterDescription !== saljaAggSeo.description) {
  throw new Error("/salja-agg twitter-taggar matchar inte useSeo");
}
if (saljaAggJsonLd["@type"] !== "WebPage") {
  throw new Error(`/salja-agg JSON-LD måste vara WebPage, fick ${saljaAggJsonLd["@type"]}`);
}
if (saljaAggJsonLd.name !== saljaAggSeo.title || saljaAggJsonLd.description !== saljaAggSeo.description) {
  throw new Error("/salja-agg WebPage JSON-LD name/description matchar inte useSeo");
}
if (/regler|priser/i.test(saljaAggTitle) || /regler|prissättning|priser/i.test(saljaAggDescription)) {
  throw new Error("/salja-agg first-byte SEO leder med regler/priser");
}

const reglerFile = "dist/guider/salja-agg-regler/index.html";
if (!existsSync(reglerFile)) throw new Error(`SEO-build saknar ${reglerFile}`);
const reglerHtml = readFileSync(reglerFile, "utf8");
const reglerH1s = extractH1Texts(reglerHtml);
const reglerTitle = extractTitle(reglerHtml);
if (reglerTitle !== "Sälja ägg från egna höns – reglerna i klartext (2026)") {
  throw new Error(`/guider/salja-agg-regler title ändrades: ${reglerTitle}`);
}
if (reglerH1s.length !== 1) {
  throw new Error(`/guider/salja-agg-regler first-byte har ${reglerH1s.length} H1: ${reglerH1s.join(" | ") || "ingen"}`);
}
if (reglerH1s[0] !== "Sälja ägg från egna höns – reglerna i klartext") {
  throw new Error(`/guider/salja-agg-regler H1 ändrades: ${reglerH1s[0]}`);
}
if (reglerH1s.includes("Hönsgården")) {
  throw new Error("/guider/salja-agg-regler har leftover generic H1 «Hönsgården»");
}
if (!/"@type"\s*:\s*"FAQPage"/.test(reglerHtml)) {
  throw new Error("/guider/salja-agg-regler saknar FAQPage");
}

console.log(`SEO-build verifierad: / + /demo + /salja-agg + /guider/salja-agg-regler + ${articles.length} artiklar + ${topicPages.length} topic-sidor`);

// Product landings must ship their real body, not just route-specific metadata.
for (const page of Object.values(SEO_LANDING_PAGES)) {
  const html = readFileSync(`dist${page.path}/index.html`, "utf8");
  assertTopicPageHtml(html, { path: page.path, topicH1: page.h1 });
  if (extractH1Texts(html).length !== 1) throw new Error(`Dubbla H1 för ${page.path}`);
  if ((html.match(/<main\b/gi) || []).length !== 1) throw new Error(`Fel antal main för ${page.path}`);
  if (!html.includes(`rel="canonical" href="https://honsgarden.se${page.path}"`)) throw new Error(`Fel canonical för ${page.path}`);
  if (page.path === '/foderkostnad-hons') {
    // The full approved article and the existing calculator must both ship in initial HTML.
    if (!page.editorialHtml || !html.includes(page.editorialHtml)
      || !html.includes('Antal värphönor') || !html.includes('Säckens vikt')
      || !html.includes('1,73 kronor per ägg') || !html.includes('Börja med nästa säck och nästa äggkorg')
      || !html.includes('href="/agglogg"') || !html.includes('<table')) {
      throw new Error(`Guide eller kalkylator saknas för ${page.path}`);
    }
  } else if (!html.includes(escapeHtml(page.sections[0].body))) {
    throw new Error(`Sakinnehåll saknas för ${page.path}`);
  }
  if (page.path === '/klackningskalender' && (!html.includes('När lades äggen till ruvning?') || !html.includes('Beräknad kläckdag'))) {
    throw new Error(`Kalendern saknas för ${page.path}`);
  }
}
// These pages must be useful on the first response, including with JavaScript disabled.
const readPage = (path) => readFileSync('dist' + path + '/index.html', 'utf8');
const hasCanonical = (html, path) => html.includes('rel="canonical" href="https://honsgarden.se' + path + '"');
const breedHub = readPage('/honsraser-lista');
const directory = breedHub.match(/<h2[^>]*id="rasguider-a-o"[\s\S]*?<\/section>/i)?.[0] ?? '';
const breedRoutes = readdirSync('dist/honsraser', { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync('dist/honsraser/' + entry.name + '/index.html'))
  .map(entry => '/honsraser/' + entry.name);
const directoryPaths = [...directory.matchAll(/href="(\/honsraser\/[^"#?]+)"/g)].map(match => match[1]);
if (!hasCanonical(breedHub, '/honsraser-lista') || extractH1Texts(breedHub).length !== 1
  || !extractTitle(breedHub).startsWith('Hönsraser A–Ö – lista')
  || !breedHub.includes('name="robots" content="index, follow')
  || !directory.includes('id="rasgrupp-A"') || !directory.includes('id="rasgrupp-Ö"')
  || directoryPaths.length !== new Set(directoryPaths).size
  || JSON.stringify([...directoryPaths].sort()) !== JSON.stringify(breedRoutes.sort())
  || !directoryPaths.every(path => sitemap.includes('<loc>https://honsgarden.se' + path + '</loc>'))) {
  throw new Error('A–Ö-registret saknar länkbara eller indexerbara rassidor i första HTML-svaret');
}
for (const slug of ['orpington', 'sussex', 'skansk-blommehona', 'hedemorahona', 'araucana', 'maran', 'brahma']) {
  const path = '/honsraser/' + slug;
  const html = readPage(path);
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] || '';
  const words = article.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  if (!hasCanonical(html, path) || extractH1Texts(html).length !== 1 || words < 800
    || !article.includes('aria-label="Rasfakta"') || !article.includes('Logga ägg från din')
    || !article.includes('href="/honsraser-lista"')) throw new Error('Incomplete breed guide: ' + path);
}
for (const slug of ['vad-kostar-en-hona', 'foder-till-hons-guide', 'bast-honsras-sverige']) {
  const path = '/blogg/' + slug;
  const html = readPage(path);
  if (!hasCanonical(html, path) || extractH1Texts(html).length !== 1 || html.includes('http-equiv="refresh"')) {
    throw new Error('Native article unavailable: ' + path);
  }
}
const food = readPage('/blogg/foder-till-hons-guide');
if (!food.includes('href="/foderkostnad-hons#kalkylator"') || !food.includes('Kan höns äta banan?')
  || (food.match(/<tr\b/g) || []).length < 21) throw new Error('Missing food guide table or calculator link');
const dailyFeedSection = 'hur-mycket-ater-en-hona-per-dag';
if (!food.includes(`id="${dailyFeedSection}"`)
  || !readPage('/foderkostnad-hons').includes(`href="/blogg/foder-till-hons-guide#${dailyFeedSection}"`)) {
  throw new Error('Missing link between the feed calculator and the guide section on daily feed');
}
if (!readPage('/blogg/bast-honsras-sverige').includes('id="1-hedemora"')) throw new Error('Missing Hedemora jump link');
if (sitemap.includes('/blogg/tagg/') || sitemap.includes('<loc>https://honsgarden.se/honsraser</loc>')) {
  throw new Error('Sitemap contains noncanonical pages');
}

// Before JavaScript runs: the home page menu and footer, and the tool pages as
// React renders them (scripts/render-public-pages.tsx).
const homeRoot = extractRootInnerHtml(readFileSync('dist/index.html', 'utf8'));
if (!homeRoot.includes('aria-label="Huvudnavigation"') || !homeRoot.includes('data-landing-footer')) {
  throw new Error('Startsidans HTML saknar meny eller sidfot');
}
for (const href of ['/blogg', '/priser', '/marknad', '/verktyg/aggkalkylator', '/agglogg', '/salja-agg', '/om-oss', '/integritet']) {
  if (!homeRoot.includes(`href="${href}"`)) throw new Error(`Startsidans HTML saknar länken ${href}`);
}
// Verify each blog renderer includes the same usable navigation before JavaScript.
const tagDirectories = existsSync('dist/blogg/tagg')
  ? readdirSync('dist/blogg/tagg', { withFileTypes: true }).filter(entry => entry.isDirectory())
  : [];
const blogNavigationPages = [
  '/blogg',
  '/blogg/kategori/nyborjare',
  '/blogg/foder-till-hons-guide',
  ...tagDirectories.slice(0, 1).map(entry => '/blogg/tagg/' + entry.name),
];
for (const path of blogNavigationPages) {
  const root = extractRootInnerHtml(readPage(path));
  if ((root.match(/aria-label="Huvudnavigation"/g) || []).length !== 1
    || (root.match(/data-landing-footer/g) || []).length !== 1
    || !root.includes('<summary') || !root.includes('href="/login?mode=login"')) {
    throw new Error(`${path}: gemensam meny eller sidfot saknas i HTML`);
  }
}
const toolPages = [
  ['/verktyg/aggkalkylator', 'Äggkalkylator'],
  ['/verktyg/vad-kostar-hons', 'Vad kostar det att skaffa höns?'],
  ['/verktyg/aggregler-vagvisare', 'Äggregler-vägvisaren'],
  ['/verktyg/klackningskalkylator', 'Kläckningskalkylator'],
];
for (const [path, h1] of toolPages) {
  const html = readPage(path);
  const root = extractRootInnerHtml(html);
  const words = root.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  const h1s = extractH1Texts(html);
  if (h1s.length !== 1 || h1s[0] !== h1 || !hasCanonical(html, path) || words < 120
    || !/<main\b/.test(root) || !root.includes('aria-label="Huvudnavigation"')) {
    throw new Error(`Verktygssidan ${path} saknar innehåll i HTML (H1: ${h1s.join(' | ') || 'ingen'}, ${words} ord)`);
  }
}
for (const [path, root] of [['/', homeRoot], ...toolPages.map(([path]) => [path, extractRootInnerHtml(readPage(path))])]) {
  if (/opacity:0|Honsgarden/.test(root)) throw new Error(`${path}: dold meny eller fel varumärke i HTML`);
}
