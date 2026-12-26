import aboutSv from '../src/i18n/locales/sv/about.json' with { type: 'json' };
import { publicEggSaleTitle, publicEggSaleDescription } from '../src/lib/publicEggSaleMetadata.mjs';
import { BRAND_DESCRIPTION } from '../src/data/brandDescription.mjs';
import { SEO_LANDING_PAGES } from '../src/data/seoLandingPages.mjs';
import { renderSeoLandingBody } from '../src/lib/prerenderSeoLanding.mjs';
import { DIGITAL_GUIDE_SAMPLE_PATH, DIGITAL_GUIDE_SOCIAL_IMAGE_PATH, digitalGuideAudienceForArticle, renderDigitalGuidePlacement } from '../src/lib/digitalGuidePlacements.mjs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { REGULATION_GUIDES } from '../src/data/regulationGuides.mjs';
import { createServer } from 'vite';
import { MARKETPLACE_CATEGORY_PAGES } from '../src/data/marketplaceCategories.mjs';
import { renderBlogMarkdown, stripDuplicateTitleHeading, injectBreedFigures, heroForPost, isHtmlContent } from '../src/lib/blogMarkdown.mjs';
import { rewriteNakedShopAffiliateHrefs } from '../src/lib/adtractionShopLinks.mjs';
import { RETIRED_TAG, consolidatedBlogTarget, rewriteConsolidatedBlogLinks, withoutConsolidatedPosts } from '../src/data/blogConsolidation.mjs';
import { BLOG_CATEGORY_META, withBlogCategory } from '../src/data/blogCategories.mjs';
import { injectContextualRegisterCta } from '../src/lib/contextualRegisterCtas.mjs';
import { injectArticleGuideLinks } from '../src/lib/articleResources.mjs';
import { extractBlogArticlePosts, countPostsPerTag, isRobotsDisallowed, isPublicEggSaleListing, mergeBlogPosts, ortHasSupply, parseStarDisallows } from '../src/lib/sitemapPolicy.mjs';
import { matchRoute } from '../src/lib/routeInventory.mjs';
import {
  BLOG_INDEX_H1,
  categoriesWithPosts,
  collectionJsonLd,
  extractFaqPairs,
  faqPageJsonLd,
  formatSwedishDate,
  hasSponsoredLinks,
  lastModifiedDate,
  postsInCategory,
  postsWithTag,
  relatedPosts,
  renderAdDisclosure,
  renderBlogIndexBody,
  renderCategoryBody,
  renderRelatedPosts,
  renderTagBody,
  sortPostsByDate,
  tagDisplayName,
} from '../src/lib/prerenderBlogHub.mjs';
import {
  DEMO_DESCRIPTION,
  DEMO_DOCUMENT_TITLE,
  DEMO_TOPIC_H1,
  documentTitleForPath,
  injectTopicBody,
  renderDemoTopicBody,
  renderHomeTopicBody,
} from '../src/lib/prerenderTopicPages.mjs';

const BASE_URL = 'https://honsgarden.se';
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;
// Samma publika client-fallback som vite.config.ts – används bara till sitemap
// så att blogg-URL:er inte försvinner när build-env saknar VITE_*-variabler.
const SITEMAP_SUPABASE_URL = SUPABASE_URL || 'https://sikbymtrbhrofysgkqsj.supabase.co';
const SITEMAP_SUPABASE_KEY = SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpa2J5bXRyYmhyb2Z5c2drcXNqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2NjQ0MjAsImV4cCI6MjA4ODI0MDQyMH0.SlgJoYwkD5GWeZ2mK-GihDvEWpt8noKWE8xulzSOqaU';

const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow';

