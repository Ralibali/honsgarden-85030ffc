// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
// The newsletter form imports the client; rendering never calls it.
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { forSwedishSite, homeFaqs, PUBLIC_TOOL_PAGES, renderLandingNavigation, renderPublicTools, renderHomeIntroduction, renderPublicPrices, renderPublicAbout } from '../../../scripts/render-public-pages';
import aboutSv from '@/i18n/locales/sv/about.json';
import { hatchToolPages } from '@/data/hatchTools.mjs';
import { STATIC_PUBLIC_ROUTES } from '@/lib/routeInventory.mjs';
import { buildStaticPage, buildSitemap } from '../../../scripts/prerender-blog-posts.mjs';
import { assertHomePageHtml, extractH1Texts, HOME_DOCUMENT_TITLE, HOME_TOPIC_H1 } from '@/lib/prerenderTopicPages';
import { BRAND_DESCRIPTION } from '@/data/brandDescription.mjs';

afterEach(() => vi.restoreAllMocks());

// Same environment as the build: no window, so the markup is what crawlers get before JavaScript.
describe('prerendered tool pages and landing menu', () => {
  it('renders each tool page with its own H1, its content and the site menu', () => {
    const pages = renderPublicTools();
    expect(Object.keys(pages)).toEqual(Object.keys(PUBLIC_TOOL_PAGES));
    expect(Object.fromEntries(Object.entries(pages).map(([path, html]) => [path, extractH1Texts(html)]))).toEqual({
      '/verktyg': ['Gratis verktyg för hönsägare'],
      '/verktyg/klackningsprotokoll': ['Kläckningsprotokoll'],
      '/verktyg/klackningsprocent': ['Kläckningsprocent och befruktningsgrad'],
      '/verktyg/kostnad-per-kyckling': ['Kostnad per kyckling'],
      '/verktyg/slaktskapskontroll': ['Släktskapskontroll för höns'],
      '/verktyg/kyckling-vecka-for-vecka': ['Kycklingens utveckling vecka för vecka'],
      '/verktyg/aggkalkylator': ['Äggkalkylator'],
      '/verktyg/vad-kostar-hons': ['Vad kostar det att skaffa höns?'],
      '/verktyg/aggregler-vagvisare': ['Äggregler-vägvisaren'],
      '/verktyg/klackningskalkylator': ['Kläckningskalkylator'],
    });
    for (const html of Object.values(pages)) {
      expect(html).toMatch(/<main\b/);
      expect(html).toContain('aria-label="Huvudnavigation"');
      expect(html).not.toMatch(/opacity:0|Honsgarden/);
      expect(html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length).toBeGreaterThan(120);
    }
  });

  it('links all public tools, with unique canonical URLs and sitemap entries even without a Supabase connection', () => {
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Public rendering must not request API data'));
    const template = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    const pages = renderPublicTools();
    const catalogue = new JSDOM(pages['/verktyg']).window.document;
    const tools = STATIC_PUBLIC_ROUTES.filter((route: string) => route.startsWith('/verktyg/'));
    const sitemap = buildSitemap([]);
    expect(catalogue.querySelectorAll('main a')).toHaveLength(tools.length);
    for (const route of tools) expect(catalogue.querySelector('main a[href="' + route + '"]'), route).not.toBeNull();
    for (const page of hatchToolPages) {
      const html = buildStaticPage(template, page, { publicPages: pages });
      const document = new JSDOM(html).window.document;
      const canonical = 'https://honsgarden.se' + page.path;
      expect(document.querySelectorAll('link[rel=canonical]')).toHaveLength(1);
      expect(document.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(canonical);
      expect(document.title).toBe(page.title);
      expect(document.querySelector('main h1')?.textContent).toBe(page.h1);
      expect(sitemap.split('<loc>' + canonical + '</loc>')).toHaveLength(2);
      if (page.path !== '/verktyg') expect(document.body.textContent).toContain('Följ din första kull gratis');
    }
    expect(request).not.toHaveBeenCalled();
  }, 20000);

  it('shows current plans and trial terms on the pricing page before JavaScript', () => {
    const html = renderPublicPrices();
    expect(extractH1Texts(html)).toEqual(['Välj det som passar din hönsgård']);
    for (const term of ['0 kr', '39 kr/mån', '299 kr/år', '7 dagar', 'utan kortuppgifter']) expect(html).toContain(term);
  });

  it('keeps the complete Swedish about page and contact details in the first response', () => {
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Public rendering must not request API data'));
    const template = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    const html = buildStaticPage(template, { path: '/om-oss', route: 'om-oss', ...aboutSv.seo }, {
      publicPages: { '/om-oss': renderPublicAbout() },
    });
    const document = new JSDOM(html).window.document;
    expect(extractH1Texts(html)).toEqual([aboutSv.header.title]);
    expect(document.querySelector('main')?.textContent).toContain(aboutSv.why.p3);
    expect(document.querySelector('a[href="mailto:info@auroramedia.se"]')).not.toBeNull();
    expect(document.querySelector('footer')?.textContent).toContain('Drivs av Aurora Media AB (org.nr 559272-0220), Linköping');
    expect(html).not.toMatch(/Operated by|Honsgarden|header\.title|why\.p1/);
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://honsgarden.se/om-oss');
    expect(html).toContain('"@type":"AboutPage"');
    expect(request).not.toHaveBeenCalled();
  });

  it('renders the landing menu and the footer with Swedish labels', () => {
    const { navbar, footer } = renderLandingNavigation('/blogg');
    for (const href of ['/blogg', '/priser', '/marknad', '/verktyg/aggkalkylator']) expect(navbar).toContain(`href="${href}"`);
    const mobileMenu = navbar.match(/<details\b[\s\S]*?<\/details>/)?.[0];
    expect(mobileMenu).toMatch(/<summary\b/);
    expect(mobileMenu).toContain('href="/blogg"');
    expect(mobileMenu).toContain('href="/login?mode=register"');
    expect(navbar).not.toContain('opacity:0');
    expect(footer).toMatch(/href="\/integritet"[^>]*>Integritetspolicy<\/a>/);
    expect(footer).toMatch(/href="\/agglogg"[^>]*>Digital ägglogg<\/a>/);
    expect(footer).not.toMatch(/links\.|columns\.|Honsgarden/);
    expect(navbar).not.toMatch(/class="[^"]*\bhg-home-nav\b/);
    expect(footer).not.toContain('hg-home-footer');
  });

  it('prerenders one complete home with its links, prices and matching FAQ without API requests', () => {
    const request = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Rendering public pages must not request API data'));
    const template = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    const html = buildStaticPage(template, { path: '/', route: '', title: HOME_DOCUMENT_TITLE, description: BRAND_DESCRIPTION }, {
      homeIntroduction: renderHomeIntroduction(),
      homeNavigation: renderLandingNavigation('/'),
      landingNavigation: renderLandingNavigation('/blogg'),
      homeFaqs,
    });
    const document = new JSDOM(html).window.document;
    expect(assertHomePageHtml(html).h1s).toEqual([HOME_TOPIC_H1]);
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    const home = document.querySelector('.hg-home-v3.hg-public-home');
    expect(home).not.toBeNull();
    expect(home?.querySelector(':scope > nav.hg-home-nav[aria-label="Huvudnavigation"]')).not.toBeNull();
    expect(home?.querySelector(':scope > main#main-content')).not.toBeNull();
    expect(home?.querySelector(':scope > footer.hg-home-footer')).not.toBeNull();
    expect(document.querySelectorAll('#prova-honsgarden')).toHaveLength(1);
    expect(document.querySelectorAll('[data-testid="preview-egg-count"]')).toHaveLength(1);
    for (const href of [
      '/agglogg', '/app-for-honsagare', '/honskalender', '/salja-agg', '/foderkostnad-hons',
      '/funktioner/statistik', '/klackningskalender', '/funktioner/vader', '/funktioner/agda-ai',
      '/funktioner/community', '/funktioner/rapporter', '/verktyg/aggkalkylator', '/marknad', '/priser',
      '/blogg', '/blogg/kopa-hons', '/blogg/bygga-honshus', '/blogg/bast-honsras-sverige', '/demo',
    ]) expect(document.querySelector(`a[href="${href}"]`), href).not.toBeNull();
    for (const anchor of ['funktioner', 'priser', 'prova-honsgarden', 'vanliga-fragor']) {
      expect(document.querySelectorAll(`[id="${anchor}"]`), anchor).toHaveLength(1);
    }
    for (const term of ['0 kr', '39 kr/mån', '299 kr/år', '7 dagar utan kort', 'Efter provperioden väljer du Gratis eller Plus.']) {
      expect(document.querySelector('main')?.textContent).toContain(term);
    }
    const visibleFaqs = [...document.querySelectorAll('#vanliga-fragor details')].map((item) => ({
      q: item.querySelector('summary')?.textContent?.trim(),
      a: item.querySelector('p')?.textContent?.trim(),
    }));
    expect(visibleFaqs).toEqual(homeFaqs);
    const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
      const value = JSON.parse(script.textContent!);
      return value['@graph'] ?? [value];
    });
    const faqSchemas = schemas.filter((value) => value['@type'] === 'FAQPage');
    expect(faqSchemas).toHaveLength(1);
    expect(faqSchemas[0].mainEntity.map((question: { name: string; acceptedAnswer: { text: string } }) => ({ q: question.name, a: question.acceptedAnswer.text }))).toEqual(visibleFaqs);
    expect(document.querySelectorAll('#json-ld-page')).toHaveLength(1);
    expect(schemas.filter((value) => value['@type'] === 'WebSite')).toHaveLength(1);
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://honsgarden.se/');
    const hero = document.querySelector('.hero-farm-photo');
    const footer = document.querySelector('.hg-home-footer__image');
    expect(hero?.getAttribute('fetchpriority')).toBe('high');
    expect(footer?.getAttribute('loading')).toBe('lazy');
    for (const photo of [hero, footer]) {
      expect(photo?.getAttribute('src')).toBe('/hero-farm-v3.webp');
      const sources = photo?.closest('picture')?.querySelectorAll('source');
      expect([...(sources ?? [])].map((source) => [source.media, source.srcset])).toEqual([
        ['(max-width: 600px)', '/hero-farm-portrait-v3.avif'],
        ['(max-width: 600px)', '/hero-farm-portrait-v3.webp'],
        ['', '/hero-farm-v3.avif'],
      ]);
    }
    expect(html).toContain('Lillgården · Exempeldata');
    expect(html).toContain('Prova en dag i Hönsgården');
    expect(html).not.toContain('opacity:0');
    expect(html).toContain('id="main-content" tabindex="-1"');
    expect(request).not.toHaveBeenCalled();
  });

  it('shows animated elements and uses the Swedish name before JavaScript runs', () => {
    expect(forSwedishSite('<nav style="opacity:0;transform:translateY(-20px)">Honsgarden på honsgarden.se</nav>'))
      .toBe('<nav>Hönsgården på honsgarden.se</nav>');
  });
});
