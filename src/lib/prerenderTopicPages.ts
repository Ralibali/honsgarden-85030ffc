import { BRAND_DESCRIPTION } from '../data/brandDescription.mjs';
/**
 * Topic H1 + CTR titles for prerendered public pages.
 *
 * Keep in sync with `src/lib/prerenderTopicPages.mjs`.
 *  - .ts  används av tester och klient-SEO
 *  - .mjs används av scripts/prerender-blog-posts.mjs
 */

import {
  renderContextualShopPlacementHtml,
  shopPlacementForPath,
} from './contextualShopPlacements';

export const CTR_DOCUMENT_TITLES: Record<string, string> = {
  '/honsraser/orpington': 'Orpington-höna – nybörjarvänlig ras, ~180 ägg/år | Hönsgården',
  '/honsraser/sussex': 'Sussex höns – äggfärg, vanliga färger och ~200 ägg/år | Hönsgården',
  '/honsraser/araucana': 'Araucana – hönan som värper blå ägg, ~200 per år | Hönsgården',
  '/honsraser/hedemorahona': 'Hedemorahöna – vintertålig svensk lantras från Dalarna | Hönsgården',
  '/honsraser/barnevelder': 'Barnevelder höns – bruna ägg, teckning och skötsel | Hönsgården',
  '/honsraser/brahma': 'Brahma höns – storlek, äggfärg och skötsel | Hönsgården',
  '/honsraser/maran': 'Maran (Marans) höns – mörkbruna ägg och skötsel | Hönsgården',
  '/honsraser/skansk-blommehona': 'Skånsk blommehöna – äggfärg, utseende och genbank | Hönsgården',
  '/honsraser/wyandotte': 'Wyandotte höns – äggfärg, värpning och färger | Hönsgården',
  '/blogg/foder-till-hons-guide': 'Vad äter höns? Foder, mängd per dag och vad de inte får äta',
  '/blogg/berakna-foderkostnad-for-hons': 'Beräkna foderkostnad för höns – kalkyl för din flock | Hönsgården',
};

export const TOPIC_PAGE_PATHS = Object.keys(CTR_DOCUMENT_TITLES);

export function documentTitleForPath(path: string, fallback: string): string {
  return CTR_DOCUMENT_TITLES[path] || fallback;
}

export function breedTopicH1(breed: { namn: string; h1Suffix?: string }): string {
  if (breed.h1Suffix) return `${breed.namn} – ${breed.h1Suffix}`;
  return `${breed.namn} – värpning, temperament och skötsel`;
}

export function escapeHtml(value = ''): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function stripGenericBrandH1(html = ''): string {
  return String(html).replace(/<h1(?:\s[^>]*)?>\s*Hönsgården\s*<\/h1>/gi, '');
}

export function injectTopicBody(html: string, bodyHtml: string): string {
  return stripGenericBrandH1(
    String(html).replace('<div id="root"></div>', () => `<div id="root">${bodyHtml}</div>`),
  );
}

/** Vårens köp- och startsidor som rassidorna länkar vidare till (crawlbara i prerender). */
export const BREED_NEXT_STEP_LINKS: { href: string; label: string }[] = [
  { href: '/blogg/kopa-hons', label: 'Köpa höns – så hittar du en bra säljare' },
  { href: '/verktyg/vad-kostar-hons', label: 'Vad kostar det att skaffa höns? Räkna ut startkostnaden' },
  { href: '/blogg/klacka-agg', label: 'Kläcka ägg hemma – dag för dag' },
  { href: '/klackningskalender', label: 'Kläckningskalender' },
];