const escapeHtml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escapeXml = (value = '') => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const stripTags = (value = '') => String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function sanitizeHtml(html = '') {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son\w+=("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

const DEFAULT_OG_IMAGE = '/og-image.jpg';

function buildHeadGeneric({ title, description, path, ogImage, ogImageAlt, noindex, ogType = 'website', jsonLd, jsonLdId = 'json-ld-prerendered', extraHead = '' }) {
  const url = `${BASE_URL}${path}`;
  const image = ogImage || DEFAULT_OG_IMAGE;
  const imageUrl = image.startsWith('http') ? image : `${BASE_URL}${image}`;
  const robots = noindex === 'follow' ? 'noindex, follow' : noindex ? NOINDEX_ROBOTS : DEFAULT_ROBOTS;
  const jsonLdTag = jsonLd ? `\n<script type="application/ld+json" id="${escapeHtml(jsonLdId)}">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : '';
  // Only the default share image has known dimensions.
  const imageSize = image === DEFAULT_OG_IMAGE ? '\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">' : '';

  return `\n<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${escapeHtml(url)}" data-rh="true">
<link rel="alternate" hreflang="sv" href="${escapeHtml(url)}">
<link rel="alternate" hreflang="x-default" href="${escapeHtml(url)}">
<meta property="og:type" content="${escapeHtml(ogType)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="${escapeHtml(imageUrl)}">
<meta property="og:image:alt" content="${escapeHtml(ogImageAlt || title)}">${imageSize}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(imageUrl)}">
<meta name="twitter:image:alt" content="${escapeHtml(ogImageAlt || title)}">${extraHead}
<link rel="alternate" type="application/rss+xml" title="Hönsgården – blogg om höns" href="https://sikbymtrbhrofysgkqsj.supabase.co/functions/v1/rss">${jsonLdTag}`;
}

function injectHead(template, headHtml) {
  return template
    .replace(/<title>[\s\S]*?<\/title>/, '')
    // Template tags that buildHeadGeneric re-emits per route (avoid duplicates
    // and homepage values leaking onto every page).
    .replace(/<link rel="alternate" hreflang="sv-SE"[^>]*>/gi, '')
    .replace(/<meta property="og:type"[^>]*>/gi, '')
    .replace(/<meta property="og:image:width"[^>]*>/gi, '')
    .replace(/<meta property="og:image:height"[^>]*>/gi, '')
    .replace(/<meta name="twitter:card"[^>]*>/gi, '')
    .replace(/<meta name="twitter:image:alt"[^>]*>/gi, '')
    .replace(/<meta name="description"[\s\S]*?>/i, '')
    .replace(/<meta name="robots"[\s\S]*?>/i, '')
    .replace(/<link rel="canonical"[\s\S]*?>/i, '')
    .replace(/<link rel="alternate" hreflang="sv"[\s\S]*?>/i, '')
    .replace(/<link rel="alternate" hreflang="x-default"[\s\S]*?>/i, '')
    .replace(/<meta property="og:title"[\s\S]*?>/i, '')
    .replace(/<meta property="og:description"[\s\S]*?>/i, '')
    .replace(/<meta property="og:url"[\s\S]*?>/i, '')
    .replace(/<meta property="og:image"[\s\S]*?>/i, '')
    .replace(/<meta property="og:image:alt"[\s\S]*?>/i, '')
    .replace(/<meta name="twitter:title"[\s\S]*?>/i, '')
    .replace(/<meta name="twitter:description"[\s\S]*?>/i, '')
    .replace(/<meta name="twitter:image"[\s\S]*?>/i, '')
    .replace('</head>', () => `${headHtml}\n</head>`);
}

/**
 * Template for every route except `/`: drop homepage-only meta (keywords,
 * citation title) and keep only the sitewide Organization + WebSite nodes of
 * the template JSON-LD, so no page claims to be the homepage WebPage.
 */
function sitewideTemplate(template) {
  let html = String(template)
    .replace(/\s*<meta name="keywords"[^>]*>/i, '')
    .replace(/\s*<meta name="citation_title"[^>]*>/i, '');
  html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i, (full, json) => {
    try {
      const data = JSON.parse(json);
      if (!Array.isArray(data['@graph'])) return full;
      const graph = data['@graph'].filter((node) => node['@type'] === 'Organization' || node['@type'] === 'WebSite');
      return `<script type="application/ld+json">${JSON.stringify({ ...data, '@graph': graph })}</script>`;
    } catch {
      return full;
    }
  });
  return html;
}

async function loadReviewedEditorialSlugs() {
  const dir = join('content', 'editorial', 'articles');
  const slugs = new Set();
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.json')) continue;
    const article = JSON.parse(await readFile(join(dir, file), 'utf8'));
    if (article?.slug) slugs.add(article.slug);
  }
  return slugs;
}

async function writeRoute(route, html) {
  const target = route === '' ? join('dist', 'index.html') : join('dist', route, 'index.html');
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, html, 'utf8');
}

function isUpdatedAfterPublish(post) {
  const published = Date.parse(post.published_at || '');
  const updated = Date.parse(post.updated_at || '');
  // Ignore same-day saves; only show a real later revision.
  return Number.isFinite(published) && Number.isFinite(updated) && updated - published > 24 * 60 * 60 * 1000;
}

function withBlogNavigation(body, navigation) {
  if (!navigation) return body;
  return navigation.navbar + '<div class="h-16" aria-hidden="true"></div>' + body + navigation.footer;
}

function renderArticle(post, { allPosts = [], sitewide = false } = {}) {
  const image = heroForPost(post);
  const imageUrl = image.startsWith('http') ? image : `${BASE_URL}${image}`;
  const date = formatSwedishDate(post.published_at);
  const updated = isUpdatedAfterPublish(post) ? formatSwedishDate(post.updated_at) : '';
  const categoryLabel = CATEGORY_META[post.category]?.label;
  const rendered = isHtmlContent(post.content) ? post.content : renderBlogMarkdown(post.content);
  const rewritten = rewriteNakedShopAffiliateHrefs(
    rewriteConsolidatedBlogLinks(injectBreedFigures(stripDuplicateTitleHeading(rendered, post.title))),
    post.slug,
    { sitewide },
  );
  const content = sanitizeHtml(injectArticleGuideLinks(injectContextualRegisterCta(rewritten, post.slug), post.slug, allPosts));
  const related = relatedPosts(post, allPosts, 4);

  return `<div class="min-h-screen bg-[#faf4ed] dark:bg-background">
<main class="!max-w-6xl mx-auto px-5 pt-4 pb-14 sm:px-6" id="main-content" tabindex="-1"><article id="guide-article">
<header class="mb-7 border-b border-border pb-7 sm:mb-10 sm:pb-10">
<nav aria-label="Brödsmulor" class="mb-3 flex flex-wrap items-center gap-x-3 text-sm"><a href="/blogg" class="inline-flex min-h-11 items-center">← Blogg</a>${categoryLabel ? `<span aria-hidden="true">/</span><a class="inline-flex min-h-11 items-center" href="/blogg/kategori/${escapeHtml(post.category)}">${escapeHtml(categoryLabel)}</a>` : ''}</nav>
<div class="grid items-center gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:gap-10"><div class="min-w-0">
<h1 class="text-balance font-serif text-3xl leading-[1.12] text-[#00372d] dark:text-foreground sm:text-4xl lg:text-5xl">${escapeHtml(post.title)}</h1>
${post.excerpt ? `<p class="mt-4 max-w-prose text-base leading-relaxed text-foreground/80 sm:text-lg">${escapeHtml(post.excerpt)}</p>` : ''}
<div class="mt-5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">${date ? `<time datetime="${escapeHtml(post.published_at)}">${date}</time>` : ''}<span>${post.reading_time_minutes || Math.max(1, Math.ceil(stripTags(post.content).split(/\s+/).length / 220))} min läsning</span></div>
${updated ? `<p class="mt-1 text-sm text-muted-foreground">Uppdaterad <time datetime="${escapeHtml(post.updated_at)}">${updated}</time></p>` : ''}</div>
<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(post.title)}" width="1200" height="675" class="aspect-[2/1] w-full rounded-lg object-cover md:aspect-[4/3]" loading="eager" fetchpriority="high" decoding="async" /></div></header>
<div class="min-w-0 max-w-[43rem]">
${hasSponsoredLinks(content) ? renderAdDisclosure() : ''}
<div id="guide-article-content" class="prose-custom [overflow-wrap:break-word]">${content}</div>
${digitalGuideAudienceForArticle(post.slug) ? renderDigitalGuidePlacement(digitalGuideAudienceForArticle(post.slug)) : ''}
${post.slug === 'honsvakt-checklista-overlamning' ? '<p>AI-assisterad originalguide, skriven med ChatGPT. Arbetsmallen är ett redaktionellt förslag.</p>' : ''}
</div>
${renderRelatedPosts(related)}
</article></main></div>`;
}

const ORGANIZATION_REF = { '@type': 'Organization', '@id': `${BASE_URL}/#organization`, name: 'Hönsgården', url: BASE_URL };

function buildArticleHead(post) {
  const path = `/blogg/${post.slug}`;
  const title = documentTitleForPath(path, `${post.title} | Hönsgården`);
  const description = post.meta_description || post.excerpt || stripTags(post.content).slice(0, 155);
  const url = `${BASE_URL}${path}`;
  const image = heroForPost(post);
  const imageUrl = image.startsWith('http') ? image : `${BASE_URL}${image}`;
  const categoryLabel = CATEGORY_META[post.category]?.label;
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean) : [];
  const keywords = post.meta_keywords || (tags.length ? tags.join(', ') : '');
  const breadcrumbs = [
    { name: 'Hem', item: BASE_URL },
    { name: 'Blogg', item: `${BASE_URL}/blogg` },
    ...(categoryLabel ? [{ name: categoryLabel, item: `${BASE_URL}/blogg/kategori/${post.category}` }] : []),
    { name: post.title, item: url },
  ];
  const faq = faqPageJsonLd(extractFaqPairs(post.content));
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: post.title,
        description,
        image: { '@type': 'ImageObject', url: imageUrl },
        datePublished: post.published_at,
        dateModified: post.updated_at || post.published_at,
        author: ORGANIZATION_REF,
        publisher: { ...ORGANIZATION_REF, logo: { '@type': 'ImageObject', url: `${BASE_URL}/logo.png`, width: 1920, height: 1024 } },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        isPartOf: { '@id': `${BASE_URL}/#website` },
        inLanguage: 'sv-SE',
        ...(categoryLabel ? { articleSection: categoryLabel } : {}),
        ...(keywords ? { keywords } : {}),
        wordCount: post.word_count || stripTags(post.content).split(/\s+/).length,
      },
      { '@type': 'BreadcrumbList', itemListElement: breadcrumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })) },
      ...(faq ? [faq] : []),
    ],
  };
  const articleMeta = [
    post.published_at ? `<meta property="article:published_time" content="${escapeHtml(post.published_at)}">` : '',
    post.updated_at || post.published_at ? `<meta property="article:modified_time" content="${escapeHtml(post.updated_at || post.published_at)}">` : '',
    categoryLabel ? `<meta property="article:section" content="${escapeHtml(categoryLabel)}">` : '',
    ...tags.map((tag) => `<meta property="article:tag" content="${escapeHtml(tag)}">`),
  ].filter(Boolean).map((tag) => `\n${tag}`).join('');
  return buildHeadGeneric({ title, description, path, ogImage: image, ogImageAlt: post.title, ogType: 'article', jsonLd, extraHead: articleMeta });
}

async function fetchPosts() {
  // Använd samma publika fallback som sitemap/vite så att bygget aldrig
  // tappar prerenderade artiklar när hostingen saknar VITE_-variabler.
  const url = SUPABASE_URL || SITEMAP_SUPABASE_URL;
  const key = SUPABASE_KEY || SITEMAP_SUPABASE_KEY;
  if (!url || !key) {
    throw new Error('Saknar Supabase env vars (SUPABASE_URL/VITE_SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY/VITE_SUPABASE_PUBLISHABLE_KEY)');
  }

  const params = new URLSearchParams({
    select: 'slug,title,excerpt,content,cover_image_url,feature_image_url,category,tags,meta_description,meta_keywords,reading_time_minutes,word_count,published_at,updated_at',
    is_published: 'eq.true',
    order: 'published_at.desc',
    limit: '1000',
  });
  const response = await fetch(`${url}/rest/v1/blog_posts?${params}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });

  if (!response.ok) throw new Error(`Kunde inte hämta bloggartiklar (${response.status})`);
  return response.json();
}

// Endast live-verifierade, aktiva publika säljsidor används i slutlig sitemap.
// Vid läsfel lämnas säljarlistan okänd; gamla sitemap-URL:er återupplivas inte.
export async function fetchActiveListings() {
  const url = SUPABASE_URL || SITEMAP_SUPABASE_URL;
  const key = SUPABASE_KEY || SITEMAP_SUPABASE_KEY;
  const listings = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const params = new URLSearchParams({
      select: 'slug,title,description,image_url,location,theme,is_active,expires_at,updated_at',
      is_active: 'eq.true', order: 'slug.asc', limit: String(pageSize), offset: String(offset),
    });
    const response = await fetch(`${url}/rest/v1/public_egg_sale_listings?${params}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!response.ok) throw new Error(`Kunde inte hämta aktiva ägglistor (${response.status})`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Ogiltigt svar för aktiva ägglistor');
    listings.push(...rows.filter(row => isPublicEggSaleListing(row)));
    if (rows.length < pageSize) return listings;
  }
}

