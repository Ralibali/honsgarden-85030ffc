import { fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ArticleProductLinks from './ArticleProductLinks';
import { ARTICLE_RESOURCES, articleProducts, injectArticleGuideLinks } from '@/lib/articleResources.mjs';
import { consolidatedBlogTarget } from '@/data/blogConsolidation.mjs';
import type { SmartAffiliateProduct } from '@/lib/smartAffiliate';

const { auth, track } = vi.hoisted(() => ({ auth: vi.fn(), track: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: auth }));
vi.mock('@/lib/affiliateTracking', () => ({ trackAffiliateClick: track }));
const feeder: SmartAffiliateProduct = {
  id: 'feeder', externalId: '9061297', advertiser: 'p-lindberg', name: 'Foderautomat - 6 kg',
  price: '110 kr', imageUrl: 'https://example.com/image.jpg', keywords: [], category: 'foder', inStock: true, source: 'database',
  trackingUrl: 'https://do.p-lindberg.se/t/t?a=1954027468&as=2056181186&cupa_sku=9061297',
};
const slug = 'foderautomat-hons-valj-ratt';

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockReturnValue({ loading: false, premiumResolved: true, user: null });
});

describe('curated article product links', () => {
  it('uses the exact live feed URL with disclosure, fresh price and merchant price-check copy', () => {
    render(<ArticleProductLinks slug={slug} catalog={[feeder]} />);
    expect(screen.getByRole('complementary', { name: 'Annons' })).toBeVisible();
    const link = screen.getByRole('link', { name: 'Foderautomat - 6 kg hos P. Lindberg' });
    expect(link.getAttribute('href')).toBe(feeder.trackingUrl);
    expect(link.getAttribute('rel')).toBe('sponsored noopener noreferrer');
    expect(screen.getByText(/Se aktuellt pris, lagerstatus och frakt/)).toBeVisible();
    expect(screen.getByText(/Pris 110 kr/)).toBeVisible();
  });

  it('leaves out the price when the feed snapshot is too old', () => {
    render(<ArticleProductLinks slug={slug} catalog={[{ ...feeder, price: '' }]} />);
    expect(screen.getByRole('link')).toBeVisible();
    expect(screen.queryByText(/Pris \d/)).not.toBeInTheDocument();
  });

  it('passes completed activations to the consent-guarded tracker once, excluding menus and presses', () => {
    render(<ArticleProductLinks slug={slug} catalog={[feeder]} />);
    const link = screen.getByRole('link');
    fireEvent.mouseDown(link, { button: 0 });
    fireEvent.contextMenu(link);
    expect(track).not.toHaveBeenCalled();
    fireEvent.click(link, { button: 0 });
    expect(track).toHaveBeenCalledTimes(1);
    fireEvent(link, new MouseEvent('auxclick', { button: 1, bubbles: true }));
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith(expect.objectContaining({ product_id: feeder.id, slug, advertiser: 'p-lindberg' }));
  });

  it.each([
    { loading: true, premiumResolved: false, user: null },
    { loading: false, premiumResolved: false, user: { is_premium: false } },
    { loading: false, premiumResolved: true, user: { is_premium: true } },
  ])('does not expose ad HTML while auth is unresolved or for Plus', state => {
    auth.mockReturnValue(state);
    expect(renderToString(<ArticleProductLinks slug={slug} catalog={[feeder]} />)).toBe('');
  });

  it.each([
    { inStock: false }, { source: 'static' }, { externalId: 'other' }, { advertiser: 'wexthuset' },
    { trackingUrl: 'https://do.p-lindberg.se/t/t?as=999' },
    { trackingUrl: 'https://do.p-lindberg.se.evil.example/t/t?as=2056181186' },
    { trackingUrl: 'javascript:alert(1)' },
  ])('omits unavailable, unapproved or mismatched products instead of substituting', change => {
    expect(articleProducts(slug, [{ ...feeder, ...change }])).toEqual([]);
  });

  it('shows no stale fallback when the catalog is empty or an article is unconfigured', () => {
    expect(renderToString(<ArticleProductLinks slug={slug} catalog={[]} />)).toBe('');
    expect(articleProducts('kvalster-hons', [feeder])).toEqual([]);
    expect(articleProducts('__proto__', [feeder])).toEqual([]);
  });

  it('targets 20 canonical articles and keeps medical-treatment articles outside placements', () => {
    expect(Object.keys(ARTICLE_RESOURCES)).toHaveLength(20);
    for (const article of Object.keys(ARTICLE_RESOURCES)) {
      const resources = ARTICLE_RESOURCES[article];
      expect(consolidatedBlogTarget(article)).toBeNull();
      expect(resources.products.length).toBeLessThanOrEqual(4);
      expect(resources.guides.some(guide => guide.slug === article)).toBe(false);
      for (const guide of resources.guides) expect(consolidatedBlogTarget(guide.slug)).toBeNull();
    }
    expect(ARTICLE_RESOURCES).not.toHaveProperty('kravproblem-hos-hons');
    expect(ARTICLE_RESOURCES).not.toHaveProperty('kvalster-hons');
  });
});

describe('shared editorial guide links', () => {
  const posts = [{ slug: 'foder-till-hons-guide' }, { slug: 'vattenautomat-hons' }];
  it('links the feeding guide to the published shell and grit guide only once', () => {
    const source = 'foder-till-hons-guide';
    const target = 'snackskal-och-grit-hons';
    const published = [{ slug: target }, { slug: 'foderautomat-hons-valj-ratt' }, { slug: 'foderforvaring-hons-jamfor-behallare' }];
    const html = '<p>Om foder</p><h2>Källor</h2>';
    const link = '<a href="/blogg/snackskal-och-grit-hons">Skillnaden mellan snäckskal och grit</a>';
    const output = injectArticleGuideLinks(html, source, published);
    expect(output).toContain(link);
    expect(output.indexOf(link)).toBeLessThan(output.indexOf('<h2>Källor'));
    for (const { slug: destination } of published) {
      expect(output.split(`href="/blogg/${destination}"`)).toHaveLength(2);
    }
    expect(injectArticleGuideLinks(html, source, published.slice(1))).not.toContain(target);
    expect(injectArticleGuideLinks(output, source, published)).toBe(output);
    expect(injectArticleGuideLinks(link, source, [{ slug: target }])).toBe(link);
  });

  it('adds published resources before sources and escapes text through the shared renderer', () => {
    const output = injectArticleGuideLinks('<p>Jämför ätplatser.</p><h2>Källor</h2><p>Källista</p>', slug, posts);
    expect(output).toContain('href="/blogg/foder-till-hons-guide"');
    expect(output).toContain('href="/blogg/vattenautomat-hons"');
    expect(output.indexOf('data-article-guide-links')).toBeLessThan(output.indexOf('<h2>Källor'));
    expect(output).not.toContain('sponsored');
  });

  it('does not duplicate existing links or its own block, and omits unpublished targets', () => {
    const html = '<p><a href="https://honsgarden.se/blogg/foder-till-hons-guide#mat">Foder</a></p>';
    const output = injectArticleGuideLinks(html, slug, posts);
    expect(output.match(/foder-till-hons-guide/g)).toHaveLength(1);
    expect(injectArticleGuideLinks(output, slug, posts)).toBe(output);
    expect(injectArticleGuideLinks('<p>Text</p>', slug, [])).toBe('<p>Text</p>');
  });
});
