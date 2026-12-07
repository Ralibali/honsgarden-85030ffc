import { fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReviewedProductAd from './ReviewedProductAd';

const { auth, trackAffiliateClick } = vi.hoisted(() => ({
  auth: vi.fn(),
  trackAffiliateClick: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: auth }));
vi.mock('@/lib/affiliateTracking', () => ({ trackAffiliateClick }));

const waterGuide = 'vattenautomat-hons';
const knownProducts = [
  [waterGuide, /vattenbehållaren på 5 liter/i, 'www.p-lindberg.se/vattenbehaallare-5-liter-9065351/'],
  ['foderautomat-hons-valj-ratt', /foderautomaten på 6 kg/i, 'www.p-lindberg.se/foderautomat-6-kg-9061297/'],
  ['klacka-agg', /willabs värmetak 25 × 25 cm/i, 'www.p-lindberg.se/willab-vaermetak-25x25-cm-9075046/'],
  ['automatisk-honslucka-jamforelse', /kerbls kompletta automatiska hönslucka/i, 'www.bonden.se/luckoeppnare/72195-honslucka-automatisk-komplett-till-honshus-kerbl-7389512094121.html'],
] as const;

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockReturnValue({ loading: false, premiumResolved: true, user: null });
});

describe('reviewed blog affiliate placements', () => {
  it.each(knownProducts)('links to the verified product on %s and discloses commission', (slug, label, destination) => {
    render(<ReviewedProductAd slug={slug} />);
    expect(screen.getByRole('complementary', { name: 'Annons' })).toBeVisible();
    const isBonden = slug === 'automatisk-honslucka-jamforelse';
    expect(screen.getByText(isBonden ? 'Annons · Bonden' : 'Annons · P. Lindberg')).toBeVisible();
    expect(screen.getByText(/kan få provision/)).toBeVisible();
    const link = screen.getByRole('link', { name: label });
    const href = link.getAttribute('href')!;
    const tracking = new URL(href);
    expect(tracking.hostname).toBe(isBonden ? 'pin.bonden.se' : 'do.p-lindberg.se');
    expect(tracking.searchParams.get('a')).toBe(isBonden ? '1960530620' : '1954027467');
    expect(tracking.searchParams.get('as')).toBe('2056181186');
    expect(tracking.searchParams.get('url')).toBe(destination);
    expect(link.getAttribute('rel')?.split(' ')).toContain('sponsored');
    fireEvent.click(link, { detail: 0 });
    expect(trackAffiliateClick).toHaveBeenCalledOnce();
    expect(trackAffiliateClick).toHaveBeenCalledWith(
      expect.objectContaining({ slug, href, advertiser: isBonden ? 'bonden' : 'p-lindberg', source: 'product_box' }),
    );
  });

  it('allows authenticated free members', () => {
    auth.mockReturnValue({ loading: false, premiumResolved: true, user: { is_premium: false } });
    render(<ReviewedProductAd slug={waterGuide} />);
    expect(screen.getByRole('link', { name: /vattenbehållaren/ })).toBeVisible();
  });

  it('shows no HTML or client-side flash while resolving auth or Plus', () => {
    auth.mockReturnValue({ loading: true, premiumResolved: true, user: null });
    expect(renderToString(<ReviewedProductAd slug={waterGuide} />)).toBe('');
    const { rerender } = render(<ReviewedProductAd slug={waterGuide} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    auth.mockReturnValue({ loading: false, premiumResolved: false, user: { is_premium: false } });
    rerender(<ReviewedProductAd slug={waterGuide} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    auth.mockReturnValue({ loading: false, premiumResolved: true, user: { is_premium: true } });
    rerender(<ReviewedProductAd slug={waterGuide} />);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it.each(['bygga-honshus', 'honsvakt-checklista-overlamning', '__proto__'])(
    'does not insert an ad on an unreviewed route (%s)',
    (slug) => {
      render(<ReviewedProductAd slug={slug} />);
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    },
  );
});