async function fetchPublishedPostsForSitemap() {
  const params = new URLSearchParams({
    select: 'slug,updated_at,published_at',
    is_published: 'eq.true',
    order: 'published_at.desc',
    limit: '1000',
  });
  const response = await fetch(`${SITEMAP_SUPABASE_URL}/rest/v1/blog_posts?${params}`, {
    headers: { apikey: SITEMAP_SUPABASE_KEY, Authorization: `Bearer ${SITEMAP_SUPABASE_KEY}` },
  });
  if (!response.ok) throw new Error(`Kunde inte hämta bloggsluggar till sitemap (${response.status})`);
  return response.json();
}

const PRODUCT_PAGES = [
  { slug: 'mina-forsta-hons', name: 'Mina första höns', description: 'Svenskt startpaket med checklistor, budget och arbetsblad för nya hönsägare. 24 sidor, 199 kr inklusive moms.', cover: DIGITAL_GUIDE_SOCIAL_IMAGE_PATH, sample: DIGITAL_GUIDE_SAMPLE_PATH },
  { slug: 'vinterklar-honsgard', name: 'Vinterklar hönsgård', description: 'En praktisk vinterhandbok för vuxna hobbyhöns med kontrollrundor, reservlösningar och ifyllbara arbetsblad. 18 sidor, 129 kr inklusive moms.' },
  { slug: 'aggbodens-saljpaket', name: 'Äggbodens säljpaket', description: 'Ifyllbara skyltar, kundkort och planeringsblad för din egen äggförsäljning. 21 sidor, 149 kr inklusive moms.' },
  { slug: 'klackdagboken', name: 'Kläckdagboken', description: 'Ifyllbar planeringsjournal för hönsägg. Samla förberedelser, observationer och resultat. 16 sidor, 99 kr inklusive moms.' },
  { slug: 'fran-honsgard-till-aggbod', name: 'Från hönsgård till äggbod', description: 'En genomtänkt start för småskalig äggförsäljning i Sverige. 30 sidor med startplan, kalkyler och arbetsblad. Kommande produkt, planerat pris 179 kr inklusive moms.' },
].map(p => ({ path: `/guider/${p.slug}`, route: `guider/${p.slug}`, title: `${p.name} – ifyllbar PDF | Hönsgården`, productTitle: p.name, description: p.description, ogImage: p.cover || `/images/digital-products/${p.slug}-cover.webp`, sample: p.sample || `/downloads/${p.slug}-smakprov.pdf`, priority: '0.8', changefreq: 'monthly' }));

const STATIC_PAGES = [
  ...PRODUCT_PAGES,
  { path: '/priser', route: 'priser', title: 'Priser – Gratis och Plus | Hönsgården', description: 'Börja gratis. Plus kostar 39 kr/mån eller 299 kr/år. Nya konton får prova Plus i 7 dagar utan kortuppgifter.', ogImage: '/og-image.jpg', priority: '0.8', changefreq: 'monthly' },
  { path: '/', route: '', title: 'Hönsgården – svensk app för hönsägare, ägglogg och hönskalender', description: BRAND_DESCRIPTION, ogImage: '/og-image.jpg', priority: '1.0', changefreq: 'weekly' },
  { ...SEO_LANDING_PAGES['app-for-honsagare'], route: 'app-for-honsagare', ogImage: '/blog-images/hens-garden.jpg', priority: '0.9', changefreq: 'monthly' },
  { path: '/agglogg', route: 'agglogg', title: 'Ägglogg – logga ägg och följ värpningen över tid | Hönsgården', description: 'Digital ägglogg för hönsägare. Logga dagens ägg snabbt, se veckotrender, jämför perioder och förstå hur flocken värper.', ogImage: '/blog-images/hens-garden.jpg', priority: '0.9', changefreq: 'monthly' },
  { path: '/honskalender', route: 'honskalender', title: 'Hönskalender – planera skötsel, rutiner och hönsåret | Hönsgården', description: 'Hönskalender för svenska hönsägare. Håll koll på rengöring, foder, vatten, kvalster, ruggning, kläckning och säsongsrutiner.', ogImage: '/blog-images/chicken-coop.jpg', priority: '0.85', changefreq: 'monthly' },
  { ...SEO_LANDING_PAGES['foderkostnad-hons'], route: 'foderkostnad-hons', ogImage: '/blog-images/feed-varieties.jpg', priority: '0.85', changefreq: 'monthly' },
  { path: '/klackningskalender', route: 'klackningskalender', title: 'Kläckningskalender för hönsägg – följ dag 1 till 21 | Hönsgården', description: 'Digital kläckningskalender för hönsägg. Håll koll på startdatum, lysning, vändning, luftfuktighet och beräknad kläckdag.', ogImage: '/blog-images/baby-chicks.jpg', priority: '0.85', changefreq: 'monthly' },
  { path: '/om-oss', route: 'om-oss', title: aboutSv.seo.title, description: aboutSv.seo.description, ogImage: '/og-image.jpg', priority: '0.7', changefreq: 'monthly' },
  // Same title/description as the runtime page (src/pages/Guides.tsx useSeo).
  { path: '/blogg', route: 'blogg', title: 'Blogg om höns – Guider, köpguider & tips | Hönsgården', description: 'Guider och praktiska tips om höns, hönshus, foder och vardagen med en hobbyflock. Läs, planera och samla din egen erfarenhet i Hönsgården.', ogImage: '/blog-images/hens-garden.jpg', ogImageAlt: 'Höns i en vacker trädgård – Hönsgårdens blogg', priority: '0.9', changefreq: 'daily' },
  { path: '/verktyg/aggkalkylator', route: 'verktyg/aggkalkylator', title: 'Äggkalkylator – Räkna äggproduktion & foderkostnad | Hönsgården', description: 'Räkna ut din äggproduktion, foderkostnad per ägg och vinst per höna. Gratis kalkylator för svenska hönsägare.', ogImage: '/og-image.jpg', priority: '0.8', changefreq: 'monthly' },
  { path: '/verktyg/aggregler-vagvisare', route: 'verktyg/aggregler-vagvisare', title: 'Äggregler-vägvisaren – vilka regler gäller för din äggförsäljning? | Hönsgården', description: 'Svara på två frågor och få en personlig checklista: producentkod, äggmärkning, länsstyrelseregistrering, salmonellajournal och kommunens krav – för din flockstorlek och dina försäljningskanaler.', ogImage: '/blog-images/eggs-basket.jpg', priority: '0.85', changefreq: 'monthly' },
  // Same title/description as src/pages/StartCostCalculator.tsx useSeo.
  { path: '/verktyg/flockplanerare', route: 'verktyg/flockplanerare', title: 'Planera din första hönsflock | Hönsgården', description: 'Jämför raser, räkna på startbudgeten och spara din första flock.', ogImage: '/og-image.jpg', priority: '0.8', changefreq: 'monthly' },
  { path: '/verktyg/honshusritare', route: 'verktyg/honshusritare', title: 'Rita ditt hönshus | Hönsgården', description: 'Planera hönshuset skalenligt och beräkna golvyta, väggyta och inredning.', ogImage: '/blog-images/chicken-coop.jpg', priority: '0.8', changefreq: 'monthly' },
  { path: '/verktyg/vad-kostar-hons', route: 'verktyg/vad-kostar-hons', title: 'Vad kostar det att skaffa höns? Räkna ut startkostnaden | Hönsgården', description: 'Vad kostar höns, hönshus, stängsel och foder? Räkna ut din startkostnad och den årliga driften på en minut. Gratis kalkylator, inget konto krävs.', ogImage: '/blog-images/chicken-coop.jpg', priority: '0.85', changefreq: 'monthly' },
  { path: '/verktyg/klackningskalkylator', route: 'verktyg/klackningskalkylator', title: 'Kläckningskalkylator – när kläcks äggen? | Hönsgården', description: 'Räkna ut kläckdatum för hönsägg. Ange när ruvningen startade och få datum för lysning, sista vändningsdagen och beräknad kläckdag. Gratis verktyg utan konto.', ogImage: '/blog-images/baby-chicks.jpg', priority: '0.85', changefreq: 'monthly' },
  { path: '/karta', route: 'karta', title: 'Hönskarta – hitta säljare av färska ägg nära dig | Hönsgården', description: 'Interaktiv karta över svenska hönsägare som säljer färska ägg. Hitta säljare i din närhet, se öppettider och boka direkt.', ogImage: '/og-image.jpg', priority: '0.85', changefreq: 'weekly' },
  { path: '/marknad', route: 'marknad', title: 'Marknad för höns, ägg och tillbehör | Hönsgården', description: 'Köp och sälj höns, tuppar, kläckägg och tillbehör mellan svenska hönsägare. Enkla annonser, direkt kontakt.', ogImage: '/og-image.jpg', priority: '0.85', changefreq: 'daily' },
  { path: '/salja-agg', route: 'salja-agg', title: 'Sälja ägg lokalt med Swish – gratis säljsida | Hönsgården', description: 'Skapa en säljsida för ägg från egna höns. Visa pris, lager och hämtinfo, ta emot bokningar och följ betalning och hämtning i Agdas äggbod.', ogImage: '/og-image.jpg', priority: '0.9', changefreq: 'weekly' },
  // /dvarghons och /skansk-blommehona är sammanslagna till canonical-URL:erna
  // under /honsraser/ (gamla sökvägar 308:as på edge-nivå via routeInventory).
  { path: '/app', route: 'app', title: 'Öppna Hönsgården-appen – logga ägg och sköt flocken | Hönsgården', description: 'Logga in i Hönsgården-appen. Registrera ägg, hönor, foder och påminnelser. Fungerar direkt i webbläsaren och som PWA i mobilen.', ogImage: '/og-image.jpg', priority: '0.7', changefreq: 'monthly' },
];

