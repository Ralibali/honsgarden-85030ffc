import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PriceTiersEditor from '../PriceTiersEditor';
import BulkPriceTiersPanel from '../BulkPriceTiersPanel';

type Listing = { id: string; slug: string; title: string; price_per_pack: number; price_tiers: { min_qty: number; max_qty: number | null; price_per_pack: number }[] };
const mock = vi.hoisted(() => ({ listings: [] as Listing[], update: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useEggFeedCost', () => ({ useEggFeedCost: () => ({ status: 'unavailable', estimate: null, retry: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: () => ({ update: (payload: Pick<Listing, 'price_tiers'>) => {
    const save = async (ids: string[]) => {
      mock.update(ids, payload);
      mock.listings = mock.listings.map(listing => ids.includes(listing.id) ? { ...listing, ...payload } : listing);
      return { error: null };
    };
    return { eq: (_key: string, id: string) => save([id]), in: (_key: string, ids: string[]) => save(ids) };
  } }),
} }));

const keys = {
  seller: ['agda-pro-listings', 'seller-id'],
  legacy: ['dashboard-listings'],
  public: ['public-egg-sale-listing-v3', 'solbacka'],
};
function CachedPrice({ source }: { source: keyof typeof keys }) {
  const { data = [] } = useQuery({ queryKey: keys[source], queryFn: async () => structuredClone(mock.listings), staleTime: Infinity });
  return <output data-testid={source}>{data[0]?.price_tiers[0]?.price_per_pack}</output>;
}
function show(bulk: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  for (const key of Object.values(keys)) client.setQueryData(key, structuredClone(mock.listings));
  return render(<QueryClientProvider client={client}>
    <CachedPrice source="seller" /><CachedPrice source="legacy" /><CachedPrice source="public" />
    {bulk ? <BulkPriceTiersPanel listings={mock.listings} /> : <PriceTiersEditor listing={mock.listings[0]} />}
  </QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  mock.listings = [{ id: 'listing-id', slug: 'solbacka', title: 'Solbacka', price_per_pack: 60, price_tiers: [{ min_qty: 1, max_qty: null, price_per_pack: 60 }] }];
});
afterEach(cleanup);

describe('saved price tiers refresh active listing consumers', () => {
  it.each(['single', 'bulk', 'csv'] as const)('refreshes the account-scoped, public and legacy caches after %s save', async method => {
    const view = show(method !== 'single');
    if (method === 'single') {
      fireEvent.change(screen.getByDisplayValue('60'), { target: { value: '55' } });
      fireEvent.click(screen.getByRole('button', { name: 'Spara prissteg' }));
    } else if (method === 'bulk') {
      fireEvent.click(screen.getByRole('button', { name: 'Markera alla' }));
      fireEvent.change(screen.getAllByRole('textbox')[2], { target: { value: '55' } });
      fireEvent.click(screen.getByRole('button', { name: 'Tillämpa mall på valda' }));
    } else {
      const file = new File(['slug,title,min_qty,max_qty,price_per_pack\nsolbacka,Solbacka,1,,55'], 'prices.csv', { type: 'text/csv' });
      fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    }
    await waitFor(() => {
      expect(mock.update).toHaveBeenCalledOnce();
      expect(screen.getByTestId('seller')).toHaveTextContent(/^55$/);
      expect(screen.getByTestId('public')).toHaveTextContent(/^55$/);
      expect(screen.getByTestId('legacy')).toHaveTextContent(/^55$/);
    });
  });
});