export function extractH1Texts(html = ''): string[] {
  return [...String(html).matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((match) => (
    match[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  ));
}

export function extractTitle(html = ''): string {
  const match = String(html).match(/<title>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : '';
}

export function extractCanonicalHrefs(html = ''): string[] {
  return [...String(html).matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/gi)].map((match) => match[1]);
}

export function isGenericBrandH1(text = ''): boolean {
  return String(text).replace(/<[^>]+>/g, '').trim() === 'Hönsgården';
}

export function isGenericBrandTitle(title = ''): boolean {
  const value = String(title).trim();
  return !value || value === 'Hönsgården' || value.startsWith('Hönsgården – Äggloggare');
}

export const HOME_PATH = '/';
export const HOME_TOPIC_H1 = 'Logga dagens ägg. Följ din flock.';
export const HOME_DOCUMENT_TITLE =
  'Hönsgården – svensk app för hönsägare, ägglogg och hönskalender';

export function renderHomeTopicBody(introduction = ''): string {
  const shopPlacement = shopPlacementForPath('/');
  const fallbackIntroduction = `<section class="yard-wrap pt-28 pb-16">
    <h1 class="font-serif text-4xl md:text-6xl leading-tight mb-5">${escapeHtml(HOME_TOPIC_H1)}</h1>
    <p class="max-w-xl text-base leading-relaxed mb-8">${BRAND_DESCRIPTION}</p>
    <a href="/demo" class="yard-button">Prova utan konto</a>
    <a href="/login?mode=register" class="yard-demo-link ml-6">Skapa min hönsgård</a>
  </section>`;
  return `<div class="hg-home-v3 hg-public-home">
<main id="main-content" tabindex="-1">
  ${introduction || fallbackIntroduction}
  <div class="yard-wrap">${shopPlacement ? renderContextualShopPlacementHtml(shopPlacement) : ''}</div>
</main>
</div>`;
}

export const DEMO_PATH = '/demo';
export const DEMO_TOPIC_H1 = 'Prova Hönsgården';
export const DEMO_DOCUMENT_TITLE = 'Prova Hönsgården – se appen i aktion | Hönsgården';
export const DEMO_DESCRIPTION =
  'Utforska Hönsgårdens riktiga dashboard med exempeldata: ägglogg, flock, statistik, AI-råd och mål. Ingen registrering, inget sparas.';

/** First-byte demo shell — hydrates into DemoApp. Must not reuse the landing hero. */
export function renderDemoTopicBody(): string {
  return `<div class="min-h-screen bg-background" style="background:#faf8f4;color:#22392b">
  <div class="sticky top-0 z-50 border-b" style="border-color:#d7e0d4;background:rgba(250,248,244,0.92)">
    <div class="px-4 md:px-6 lg:px-8 py-2.5 flex items-center gap-3">
      <a href="/" class="text-sm" style="color:#5b6e60">← Tillbaka</a>
      <div class="flex-1 flex items-center justify-center gap-2 min-w-0">
        <span class="text-xs font-medium px-2 py-0.5 rounded-full" style="background:#e6efe4;color:#3a6b35">Demo</span>
        <p class="text-xs sm:text-sm truncate" style="color:#5b6e60">Du ser den riktiga appen med exempeldata från Lillgården – inget sparas</p>
      </div>
      <a href="/login?mode=register" class="inline-flex items-center justify-center rounded-xl px-3 py-2 text-xs font-medium shrink-0" style="background:#3a6b35;color:#f4f1e6">Skapa konto gratis</a>
    </div>
  </div>
  <main class="px-4 md:px-6 lg:px-8 pt-6 pb-24 max-w-2xl mx-auto" id="main-content" tabindex="-1">
    <h1 class="font-serif text-2xl sm:text-3xl leading-snug mb-3">${escapeHtml(DEMO_TOPIC_H1)}</h1>
    <p class="text-sm leading-relaxed mb-6" style="color:#5b6e60">Lillgården är en fiktiv demogård. Öppna ägglogg, flock och statistik – inget konto behövs och inget sparas.</p>
    <ul class="grid grid-cols-2 gap-3 text-sm">
      <li class="rounded-2xl p-4" style="background:#fff;border:1px solid #e5e0d5">5 hönor · Blanka, Agda, Doris, Greta, Sigrid</li>
      <li class="rounded-2xl p-4" style="background:#fff;border:1px solid #e5e0d5">Ägglogg, foder och mål från Lillgården</li>
    </ul>
  </main>
</div>`;
}

export function extractRootInnerHtml(html = ''): string {
  const startMatch = String(html).match(/<div id="root"[^>]*>/i);
  if (!startMatch || startMatch.index == null) return '';
  const from = startMatch.index + startMatch[0].length;
  const rest = String(html).slice(from);
  const noscriptAt = rest.search(/<noscript[\s>]/i);
  const scriptAt = rest.search(/<script[\s>]/i);
  const candidates = [noscriptAt, scriptAt].filter((index) => index >= 0);
  const end = candidates.length ? Math.min(...candidates) : rest.length;
  return rest.slice(0, end).replace(/<\/div>\s*$/i, '').trim();
}

export function assertHomePageHtml(html: string) {
  const root = extractRootInnerHtml(html);
  if (!root) {
    throw new Error('/ har tomt #root');
  }
  const h1s = extractH1Texts(root);
  if (h1s.length !== 1 || h1s[0] !== HOME_TOPIC_H1) {
    throw new Error(`/#root ska ha en topic-H1 «${HOME_TOPIC_H1}» (hittade: ${h1s.join(' | ') || 'ingen'})`);
  }
  return assertTopicPageHtml(html, {
    path: HOME_PATH,
    topicH1: HOME_TOPIC_H1,
    titleIncludes: ['ägglogg', 'hönskalender'],
  });
}

export function assertDemoPageHtml(html: string) {
  const root = extractRootInnerHtml(html);
  if (!root) {
    throw new Error('/demo har tomt #root');
  }
  if (extractH1Texts(html).includes(HOME_TOPIC_H1)) {
    throw new Error(`/demo first-byte är fortfarande landningens H1 «${HOME_TOPIC_H1}»`);
  }
  const canonicals = extractCanonicalHrefs(html);
  if (canonicals.length !== 1) {
    throw new Error(`/demo har ${canonicals.length} canonicals: ${canonicals.join(' | ') || 'ingen'}`);
  }
  if (canonicals[0] !== 'https://honsgarden.se/demo') {
    throw new Error(`/demo canonical pekar fel: ${canonicals[0]}`);
  }
  if (!/noindex/i.test(String(html).match(/<meta name="robots" content="([^"]*)"/i)?.[1] ?? '')) {
    throw new Error('/demo saknar noindex');
  }
  return assertTopicPageHtml(html, {
    path: DEMO_PATH,
    topicH1: DEMO_TOPIC_H1,
    titleIncludes: ['Prova Hönsgården', 'aktion'],
  });
}

export function assertTopicPageHtml(
  html: string,
  { topicH1, titleIncludes, path }: { topicH1: string; titleIncludes?: string[]; path?: string },
) {
  const h1s = extractH1Texts(html);
  const title = extractTitle(html);
  const generic = h1s.filter(isGenericBrandH1);
  if (generic.length) {
    throw new Error(`${path || 'sidan'} har fortfarande generic H1 «Hönsgården»`);
  }
  if (!h1s.some((h1) => h1.includes(topicH1))) {
    throw new Error(`${path || 'sidan'} saknar topic-H1 «${topicH1}» (hittade: ${h1s.join(' | ') || 'ingen'})`);
  }
  if (isGenericBrandTitle(title)) {
    throw new Error(`${path || 'sidan'} har generic title: ${title || '(saknas)'}`);
  }
  for (const needle of titleIncludes || []) {
    if (!title.includes(needle)) {
      throw new Error(`${path || 'sidan'} title saknar «${needle}»: ${title}`);
    }
  }
  return { h1s, title };
}