let OG_BASE_BUFFER = null;
async function getOgBaseBuffer() {
  if (!OG_BASE_BUFFER) {
    try {
      OG_BASE_BUFFER = await readFile('public/og-image.jpg');
    } catch {
      OG_BASE_BUFFER = false;
    }
  }
  return OG_BASE_BUFFER || null;
}

async function generateOrtOgImage(ort) {
  const base = await getOgBaseBuffer();
  if (!base) return null;
  const outRel = `/og/ort/${ort.slug}.jpg`;
  const outAbs = join('dist', outRel);
  const svg = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0"/>
      <stop offset="0.55" stop-color="#000" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.85"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <text x="60" y="470" fill="#FFF9EC" font-family="Georgia, 'Times New Roman', serif" font-size="72" font-weight="700">🥚 Färska ägg i ${escapeXml(ort.name)}</text>
  <text x="60" y="540" fill="#FFF9EC" font-family="Helvetica, Arial, sans-serif" font-size="34" opacity="0.92">Hitta lokala hönsgårdar i ${escapeXml(ort.lan)}</text>
  <text x="60" y="590" fill="#FFF9EC" font-family="Helvetica, Arial, sans-serif" font-size="26" opacity="0.75">honsgarden.se/salja-agg/${escapeXml(ort.slug)}</text>
</svg>`;
  try {
    await mkdir(dirname(outAbs), { recursive: true });
    await sharp(base)
      .resize(1200, 630, { fit: 'cover' })
      .composite([{ input: Buffer.from(svg) }])
      .jpeg({ quality: 82, progressive: true })
      .toFile(outAbs);
    return outRel;
  } catch (e) {
    console.warn(`⚠️ Kunde inte generera OG-bild för ${ort.slug}: ${e.message}`);
    return null;
  }
}

function renderOrtCta(ort) {
  const ortName = escapeHtml(ort.name);
  const slug = escapeHtml(ort.slug);
  return `<aside class="ort-cta" style="margin:2.5rem auto;max-width:720px;padding:1.75rem 1.5rem;border:1px solid #E5E0D5;border-radius:1rem;background:#FAF8F4;text-align:center;font-family:Inter,system-ui,sans-serif;">
  <h2 style="font-family:'Young Serif',Georgia,serif;font-size:1.5rem;line-height:1.3;color:#3A6B35;margin:0 0 0.5rem;">Drömmer du om egna höns i ${ortName}? 🐔</h2>
  <p style="margin:0 0 1.25rem;color:#3f3f3f;font-size:1rem;line-height:1.5;">Kom igång med din egen hönsflock – gratis guide för nybörjare, eller hitta färska ägg från lokala säljare på kartan.</p>
  <div style="display:flex;flex-wrap:wrap;gap:0.75rem;justify-content:center;">
    <a href="/blogg/skaffa-hons-nyborjare?utm_source=ort-sida&amp;utm_content=${slug}" style="display:inline-block;padding:0.75rem 1.25rem;border-radius:0.75rem;background:#3A6B35;color:#FFF9EC;font-weight:600;text-decoration:none;">Börja med höns</a>
    <a href="/karta?ort=${slug}" style="display:inline-block;padding:0.75rem 1.25rem;border-radius:0.75rem;background:#FFF9EC;color:#3A6B35;border:1px solid #3A6B35;font-weight:600;text-decoration:none;">Se äggsäljare i ${ortName} på kartan</a>
  </div>
</aside>`;
}

function buildOrtPage(template, ort, ogImagePath, { noindex = false, nearby = [], sellers = [] } = {}) {
  const path = `/salja-agg/${ort.slug}`;
  const { title, description } = ort.meta;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `Sälja ägg i ${ort.name}`, description, url: `${BASE_URL}${path}`, inLanguage: 'sv-SE', about: { '@type': 'Place', name: ort.name, address: { '@type': 'PostalAddress', addressLocality: ort.name, addressRegion: ort.lan, addressCountry: 'SE' } } };
  const withHead = injectHead(template, buildHeadGeneric({ title, description, path, ogImage: ogImagePath || '/og-image.jpg', ogImageAlt: `Färska ägg i ${ort.name} – karta över lokala äggsäljare`, noindex, jsonLd }));
  const links = nearby.map(place => `<a href="/salja-agg/${escapeHtml(place.slug)}">${escapeHtml(place.name)}</a>`).join(' · ');
  const offers = sellers.map(row => `<li><a href="/s/${encodeURIComponent(row.slug)}">${escapeHtml(row.title)}</a></li>`).join('');
  return injectTopicBody(withHead, `<main id="main-content" tabindex="-1" class="container mx-auto max-w-3xl px-5 pt-24">
    <h1>Sälja ägg i ${escapeHtml(ort.name)} – egen säljsida</h1><p>${escapeHtml(ort.localNote || description)}</p>
    ${offers ? '<section><h2>Ägg att boka i ' + escapeHtml(ort.name) + '</h2><ul>' + offers + '</ul></section>' : ''}
    ${renderOrtCta(ort)}${links ? '<nav aria-label="Närliggande orter">' + links + '</nav>' : ''}</main>`);
}

function publicSaleImageUrl(value) {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f]/.test(value)) return null;
  try {
    const url = new URL(value.trim(), `${BASE_URL}/`);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const publicSaleText = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';

/**
 * Stable, public profiles for link previews. Transactional fields are deliberately
 * absent: the React page still loads availability, prices and booking data live.
 * The existing Vite build clears dist before this step; failed reads never reuse
 * a previous seller snapshot. Raw, validated slugs are filesystem directory names;
 * canonical URLs encode them, so Unicode names resolve after URL decoding.
 */
export function buildPublicEggSalePages(template, listings, { disallows = [], now = Date.now() } = {}) {
  const pages = [];
  const seen = new Set();
  const profileTemplate = sitewideTemplate(template);
  for (const listing of Array.isArray(listings) ? listings : []) {
    if (!isPublicEggSaleListing(listing, now)) continue;
    const path = `/s/${encodeURIComponent(listing.slug)}`;
    const route = matchRoute(path);
    if (seen.has(path) || isRobotsDisallowed(path, disallows) || route.kind !== 'dynamic' || route.route !== '/s/:slug') continue;
    seen.add(path);
    const theme = listing.theme && typeof listing.theme === 'object' && !Array.isArray(listing.theme) ? listing.theme : {};
    const name = publicSaleText(theme.headline) || publicSaleText(listing.title) || 'Färska ägg till salu';
    const location = publicSaleText(listing.location);
    const about = publicSaleText(theme.tagline) || publicSaleText(listing.description);
    const title = publicEggSaleTitle(name, location);
    const description = publicEggSaleDescription(about || `${name}${location ? ` i ${location}` : ''}. Läs om gården och se aktuell information om ägg och hämtning på säljsidan.`, location);
    const photo = publicSaleImageUrl(theme.coverUrl) || publicSaleImageUrl(listing.image_url);
    const image = photo || `${BASE_URL}${DEFAULT_OG_IMAGE}`;
    const jsonLd = {
      '@context': 'https://schema.org', '@type': 'WebPage', name, description,
      url: `${BASE_URL}${path}`, inLanguage: 'sv-SE',
      isPartOf: { '@id': `${BASE_URL}/#website` },
      primaryImageOfPage: { '@type': 'ImageObject', url: image },
    };
    const head = buildHeadGeneric({ title, description, path, ogImage: photo || DEFAULT_OG_IMAGE, ogImageAlt: name, jsonLd });
    const body = `<main id="main-content" tabindex="-1" class="container mx-auto max-w-3xl px-5 pt-12 pb-16">
<nav aria-label="Brödsmulor" class="mb-6"><a href="/salja-agg">Agdas äggbod</a></nav>
<article><header>${location ? `<p class="text-sm text-muted-foreground mb-2">${escapeHtml(location)}</p>` : ''}<h1 class="font-serif text-3xl sm:text-4xl mb-5">${escapeHtml(name)}</h1></header>
${photo ? `<img src="${escapeHtml(photo)}" alt="${escapeHtml(name)}" class="w-full aspect-[4/3] object-cover mb-6" width="1200" height="900" loading="eager" decoding="async">` : ''}
${about ? `<p class="leading-relaxed mb-6">${escapeHtml(about)}</p>` : ''}
<noscript><p>Aktivera JavaScript för att se aktuell tillgång, pris och hämtning och skicka en bokningsförfrågan.</p></noscript>
</article></main>`;
    pages.push({ route: `s/${listing.slug}`, html: injectTopicBody(injectHead(profileTemplate, head), body) });
  }
  return pages;
}

