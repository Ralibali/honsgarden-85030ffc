// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSitemap, fetchActiveListings } from '../../../scripts/prerender-blog-posts.mjs';
import { isPublicEggSaleListing as typedPolicy } from '../sitemapPolicy';
import { isPublicEggSaleListing as buildPolicy } from '../sitemapPolicy.mjs';

const now = Date.parse('2026-12-05T12:00:00Z');
const active = (slug: string, extra = {}) => ({ slug, is_active: true, expires_at: null, ...extra });
const sitemap = (listings: unknown[] | null, disallows: string[] = []) =>
  buildSitemap([], [], [], [], [], disallows, new Set(), listings);
const sellerLocations = (xml: string) => [...xml.matchAll(/<loc>(https:\/\/honsgarden\.se\/s\/[^<]+)<\/loc>/g)].map(match => match[1]);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('public egg sale sitemap', () => {
  it('keeps verified active seller URLs in the final XML, even without a location', () => {
    const xml = sitemap([
      active('agdas-agg', { updated_at: '2026-12-03T11:30:00Z', location: null }),
      active('annas-ägg'),
      active('agdas-agg'),
    ]);
    expect(sellerLocations(xml)).toEqual([
      'https://honsgarden.se/s/agdas-agg',
      'https://honsgarden.se/s/annas-%C3%A4gg',
    ]);
    expect(xml).toContain('<lastmod>2026-12-03</lastmod>');
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
  });

  it('excludes inactive, unverified, expired, malformed and reserved routes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const rows = [
      active('valid-farm'),
      active('inactive', { is_active: false }),
      { slug: 'no-active-flag' },
      active('expired', { expires_at: '2026-12-05T11:59:59Z' }),
      active('unknown-expiry', { expires_at: 'not-a-date' }),
      ...['agg', 'bergs-agg', 'AGG', '', ' ../app', '../app', 'x/y', 'x?token=secret', 'x#private', 'x%2fmanage', 'https://elsewhere.test', '<unsafe>'].map(slug => active(slug)),
    ];
    expect(sellerLocations(sitemap(rows))).toEqual(['https://honsgarden.se/s/valid-farm']);
    // Runtime TypeScript and the actual build policy must make identical decisions.
    for (const row of rows) expect(typedPolicy(row, now)).toBe(buildPolicy(row, now));
  });

  it('respects robots policy and never restores seller URLs from an unknown fetch', () => {
    expect(sellerLocations(sitemap([active('agdas-agg')], ['/s/']))).toEqual([]);
    expect(sellerLocations(sitemap(null))).toEqual([]);
  });

  it('retains the locality supply gate when adding seller URLs', () => {
    const xml = buildSitemap([], [{ slug: 'hogsby' }, { slug: 'lund' }], [], [], [], [], new Set(['hogsby']), [active('agdas-agg')]);
    expect(xml).toContain('<loc>https://honsgarden.se/salja-agg/hogsby</loc>');
    expect(xml).not.toContain('<loc>https://honsgarden.se/salja-agg/lund</loc>');
    expect(sellerLocations(xml)).toEqual(['https://honsgarden.se/s/agdas-agg']);
  });

  it('fetches all pages of active public listings and preserves listings without a locality', async () => {
    const firstPage = Array.from({ length: 1000 }, (_, i) => active(`farm-${i}`, { location: 'Högsby' }));
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => firstPage })
      .mockResolvedValueOnce({ ok: true, json: async () => [active('no-location', { location: null }), active('off', { is_active: false })] });
    vi.stubGlobal('fetch', fetchMock);
    const rows = await fetchActiveListings();
    expect(rows).toHaveLength(1001);
    expect(rows.at(-1)?.slug).toBe('no-location');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const first = new URL(fetchMock.mock.calls[0][0]);
    const second = new URL(fetchMock.mock.calls[1][0]);
    expect(first.pathname).toBe('/rest/v1/public_egg_sale_listings');
    expect(first.searchParams.get('is_active')).toBe('eq.true');
    expect(first.searchParams.get('select')).not.toMatch(/owner_email|manage_token|submitted_ip/);
    expect(first.searchParams.get('order')).toBe('slug.asc');
    expect(second.searchParams.get('offset')).toBe('1000');
    expect(sellerLocations(sitemap(rows))).toHaveLength(1001);
  });

  it('rejects a failed later page instead of publishing a partial seller list', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => Array.from({ length: 1000 }, (_, i) => active(`farm-${i}`)) })
      .mockResolvedValueOnce({ ok: false, status: 503 }));
    await expect(fetchActiveListings()).rejects.toThrow('503');
  });
});
