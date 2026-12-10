import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GuideArticle from '../GuideArticle';

const { auth, catalog } = vi.hoisted(() => ({ auth: vi.fn(), catalog: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useSmartAffiliateCatalog', () => ({ useSmartAffiliateCatalog: catalog }));
vi.mock('@/components/affiliate/RecommendedProducts', () => ({ default: () => null }));
vi.mock('@/components/LandingNavbar', () => ({ default: () => null }));
vi.mock('@/components/LandingFooter', () => ({ default: () => null }));
vi.mock('@/components/BlogComments', () => ({ default: () => null }));
vi.mock('@/components/blog/ArticleCta', () => ({ default: () => <a href="/auth">Kom igång gratis</a> }));
vi.mock('@/components/blog/DigitalGuideCard', () => ({ default: () => null }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === 'blog-post'
      ? {
          id: 'editorial-fixture',
          slug: queryKey[1],
          title: 'Vattenautomat till höns',
          content: '<p>Jämför volymen med din egen vattenmätning.</p>',
          category: 'utrustning',
          author_name: 'Hönsgården',
          published_at: '2026-03-01T10:00:00Z',
          updated_at: '2026-12-07T10:00:00Z',
          tags: [],
        }
      : [],
  }),
}));

function routerAt(slug: string) {
  return (
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }} initialEntries={[`/blogg/${slug}`]}>
      <Routes>
        <Route path="/blogg/:slug" element={<GuideArticle />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('reviewed affiliate placement on the blog route', () => {
  beforeEach(() => {
    auth.mockReturnValue({ loading: false, premiumResolved: true, isAuthenticated: false, user: null });
    catalog.mockReturnValue([{
      id: 'water', externalId: '9065351', advertiser: 'p-lindberg', name: 'Vattenbehållare - 5 liter',
      source: 'database', inStock: true, keywords: [], category: 'vatten', price: '',
      trackingUrl: 'https://do.p-lindberg.se/t/t?a=1954027468&as=2056181186&cupa_sku=9065351',
    }]);
  });

  it('places a single disclosed offer after the guide, not in the hero or sign-up CTA', async () => {
    render(routerAt('vattenautomat-hons'));
    const article = await screen.findByRole('article');
    const articleBody = screen.getByText('Jämför volymen med din egen vattenmätning.');
    const ad = within(article).getByRole('complementary', { name: 'Annons' });
    expect(articleBody.compareDocumentPosition(ad) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ad.closest('header')).toBeNull();
    expect(ad.closest('#guide-article-content')).toBeNull(); // no prose click telemetry
    expect(within(ad).getAllByRole('link')).toHaveLength(1);
    expect(within(ad).queryByText('Kom igång gratis')).not.toBeInTheDocument();
  });

  it('keeps the guide visible without the offer while resolving Plus, and for Plus readers', () => {
    const route = () => routerAt('vattenautomat-hons');
    auth.mockReturnValue({ loading: false, premiumResolved: false, isAuthenticated: true, user: { is_premium: false } });
    const { rerender } = render(route());
    expect(screen.getByText('Jämför volymen med din egen vattenmätning.')).toBeVisible();
    expect(screen.queryByRole('complementary', { name: 'Annons' })).not.toBeInTheDocument();

    auth.mockReturnValue({ loading: false, premiumResolved: true, isAuthenticated: true, user: { is_premium: true } });
    rerender(route());
    expect(screen.getByRole('heading', { name: 'Vattenautomat till höns', level: 1 })).toBeVisible();
    expect(screen.queryByRole('complementary', { name: 'Annons' })).not.toBeInTheDocument();
  });

  it('does not place a product on other article routes', () => {
    render(routerAt('annan-guide'));
    expect(screen.getByRole('article')).toBeVisible();
    expect(screen.queryByRole('complementary', { name: 'Annons' })).not.toBeInTheDocument();
  });

  it('removes the curated ad when its products disappear from the live catalog', () => {
    catalog.mockReturnValue([]);
    render(routerAt('vattenautomat-hons'));
    expect(screen.getByRole('article')).toBeVisible();
    expect(screen.queryByRole('complementary', { name: 'Annons' })).not.toBeInTheDocument();
  });
});