// Labels, titles and the post → category mapping live in blogCategories.mjs.
const CATEGORY_META = BLOG_CATEGORY_META;

export function buildStaticPage(template, page, { posts = [], calculatorHtml = '', publicPages = {}, landingNavigation = null, homeNavigation = landingNavigation, homeIntroduction = '', homeFaqs = [] } = {}) {
  const landing = SEO_LANDING_PAGES[page.route];
  if (landing) page = { ...page, title: landing.title, description: landing.description };
  if (page.path === '/blogg') return buildBlogIndexPage(template, page, posts, landingNavigation);
  // The homepage's WebSite/WebPage graph lives in index.html; a second WebSite
  // node with the page title as `name` would compete for Google's site name.
  const homeFaqSchema = homeFaqs.length ? { '@context': 'https://schema.org', ...faqPageJsonLd(homeFaqs) } : undefined;
  const jsonLd = page.path === '/' ? homeFaqSchema : { '@context': 'https://schema.org', '@type': page.path === '/om-oss' ? 'AboutPage' : 'WebPage', name: page.title, description: page.description, url: `${BASE_URL}${page.path}`, isPartOf: { '@id': `${BASE_URL}/#website` }, inLanguage: 'sv-SE' };
  // useSeo reuses this home node when React starts, avoiding a second FAQ block.
  const withHead = injectHead(template, buildHeadGeneric({ ...page, jsonLd, jsonLdId: page.path === '/' ? 'json-ld-page' : undefined }));
  if (page.productTitle) {
    return injectTopicBody(withHead, `<main class="container mx-auto max-w-3xl px-5 pt-24 pb-16" id="main-content">
      <nav class="mb-5"><a href="/blogg">Hönsgårdens artiklar och PDF-produkter</a></nav>
      <h1 class="font-serif text-4xl mb-5">${escapeHtml(page.productTitle)}</h1>
      <p class="text-lg leading-relaxed mb-6">${escapeHtml(page.description)}</p>
      <a class="underline text-primary" href="${escapeHtml(page.sample)}">Öppna gratis smakprov (PDF)</a>
      <noscript><p class="mt-6">Aktivera JavaScript för fullständig produktinformation och köp när produkten är tillgänglig.</p></noscript>
    </main>`);
  }
  if (page.path === '/verktyg/flockplanerare' || page.path === '/verktyg/honshusritare') {
    return injectTopicBody(withHead, `<main id="main-content"><h1>${escapeHtml(page.title.split(' | ')[0])}</h1><p>${escapeHtml(page.description)}</p><p><a href="/honsraser/sussex">Om Sussex</a> · <a href="/honsraser/orpington">Om Orpington</a> · <a href="/verktyg/vad-kostar-hons">Räkna på startkostnaden</a></p></main>`);
  }
  if (page.path === '/') {
    // Keep navigation inside the same homepage scope as IndexUpdated before JavaScript runs.
    const homeBody = renderHomeTopicBody(homeIntroduction);
    const body = homeNavigation
      ? homeBody.replace(/<main\b[\s\S]*<\/main>/, (main) => homeNavigation.navbar + main + homeNavigation.footer)
      : homeBody;
    return injectTopicBody(withHead, body);
  }
  if (publicPages[page.path]) {
    return injectTopicBody(withHead, publicPages[page.path]);
  }
  if (landing) {
    const body = renderSeoLandingBody(landing, page.path === '/foderkostnad-hons' ? calculatorHtml : '');
    return injectTopicBody(withHead, body);
  }
  return withHead;
}

function buildDemoPage(template) {
  const path = '/demo';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: DEMO_DOCUMENT_TITLE,
    description: DEMO_DESCRIPTION,
    url: `${BASE_URL}${path}`,
    inLanguage: 'sv-SE',
  };
  // Drop the landing graph baked into the Vite shell so first-byte /demo
  // is not a homepage WebPage with a leftover marketing identity.
  const cleaned = String(template).replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, '');
  const withHead = injectHead(cleaned, buildHeadGeneric({
    title: DEMO_DOCUMENT_TITLE,
    description: DEMO_DESCRIPTION,
    path,
    ogImage: '/og-image.jpg',
    ogImageAlt: DEMO_TOPIC_H1,
    noindex: true,
    jsonLd,
  }));
  return injectTopicBody(withHead, renderDemoTopicBody());
}

function buildBlogIndexPage(template, page, posts, navigation = null) {
  const sorted = sortPostsByDate(posts);
  const jsonLd = collectionJsonLd({
    name: BLOG_INDEX_H1,
    description: page.description,
    path: page.path,
    posts: sorted,
    breadcrumbs: [{ name: 'Hem', path: '/' }, { name: 'Blogg', path: '/blogg' }],
  });
  const withHead = injectHead(template, buildHeadGeneric({ ...page, jsonLd }));
  const body = renderBlogIndexBody({
    posts: sorted,
    categoryMeta: CATEGORY_META,
    afterIntroHtml: renderDigitalGuidePlacement('beginner'),
  });
  return injectTopicBody(withHead, withBlogNavigation(body, navigation));
}

function buildCategoryPage(template, slug, meta, posts = [], navigation = null) {
  const path = `/blogg/kategori/${slug}`;
  const inCategory = postsInCategory(posts, slug);
  const jsonLd = collectionJsonLd({
    name: meta.label,
    description: meta.description,
    path,
    posts: inCategory,
    breadcrumbs: [{ name: 'Hem', path: '/' }, { name: 'Blogg', path: '/blogg' }, { name: meta.label, path }],
  });
  // An empty category is a thin page: keep it reachable but out of the index.
  const head = buildHeadGeneric({ title: meta.title, description: meta.description, path, ogImage: meta.ogImage, ogImageAlt: meta.label, noindex: inCategory.length === 0, jsonLd });
  return injectTopicBody(injectHead(template, head), withBlogNavigation(renderCategoryBody({ slug, meta, posts, categoryMeta: CATEGORY_META }), navigation));
}

