/**
 * Publika sidor som bygget redan har skrivit färdig HTML för
 * (scripts/prerender-blog-posts.mjs). Deras kod och innehåll hämtas innan React
 * tar över. Annars byts texten mot "Laddar..." och tillbaka medan besökaren läser.
 */
import { lazyWithRetry } from '@/lib/lazyWithRetry';

export const HonsrasLanding = lazyWithRetry(() => import('@/pages/HonsrasLanding'));
export const GuideArticle = lazyWithRetry(() => import('@/pages/GuideArticle'));
export const Guides = lazyWithRetry(() => import('@/pages/Guides'));
export const SaljaAgg = lazyWithRetry(() => import('@/pages/SaljaAgg'));
export const SaljaAggOrt = lazyWithRetry(() => import('@/pages/SaljaAggOrt'));
export const Prices = lazyWithRetry(() => import('@/pages/Prices'));
export const SeoLandingPage = lazyWithRetry(() => import('@/pages/SeoLandingPage'));

const PAGES: { path: RegExp; preload: (slug: string) => Promise<unknown> }[] = [
  { path: /^\/honsraser(?:-lista|\/[^/]+)$/, preload: () => HonsrasLanding.preload() },
  {
    path: /^\/blogg\/([^/]+)$/,
    preload: (slug) => Promise.all([
      GuideArticle.preload(),
      import('@/lib/publicBlogPost').then(({ preloadPublicBlogPost }) => preloadPublicBlogPost(slug)),
    ]),
  },
  { path: /^\/blogg$/, preload: () => Guides.preload() },
  { path: /^\/salja-agg$/, preload: () => SaljaAgg.preload() },
  { path: /^\/salja-agg\/[^/]+$/, preload: () => SaljaAggOrt.preload() },
  { path: /^\/priser$/, preload: () => Prices.preload() },
  { path: /^\/(?:app-for-honsagare|agglogg|honskalender|foderkostnad-hons|klackningskalender)$/, preload: () => SeoLandingPage.preload() },
];

/** Appen startar senast nu, även om sidan inte hunnit hämtas. */
export const PRELOAD_LIMIT_MS = 4000;

const normalise = (path: string) => decodeURI(path).replace(/(.)\/+$/, '$1');

/** Okända adresser får startsidans HTML från servern. Den ska bytas ut direkt. */
function htmlBelongsTo(path: string): boolean {
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
  return !!canonical && normalise(new URL(canonical, window.location.origin).pathname) === path;
}

/** Ger ett löfte att vänta på, eller undefined när React ska starta direkt. */
export function preloadPrerenderedPage(pathname: string): Promise<unknown> | undefined {
  try {
    const path = normalise(pathname);
    if (!htmlBelongsTo(path)) return undefined;
    for (const page of PAGES) {
      const match = path.match(page.path);
      if (!match) continue;
      const limit = new Promise((resolve) => setTimeout(resolve, PRELOAD_LIMIT_MS));
      return Promise.race([page.preload(match[1] ?? ''), limit]);
    }
  } catch { /* En trasig adress får inte stoppa appen. */ }
  return undefined;
}
