import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SmartAffiliateProduct } from '@/lib/smartAffiliate';

const catalog: SmartAffiliateProduct[] = [
  {
    id: 'p-vatten',
    advertiser: 'p-lindberg',
    advertiserName: 'P-Lindberg',
    name: 'Vattenautomat för höns - 1,5 liter',
    price: '149 kr',
    imageUrl: '/vattenautomat.jpg',
    trackingUrl: 'https://do.p-lindberg.se/t/t?a=1954027467&as=2056181186&t=2&tk=1&url=https%3A%2F%2Fwww.p-lindberg.se%2F',
    keywords: ['vattenautomat', 'vatten', 'dricka'],
    category: 'vatten',
    inStock: true,
  },
];

vi.mock('@/hooks/useSmartAffiliateCatalog', () => ({ useSmartAffiliateCatalog: () => catalog }));
vi.mock('@/hooks/useAffiliateArticleProfile', () => ({
  useAffiliateArticleProfile: () => ({
    views30d: 0, uniqueVisitors30d: 0, rank30d: null, articleCount: 0, percentile: 0, tier: 'normal', maxBlocks: 2,
  }),
}));
vi.mock('@/lib/affiliateTracking', () => ({
  trackAffiliateClick: vi.fn(),
  trackAffiliateImpression: vi.fn(),
}));

import { AffiliateProductBox } from '@/components/AffiliateProductBox';

const words = (text: string, count: number) => Array.from({ length: count }, () => text).join(' ');

const articleHtml = `
  <h2>Vatten varje dag</h2>
  <p>${words('Hönsen behöver färskt vatten och en vattenautomat gör det lätt att dricka rent.', 6)}</p>
  <p>${words('Byt vattnet och rengör automaten ofta.', 4)}</p>
  <h2>Foder</h2>
  <p>${words('Ge foder morgon och kväll.', 8)}</p>
  <h2>Sammanfattning</h2>
  <p>Kort sammanfattning.</p>
`;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('AffiliateProductBox i bloggartikeln', () => {
  it('lägger ett märkt produktkort med spårad länk i avsnittet som matchar', async () => {
    render(
      <main>
        <article>
          <div className="prose-custom" dangerouslySetInnerHTML={{ __html: articleHtml }} />
          <AffiliateProductBox slug="vattenautomat-hons" title="Vattenautomat till höns" content={articleHtml} />
        </article>
      </main>,
    );

    await waitFor(() => expect(screen.getByLabelText('Produktförslag: Vattenautomat för höns - 1,5 liter')).toBeTruthy());
    const card = screen.getByLabelText('Produktförslag: Vattenautomat för höns - 1,5 liter');
    expect(card.closest('[data-smart-affiliate-slot]')).toBeTruthy();
    expect(card.closest('.prose-custom')).toBeTruthy();
    expect(card.textContent).toContain('Affiliatelänk');

    const link = card.querySelector('a');
    expect(link?.getAttribute('href')).toContain('do.p-lindberg.se/t/t?a=');
    expect(link?.getAttribute('rel')).toContain('sponsored');
  });

  it('visar inget när katalogen saknar matchande produkter', async () => {
    const otherHtml = `<h2>Ruvning</h2><p>${words('Hönan ruvar i tre veckor och vill vara ifred.', 6)}</p>`;
    render(
      <main>
        <article>
          <div className="prose-custom" dangerouslySetInnerHTML={{ __html: otherHtml }} />
          <AffiliateProductBox slug="ruvning" title="Ruvning" content={otherHtml} />
        </article>
      </main>,
    );
    await waitFor(() => expect(document.querySelector('[data-smart-affiliate-slot]')).toBeNull());
  });
});