function buildTagPage(template, tag, posts = [], navigation = null) {
  const path = `/blogg/tagg/${encodeURIComponent(tag)}`;
  const display = tagDisplayName(tag);
  const jsonLd = collectionJsonLd({
    name: display,
    description: `Artiklar taggade med ${tag}`,
    path,
    posts: postsWithTag(posts, tag),
    breadcrumbs: [{ name: 'Hem', path: '/' }, { name: 'Blogg', path: '/blogg' }, { name: display, path }],
  });
  const head = buildHeadGeneric({ title: `${display} – Artiklar om ${tag} | Hönsgården`, description: `Läs alla artiklar om ${tag}. Tips, guider och information från Hönsgården.`, path, ogImage: '/og-image.jpg', ogImageAlt: display, noindex: 'follow', jsonLd });
  return injectTopicBody(injectHead(template, head), withBlogNavigation(renderTagBody({ tag, posts }), navigation));
}

function buildPolicyPage(template, path, body) {
  const privacy = path === '/integritet';
  const head = buildHeadGeneric({
    title: privacy ? 'Integritetspolicy | Hönsgården' : 'Användarvillkor & Integritetspolicy | Hönsgården',
    description: privacy ? 'Så behandlar Hönsgården personuppgifter enligt GDPR och den svenska dataskyddslagen.' : 'Hönsgårdens användarvillkor och integritetspolicy.',
    path, noindex: true,
  });
  return injectTopicBody(injectHead(template, head), body);
}

function renderRegulationGuideBody(guide, updatedFormatted) {
  const sectionsHtml = guide.sections.map((s) => `
<section id="${s.id}" class="scroll-mt-24 mt-8"><h2 class="text-2xl font-serif mb-3">${escapeHtml(s.heading)}</h2>
<div class="prose prose-neutral max-w-none text-foreground/85 leading-relaxed">${sanitizeHtml(s.html)}</div></section>`).join('\n');

  const faqHtml = guide.faqs.map((f) => `
<details class="rounded-xl border border-border bg-card/50 p-4"><summary class="cursor-pointer font-medium">${escapeHtml(f.q)}</summary>
<p class="mt-3 text-sm text-foreground/80 leading-relaxed">${escapeHtml(f.a)}</p></details>`).join('\n');

  const authLinks = guide.authorityLinks.map((l) => `<li><a href="${escapeHtml(l.href)}" rel="noopener noreferrer" target="_blank" class="underline">${escapeHtml(l.label)}</a></li>`).join('');
  const relLinks = guide.relatedLinks.map((l) => `<li><a href="${escapeHtml(l.href)}" class="text-primary underline">${escapeHtml(l.label)}</a></li>`).join('');

  return `<div class="min-h-screen bg-background">
<header class="border-b border-border/50 bg-card/50"><div class="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between"><a href="/" class="font-serif text-lg">🐔 Hönsgården</a><a href="/login?mode=register&amp;source=blog_header" class="inline-flex items-center justify-center rounded-xl bg-primary px-3 py-2 text-xs font-medium text-primary-foreground">Kom igång</a></div></header>
<main class="max-w-3xl mx-auto px-4 py-8" id="main-content">
<nav class="text-xs text-muted-foreground mb-4"><a href="/">Start</a> / <a href="/blogg">Guider</a> / ${escapeHtml(guide.h1)}</nav>
<div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-medium mb-4">Regelguide</div>
<h1 class="text-3xl sm:text-4xl font-serif leading-tight mb-4">${escapeHtml(guide.h1)}</h1>
<p class="text-sm text-muted-foreground mb-6">Senast uppdaterad: <time datetime="${escapeHtml(guide.updated)}">${escapeHtml(updatedFormatted)}</time></p>
<div class="prose prose-neutral max-w-none text-foreground/85 leading-relaxed">${sanitizeHtml(guide.introHtml)}</div>
<article>${sectionsHtml}</article>
<aside class="mt-10 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900"><p class="font-medium mb-2">Regler kan ändras – dubbelkolla alltid källan</p><p>Den här guiden är en översikt och ersätter inte myndigheternas information. För aktuella regler hänvisar vi till Jordbruksverket och Livsmedelsverket:</p><ul class="list-disc ml-5 mt-2 space-y-1">${authLinks}</ul></aside>
<section class="mt-10"><h2 class="text-2xl font-serif mb-4">Vanliga frågor</h2><div class="space-y-3">${faqHtml}</div></section>
<section class="mt-10 rounded-2xl border border-border bg-card/30 p-6"><h2 class="text-lg font-serif mb-3">Läs vidare</h2><ul class="space-y-2">${relLinks}</ul></section>
</main></div>`;
}

function buildRegulationGuidePage(template, guide) {
  const path = `/guider/${guide.slug}`;
  const url = `${BASE_URL}${path}`;
  const updatedFormatted = new Date(guide.updated).toLocaleDateString('sv-SE', { year: 'numeric', month: 'long', day: 'numeric' });
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Article', '@id': `${url}#article`, headline: guide.h1, description: guide.metaDescription, datePublished: guide.updated, dateModified: guide.updated, author: { '@type': 'Organization', name: 'Hönsgården', url: BASE_URL }, publisher: { '@type': 'Organization', name: 'Hönsgården', url: BASE_URL }, mainEntityOfPage: { '@type': 'WebPage', '@id': url }, inLanguage: 'sv-SE' },
      { '@type': 'FAQPage', mainEntity: guide.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      { '@type': 'BreadcrumbList', itemListElement: [ { '@type': 'ListItem', position: 1, name: 'Hem', item: BASE_URL }, { '@type': 'ListItem', position: 2, name: 'Guider', item: `${BASE_URL}/blogg` }, { '@type': 'ListItem', position: 3, name: guide.h1, item: url } ] },
    ],
  };
  const head = buildHeadGeneric({ title: guide.title, description: guide.metaDescription, path, ogImage: guide.ogImage, ogImageAlt: guide.h1, ogType: 'article', jsonLd });
  return injectTopicBody(injectHead(template, head), renderRegulationGuideBody(guide, updatedFormatted));
}


export async function loadPublicContent() {
  // The newsletter form in the rendered pages imports the Supabase client, which needs
  // these settings. The hosting build can omit VITE_* variables, so use the same public
  // fallback as vite.config.ts. Rendering never calls the client.
  process.env.VITE_SUPABASE_URL ||= SITEMAP_SUPABASE_URL;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||= SITEMAP_SUPABASE_KEY;
  // Vite 5's Node SSR resolver can choose the CommonJS re-export of
  // react-router-dom. Use the canonical package's declared ESM entry for
  // both imports so StaticRouter and descendant Links share one context.
  const routerManifestPath = createRequire(resolve('package.json')).resolve('react-router/package.json');
  const routerManifest = JSON.parse(await readFile(routerManifestPath, 'utf8'));
  const routerEsm = resolve(dirname(routerManifestPath), routerManifest.module);
  const server = await createServer({
    configFile: false, appType: 'custom', logLevel: 'error',
    resolve: { alias: [{ find: '@', replacement: resolve('src') }, { find: /^react-router(?:-dom)?$/, replacement: routerEsm }] },
    esbuild: { jsx: 'automatic' },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { ORTER } = await server.ssrLoadModule('/src/data/saljaAggOrter.ts');
    const { buildOrtMeta } = await server.ssrLoadModule('/src/data/saljaAggOrtContent.ts');
    const { renderBreedGuides, renderFeedCalculator } = await server.ssrLoadModule('/scripts/render-breed-guides.tsx');
    const { renderLandingNavigation, renderPublicTools, renderHomeIntroduction, renderPublicPrices, renderPublicAbout, renderPublicEggSales, renderStorePolicies, homeFaqs } = await server.ssrLoadModule('/scripts/render-public-pages.tsx');
    return {
      orter: ORTER.map(ort => ({ ...ort, meta: buildOrtMeta(ort) })),
      breedGuides: renderBreedGuides(),
      calculatorHtml: renderFeedCalculator(),
      publicPages: { ...renderPublicTools(), ...renderStorePolicies(), '/priser': renderPublicPrices(), '/om-oss': renderPublicAbout(), '/salja-agg': renderPublicEggSales() },
      homeNavigation: renderLandingNavigation('/'),
      landingNavigation: renderLandingNavigation('/blogg'),
      homeIntroduction: renderHomeIntroduction(),
      homeFaqs,
    };
  } finally {
    await server.close();
  }
}

function buildBreedPage(template, { page, body, image }) {
  const url = BASE_URL + page.path;
  const jsonLd = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: page.h1, description: page.description, url, inLanguage: 'sv-SE', author: ORGANIZATION_REF, publisher: ORGANIZATION_REF },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: page.faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  const head = buildHeadGeneric({ title: page.title, description: page.description, path: page.path, ogImage: image?.src, ogImageAlt: page.photoAlt ?? page.h1, ogType: 'article', jsonLd });
  return injectTopicBody(injectHead(template, head), body);
}

