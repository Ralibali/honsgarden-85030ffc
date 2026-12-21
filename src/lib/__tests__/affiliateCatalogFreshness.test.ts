import { afterEach, describe, expect, it, vi } from 'vitest';
import { FALLBACK_AFFILIATE_CATALOG, advertiserFromTrackingUrl, mapDatabaseProduct, mergeCatalog } from '@/lib/affiliateCatalog';

const now = new Date('2026-12-10T10:00:00Z');
const row = {
  id: 'database-id', external_id: '9063894', name: 'Vattenkopp', is_active: true, in_stock: true,
  image_url: 'https://merchant.example/image.jpg', price: '175 kr', price_original: 200,
  affiliate_url: 'https://do.p-lindberg.se/t/t?a=1954027468&as=2056181186&cupa_sku=9063894',
  last_scraped_at: '2026-12-10T09:00:00Z', affiliate_advertisers: null,
};

afterEach(() => vi.useRealTimers());

describe('authoritative affiliate catalog', () => {
  it('does not reintroduce a removed or sold-out static product', () => {
    expect(FALLBACK_AFFILIATE_CATALOG.some((p) => p.externalId === row.external_id)).toBe(true);
    expect(mergeCatalog([])).toEqual([]);
    const soldOut = mapDatabaseProduct({ ...row, in_stock: false })!;
    expect(mergeCatalog([soldOut])).toEqual([]);
    expect(mergeCatalog([mapDatabaseProduct({ ...row, is_active: false })!])).toEqual([]);
  });

  it('uses the live price/link while retaining curated keyword help', () => {
    vi.useFakeTimers().setSystemTime(now);
    const live = mapDatabaseProduct(row)!;
    const merged = mergeCatalog([live]);
    expect(merged).toHaveLength(1);
    expect(merged[0].price).toBe('175 kr');
    expect(merged[0].trackingUrl).toBe(row.affiliate_url);
    expect(merged[0].advertiser).toBe('p-lindberg');
  });

  it.each([undefined, 'not-a-date', '2026-12-01T10:00:00Z', '2027-01-01T10:00:00Z'])('hides an unverified price timestamp %s', (last_scraped_at) => {
    vi.useFakeTimers().setSystemTime(now);
    const mapped = mapDatabaseProduct({ ...row, last_scraped_at })!;
    expect(mapped.price).toBe('');
    expect(mapped.priceOriginal).toBeNull();
    expect(mergeCatalog([mapped])[0].price).toBe('');
  });

  it('does not present a direct URL as a working affiliate link', () => {
    expect(mapDatabaseProduct({ ...row, affiliate_url: null, product_url: 'https://merchant.example/product' })).toBeNull();
    expect(mapDatabaseProduct({ ...row, affiliate_url: 'javascript:alert(1)' })).toBeNull();
    expect(mapDatabaseProduct({ ...row, image_url: 'javascript:alert(1)' })).toBeNull();
  });

  it('blocks unapproved Wexthuset products and lookalike network domains', () => {
    expect(mapDatabaseProduct({ ...row, affiliate_url: 'https://go.wexthuset.com/t/t?a=1577762835' })).toBeNull();
    expect(advertiserFromTrackingUrl('https://fakeaddrevenue.io/t?a=984666')).toBeNull();
    expect(advertiserFromTrackingUrl('https://fakeawin1.com/cread.php?awinmid=123')).toBeNull();
  });
});
