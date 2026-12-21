// @vitest-environment node
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { buildPublicEggSalePages } from '../../../scripts/prerender-blog-posts.mjs';

const template = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');
const now = Date.parse('2026-12-05T12:00:00Z');
const listing = (overrides = {}) => ({
  slug: 'annas-ägg', title: 'Annas ägg', description: 'En liten hönsgård utanför Berg.',
  location: 'Berg', image_url: '/blog-images/eggs-basket.jpg',
  is_active: true, expires_at: null, theme: {}, ...overrides,
});
const pagesFor = (rows: unknown[], disallows: string[] = []) => buildPublicEggSalePages(template, rows, { now, disallows });
const parse = (html: string): Document => new JSDOM(html).window.document;
const content = (document: Document, selector: string) => document.querySelector(selector)?.getAttribute('content');

function schemaTypes(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => key === '@type' ? [String(child)] : schemaTypes(child));
}

describe('public egg sale first-byte profiles', () => {
  it('renders the public identity, canonical and photo inside the real app shell', () => {
    const [page] = pagesFor([listing({ theme: { headline: 'Solbackas ägg', tagline: 'Välkommen till vår hönsgård i Berg.', coverUrl: '/images/farm-eggs.jpg' } })]);
    const document = parse(page.html);
    expect(page.route).toBe('s/annas-ägg');
    expect(document.title).toBe('Solbackas ägg – Köp färska ägg i Berg | Hönsgården');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://honsgarden.se/s/annas-%C3%A4gg');
    expect(content(document, 'meta[property="og:url"]')).toBe('https://honsgarden.se/s/annas-%C3%A4gg');
    expect(content(document, 'meta[name="description"]')).toBe('Välkommen till vår hönsgård i Berg.');
    expect(content(document, 'meta[property="og:image"]')).toBe('https://honsgarden.se/images/farm-eggs.jpg');
    expect(content(document, 'meta[name="twitter:image"]')).toBe('https://honsgarden.se/images/farm-eggs.jpg');
    expect(content(document, 'meta[name="robots"]')).toMatch(/^index, follow/);
    expect(document.querySelector('#root main article h1')?.textContent).toBe('Solbackas ägg');
    expect(document.querySelector('#root article img')?.getAttribute('src')).toBe('https://honsgarden.se/images/farm-eggs.jpg');
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
    expect(document.querySelector('script[type="module"]')?.getAttribute('src')).toBe('/src/main.tsx');
    expect(document.querySelector('#root noscript')?.textContent).toContain('aktuell tillgång');
  });

  it('keeps prices, stock, payment, personal contact and order fields out of the snapshot', () => {
    const [page] = pagesFor([listing({
      price_per_pack: 'PRIVATE_PRICE', price_tiers: [{ price_per_pack: 'PRIVATE_TIER' }],
      stock_packs: 'PRIVATE_STOCK', packs_available: 'PRIVATE_AVAILABLE', reserved_packs: 'PRIVATE_RESERVED',
      swish_number: 'PRIVATE_SWISH', swish_name: 'PRIVATE_PAYEE', contact_info: 'PRIVATE_CONTACT',
      owner_email: 'PRIVATE_EMAIL', customer_name: 'PRIVATE_CUSTOMER', manage_token: 'PRIVATE_TOKEN',
      booking_id: 'PRIVATE_ORDER', pickup_info: 'PRIVATE_PICKUP', sections: [{ body: 'PRIVATE_SECTION' }],
    })]);
    expect(page.html).not.toContain('PRIVATE_');
    const document = parse(page.html);
    const schemas = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent!));
    const types = schemas.flatMap(schemaTypes);
    expect(types).toContain('WebPage');
    expect(types).not.toContain('Product');
    expect(types).not.toContain('Offer');
    expect(types).not.toContain('SoftwareApplication');
    expect(document.querySelector('#root form')).toBeNull();
  });

  it('retains the full pickup location for longer names and generic descriptions', () => {
    const [page] = pagesFor([listing({ title: 'Ägg från frigående höns', location: 'Strömsnäs, Högsby', description: 'Hämtning efter överenskommelse.' })]);
    const document = parse(page.html);
    expect(document.title).toBe('Ägg från frigående höns i Strömsnäs, Högsby | Hönsgården');
    expect(content(document, 'meta[name="description"]')).toBe('Hämta ägg i Strömsnäs, Högsby. Hämtning efter överenskommelse.');
  });

  it('escapes HTML, JSON script terminators, URL attributes and replacement-string dollar tokens', () => {
    const name = `Gården </title><script id="injected">alert(1)</script> $& $' $\``;
    const about = `Text </script><img src=x onerror="alert(2)"> $& $' $\``;
    const image = `https://images.example.test/photo.jpg?alt="><img src=x onerror=alert(3)>&cash=$&tail=$'`;
    const [page] = pagesFor([listing({ title: name, description: about, location: `Berg " onmouseover="alert(4)`, image_url: image })]);
    const document = parse(page.html);
    expect(document.querySelector('#root h1')?.textContent).toBe(name);
    expect(document.querySelector('#root article > p')?.textContent).toBe(about);
    expect(document.querySelector('#injected, [onerror], [onmouseover], [onload]')).toBeNull();
    expect(document.querySelectorAll('script')).toHaveLength(3);
    expect(document.querySelectorAll('#root')).toHaveLength(1);
    expect(document.querySelectorAll('head > title')).toHaveLength(1);
    const normalizedImage = new URL(image).href;
    expect(content(document, 'meta[property="og:image"]')).toBe(normalizedImage);
    expect(document.querySelector('#root img')?.getAttribute('src')).toBe(normalizedImage);
    const schema = JSON.parse(document.querySelector('#json-ld-prerendered')!.textContent!);
    expect(schema.name).toBe(name);
    expect(schema.description).toContain(about);
    expect(schema.primaryImageOfPage.url).toBe(normalizedImage);
    expect(document.querySelector('#json-ld-prerendered')?.textContent).not.toContain('</script>');
  });

  it.each(['javascript:alert(1)', 'data:image/svg+xml,<svg onload="alert(1)">', 'ftp://photos.example.test/egg.jpg', 'https://user:pass@photos.example.test/egg.jpg', 'https://[bad-url', 'https://photos.example.test/\nimage.jpg'])('rejects unsafe photo URL %s and uses the next valid public image', image => {
    const [page] = pagesFor([listing({ theme: { coverUrl: image }, image_url: '/safe-eggs.jpg?a=1&b=2' })]);
    const document = parse(page.html);
    expect(content(document, 'meta[property="og:image"]')).toBe('https://honsgarden.se/safe-eggs.jpg?a=1&b=2');
    expect(document.querySelector('#root img')?.getAttribute('src')).toBe('https://honsgarden.se/safe-eggs.jpg?a=1&b=2');
  });

  it('normalizes public relative and protocol-relative images and safely falls back without a photo', () => {
    for (const [image, expected] of [['images/eggs.jpg', 'https://honsgarden.se/images/eggs.jpg'], ['//photos.example.test/eggs.jpg', 'https://photos.example.test/eggs.jpg'], ['http://photos.example.test/eggs.jpg', 'http://photos.example.test/eggs.jpg']]) {
      const [page] = pagesFor([listing({ image_url: image })]);
      expect(content(parse(page.html), 'meta[property="og:image"]')).toBe(expected);
    }
    const [page] = pagesFor([listing({ image_url: 'javascript:alert(1)', location: null, description: null })]);
    const document = parse(page.html);
    expect(content(document, 'meta[property="og:image"]')).toBe('https://honsgarden.se/og-image.jpg');
    expect(content(document, 'meta[name="description"]')).toContain('Annas ägg. Läs om gården');
    expect(document.querySelector('#root img')).toBeNull();
  });

  it('filters inactive, expired, demo, unsafe, reserved and robots-blocked paths before creating any file entry', () => {
    const rows = [
      listing(), listing(), listing({ slug: 'second-farm', expires_at: '2027-01-01T00:00:00Z' }),
      listing({ slug: 'inactive', is_active: false }), listing({ slug: 'unknown', is_active: null }),
      listing({ slug: 'expired', expires_at: '2026-12-05T11:59:59Z' }), listing({ slug: 'invalid-expiry', expires_at: 'unknown' }),
      listing({ slug: 'blocked' }),
      ...['agg', 'bergs-agg', 'BERGS-AGG', '', '..', '../app', 'foo/bar', 'foo\\bar', 'foo%2fbar', 'foo?token=x', 'foo#private', ' foo', '<script>', 'https://example.test'].map(slug => listing({ slug })),
    ];
    expect(pagesFor(rows, ['/s/blocked']).map((page: { route: string }) => page.route)).toEqual(['s/annas-ägg', 's/second-farm']);
    expect(pagesFor(rows, ['/s/'])).toEqual([]);
    expect(buildPublicEggSalePages(template, null, { now })).toEqual([]);
  });
});