function renderMarketplaceCategoryBody(page) {
  return `<div class="min-h-screen bg-background">
<main class="container mx-auto max-w-5xl px-5 pt-24 pb-16" id="main-content">
  <nav class="text-xs text-muted-foreground mb-4"><a href="/">Hem</a> / <a href="/marknad">Marknad</a> / ${escapeHtml(page.h1)}</nav>
  <h1 class="font-serif text-4xl md:text-5xl text-foreground mb-3">${escapeHtml(page.h1)}</h1>
  <p class="text-muted-foreground max-w-2xl mb-8 leading-relaxed">${escapeHtml(page.intro)}</p>
  <div class="mb-10"><a href="/marknad/ny" class="inline-flex items-center gap-2 rounded-2xl bg-primary px-5 py-3 text-primary-foreground font-medium">Lägg in gratis annons →</a></div>
  <section class="max-w-3xl border-t border-border/40 pt-8">
    <h2 class="font-serif text-2xl text-foreground mb-4">Vanliga frågor</h2>
    <div class="space-y-5">
      ${page.faq.map(([q, a]) => `<div><h3 class="text-sm font-semibold text-foreground mb-1">${escapeHtml(q)}</h3><p class="text-sm text-muted-foreground leading-relaxed">${escapeHtml(a)}</p></div>`).join('')}
    </div>
    <p class="mt-8 text-xs text-muted-foreground"><a href="/marknad" class="underline">← Tillbaka till hela marknaden</a></p>
  </section>
</main></div>`;
}

function buildMarketplaceCategoryPage(template, page) {
  const path = `/marknad/k/${page.slug}`;
  const url = `${BASE_URL}${path}`;
  const jsonLd = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: page.h1, description: page.metaDescription, url, inLanguage: 'sv-SE', publisher: { '@type': 'Organization', name: 'Hönsgården' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: page.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [ { '@type': 'ListItem', position: 1, name: 'Hem', item: BASE_URL }, { '@type': 'ListItem', position: 2, name: 'Marknad', item: `${BASE_URL}/marknad` }, { '@type': 'ListItem', position: 3, name: page.h1, item: url } ] },
  ];
  const head = buildHeadGeneric({ title: page.title, description: page.metaDescription, path, ogImage: '/og-image.jpg', ogImageAlt: page.h1, ogType: 'website', jsonLd });
  return injectTopicBody(injectHead(template, head), renderMarketplaceCategoryBody(page));
}

function buildArticlePage(template, post, context = {}) {
  const body = withBlogNavigation(renderArticle(post, context), context.landingNavigation);
  return injectTopicBody(injectHead(template, buildArticleHead(post)), body);
}


function buildRedirectPage(template, targetPath) {
  const targetUrl = `${BASE_URL}${targetPath}`;
  const head = `\n<title>Omdirigerar till ${escapeHtml(targetUrl)}</title><meta name="robots" content="noindex, follow"><link rel="canonical" href="${escapeHtml(targetUrl)}"><meta http-equiv="refresh" content="0; url=${escapeHtml(targetUrl)}"><script>window.location.replace(${JSON.stringify(targetPath)});</script>`;
  return injectHead(template, head).replace('<div id="root"></div>', `<div id="root"><p>Den här sidan har flyttats. Omdirigerar till <a href="${escapeHtml(targetUrl)}">${escapeHtml(targetUrl)}</a>…</p></div>`);
}

function ownPostImageUrl(post) {
  const image = post.feature_image_url || post.cover_image_url;
  if (!image) return '';
  return image.startsWith('http') ? image : `${BASE_URL}${image}`;
}

// suppliedOrtSlugs: null = okänd likviditet (inkludera alla), Set = bara orter med aktivt utbud.
// lastmod skrivs bara när ett verkligt ändringsdatum finns (artiklar, hubbar,
// regelguider). Ett bygg-datum på varje URL lär Google att ignorera lastmod.
export function buildSitemap(posts, orter = [], regulationGuides = [], breeds = [], marketplaceCategories = [], disallows = [], suppliedOrtSlugs = null, activeListings = null) {
  const urls = [];
  const push = (loc, opts = {}) => {
    if (isRobotsDisallowed(loc, disallows)) return;
    urls.push({ loc, lastmod: opts.lastmod || '', changefreq: opts.changefreq || 'monthly', priority: opts.priority || '0.7', image: opts.image || '' });
  };

  STATIC_PAGES.forEach((page) => push(`${BASE_URL}${page.path}`, { changefreq: page.changefreq, priority: page.priority, lastmod: page.path === '/blogg' ? lastModifiedDate(posts) : '' }));
  // Bara kategorier med artiklar; tomma kategorier prerenderas med noindex.
  categoriesWithPosts(posts, CATEGORY_META).forEach(({ slug }) => push(`${BASE_URL}/blogg/kategori/${slug}`, { changefreq: 'weekly', priority: '0.7', lastmod: lastModifiedDate(postsInCategory(posts, slug)) }));
  posts.forEach((post) => push(`${BASE_URL}/blogg/${post.slug}`, { lastmod: lastModifiedDate([post]), changefreq: 'weekly', priority: '0.8', image: ownPostImageUrl(post) }));
  orter.forEach((ort) => {
    // Likviditetsgrind: orter utan aktivt utbud listas inte i sitemap och
    // får noindex i prerender (se ort-pages-steget). Runtime-sidan speglar
    // samma beslut mot live-databasen.
    if (suppliedOrtSlugs && !suppliedOrtSlugs.has(ort.slug)) return;
    push(`${BASE_URL}/salja-agg/${ort.slug}`, { changefreq: 'weekly', priority: '0.75' });
  });
  const seenSellerPaths = new Set();
  for (const listing of activeListings ?? []) {
    if (!isPublicEggSaleListing(listing)) continue;
    const path = `/s/${encodeURIComponent(listing.slug)}`;
    if (seenSellerPaths.has(path)) continue;
    seenSellerPaths.add(path);
    push(`${BASE_URL}${path}`, { lastmod: lastModifiedDate([listing]), changefreq: 'daily', priority: '0.7' });
  }
  regulationGuides.forEach((g) => push(`${BASE_URL}/guider/${g.slug}`, { lastmod: g.updated, changefreq: 'monthly', priority: '0.85' }));
  breeds.forEach(({ page }) => push(BASE_URL + page.path, { changefreq: 'monthly', priority: '0.8' }));
  marketplaceCategories.forEach((p) => push(`${BASE_URL}/marknad/k/${p.slug}`, { changefreq: 'daily', priority: '0.8' }));

  const body = urls.map((u) => [
    '  <url>',
    `    <loc>${escapeXml(u.loc)}</loc>`,
    u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>` : '',
    `    <changefreq>${u.changefreq}</changefreq>`,
    `    <priority>${u.priority}</priority>`,
    u.image ? `    <image:image><image:loc>${escapeXml(u.image)}</image:loc></image:image>` : '',
    '  </url>',
  ].filter(Boolean).join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
}


const SKIPPED_STEPS = [];

async function runStep(name, fn) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (error) {
    const reason = error?.message || String(error);
    SKIPPED_STEPS.push({ name, reason });
    console.error(`⚠️ PRERENDER-STEG MISSLYCKADES [${name}]: ${error?.stack || reason}`);
  }
}

function noteSkipped(name, reason) {
  SKIPPED_STEPS.push({ name, reason });
  console.warn(`⚠️ HOPPAR ÖVER [${name}]: ${reason}`);
}

async function main() {
  const template = await readFile('dist/index.html', 'utf8');
  const pageTemplate = sitewideTemplate(template);

  // Write /demo before network-dependent steps so first-byte never falls
  // through to the prerendered landing shell at dist/index.html.
  await runStep('demo-page', async () => {
    await writeRoute('demo', buildDemoPage(pageTemplate));
  });

  let posts = [];
  // Sammanslagna artiklar (blogConsolidation.mjs): bara redirect-stubbar.
  let consolidatedPosts = [];
  const { orter, breedGuides, calculatorHtml, publicPages, homeNavigation, landingNavigation, homeIntroduction, homeFaqs } = await loadPublicContent();
  let activeListings = null; // null = okänd likviditet → fail-open
  const regulationSlugs = new Set(REGULATION_GUIDES.map((g) => g.slug));

  await runStep('fetch-posts', async () => {
    const fetched = (await fetchPosts()).map(withBlogCategory);
    posts = withoutConsolidatedPosts(fetched);
    consolidatedPosts = fetched.filter((post) => consolidatedBlogTarget(post.slug));
  });
  if (!posts.length) throw new Error('Refusing to publish a build without native blog articles');
  await runStep('fetch-ort-supply', async () => {
    activeListings = await fetchActiveListings();
  });

  // Reviewed editorial guides keep their individually reviewed shop links.
  // If the list cannot be read, fall back to slug allowlists everywhere.
  let reviewedSlugs = null;
  await runStep('reviewed-editorial-slugs', async () => {
    reviewedSlugs = await loadReviewedEditorialSlugs();
  });


  await runStep('static-pages', async () => {
    for (const page of STATIC_PAGES) await writeRoute(page.route, buildStaticPage(page.path === '/' ? template : pageTemplate, page, { posts, calculatorHtml, publicPages, homeNavigation, landingNavigation, homeIntroduction, homeFaqs }));
    for (const path of ['/integritet', '/terms']) {
      await writeRoute(path.slice(1), buildPolicyPage(pageTemplate, path, publicPages[path]));
    }
  });

  await runStep('egg-sale-profiles', async () => {
    const disallows = parseStarDisallows(await readFile('public/robots.txt', 'utf8'));
    const pages = buildPublicEggSalePages(pageTemplate, activeListings, { disallows });
    for (const page of pages) await writeRoute(page.route, page.html);
    console.log(`  ${pages.length} publika säljarprofiler; bokningsuppgifter hämtas live.`);
  });

  await runStep('category-pages', async () => {
    for (const [slug, meta] of Object.entries(CATEGORY_META)) await writeRoute(`blogg/kategori/${slug}`, buildCategoryPage(pageTemplate, slug, meta, posts, landingNavigation));
  });

  const tags = [...countPostsPerTag(posts).keys()].filter(tag => tag !== RETIRED_TAG);
  await runStep('tag-pages', async () => {
    for (const tag of tags) await writeRoute(`blogg/tagg/${encodeURIComponent(tag)}`, buildTagPage(pageTemplate, tag, posts, landingNavigation));
  });

  await runStep('blog-articles', async () => {
    await Promise.all(posts.flatMap((post) => {
      const sitewide = reviewedSlugs ? !reviewedSlugs.has(post.slug) : false;
      const ops = [writeRoute(`blogg/${post.slug}`, buildArticlePage(pageTemplate, post, { allPosts: posts, sitewide, landingNavigation }))];
      if (!regulationSlugs.has(post.slug)) {
        ops.push(writeRoute(`guider/${post.slug}`, buildRedirectPage(pageTemplate, `/blogg/${post.slug}`)));
      }
      return ops;
    }));
    // Fallback where the host does not apply the vercel.json 308s.
    for (const post of consolidatedPosts) {
      const target = consolidatedBlogTarget(post.slug);
      await writeRoute(`blogg/${post.slug}`, buildRedirectPage(pageTemplate, target));
      await writeRoute(`guider/${post.slug}`, buildRedirectPage(pageTemplate, target));
    }
    await writeRoute('guider', buildRedirectPage(pageTemplate, '/blogg'));
    await writeRoute('blogg/spåra-varpning-per-hona', buildRedirectPage(pageTemplate, '/blogg/spara-varpning-per-hona'));
  });

  await runStep('regulation-guides', async () => {
    for (const guide of REGULATION_GUIDES) {
      await writeRoute(`guider/${guide.slug}`, buildRegulationGuidePage(pageTemplate, guide));
    }
  });

  const activeListingLocations = activeListings?.map(row => row.location);
  const suppliedOrtSlugs = Array.isArray(activeListingLocations)
    ? new Set(orter.filter((ort) => ortHasSupply(ort.slug, activeListingLocations)).map((ort) => ort.slug))
    : null;

  await runStep('ort-pages', async () => {
    for (const ort of orter) {
      const ogPath = await generateOrtOgImage(ort);
      const noSupply = suppliedOrtSlugs ? !suppliedOrtSlugs.has(ort.slug) : false;
      await writeRoute(`salja-agg/${ort.slug}`, buildOrtPage(pageTemplate, ort, ogPath, { noindex: noSupply, nearby: orter.filter(place => ort.narliggande?.includes(place.slug)), sellers: activeListings?.filter(row => ortHasSupply(ort.slug, [row.location])) }));
    }
  });


  for (const guide of breedGuides) {
    await writeRoute(guide.page.path.slice(1), buildBreedPage(pageTemplate, guide));
  }

  await runStep('marketplace-category-pages', async () => {
    for (const page of MARKETPLACE_CATEGORY_PAGES) {
      await writeRoute(`marknad/k/${page.slug}`, buildMarketplaceCategoryPage(pageTemplate, page));
    }
  });

  await runStep('sitemap', async () => {
    const disallows = parseStarDisallows(await readFile('public/robots.txt', 'utf8'));
    let fallbackPosts = [];
    for (const candidate of [join('dist', 'sitemap.xml'), join('public', 'sitemap.xml')]) {
      try {
        fallbackPosts = extractBlogArticlePosts(await readFile(candidate, 'utf8'));
        if (fallbackPosts.length) break;
      } catch {
        /* nästa kandidat */
      }
    }
    let livePosts = posts;
    if (!livePosts.length) {
      try {
        livePosts = await fetchPublishedPostsForSitemap();
      } catch (error) {
        console.warn(`[sitemap] kunde inte hämta bloggposter live: ${error?.message || error}`);
      }
    }
    const sitemapPosts = withoutConsolidatedPosts(mergeBlogPosts(livePosts, fallbackPosts)).map(withBlogCategory);
    if (!sitemapPosts.some((post) => post.slug === 'bast-honsras-sverige')) {
      throw new Error('sitemap saknar /blogg/bast-honsras-sverige');
    }
    await writeFile(
      join('dist', 'sitemap.xml'),
      buildSitemap(sitemapPosts, orter, REGULATION_GUIDES, breedGuides, MARKETPLACE_CATEGORY_PAGES, disallows, suppliedOrtSlugs, activeListings),
      'utf8',
    );
  });

  const ortSummary = suppliedOrtSlugs ? `${suppliedOrtSlugs.size}/${orter.length} med utbud` : `${orter.length} (likviditet okänd)`;
  console.log(`✅ Prerender klar: ${STATIC_PAGES.length} statiska + ${Object.keys(CATEGORY_META).length} kategori- + ${tags.length} tagg- (noindex) + ${posts.length} artikel- (+ ${consolidatedPosts.length} sammanslagna → redirect) + ${ortSummary} ort- + ${REGULATION_GUIDES.length} regelguide- + ${breedGuides.length} rassidor + ${MARKETPLACE_CATEGORY_PAGES.length} marknadskategorier.`);



  if (SKIPPED_STEPS.length === 0) {
    console.log('📋 Sammanfattning: alla prerender-steg lyckades.');
  } else {
    console.log(`📋 Sammanfattning: ${SKIPPED_STEPS.length} steg hoppades över:`);
    for (const { name, reason } of SKIPPED_STEPS) {
      console.log(`   • ${name} — ${reason}`);
    }
  }
}

// Exporterna kan testas utan att starta nätverksläsning eller skriva dist-filer.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main()
    .catch((error) => {
      console.error(`⚠️ PRERENDER MISSLYCKADES: ${error?.stack || error?.message || error}`);
    })
    .finally(() => {
      // Prerender är progressiv förbättring – deploya alltid det redan lyckade vite-bygget.
      process.exit(0);
    });
}

