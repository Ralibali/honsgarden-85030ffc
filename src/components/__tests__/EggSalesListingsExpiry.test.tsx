import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EggSalesListingsBrowser from '@/components/EggSalesListingsBrowser';
import type { SellerListing } from '@/lib/eggSalesSeller';

const mock = vi.hoisted(() => ({ listings: [] as SellerListing[], user: 'owner', updates: vi.fn(), toast: vi.fn(), share: vi.fn(), error: null as null | { message: string } }));
vi.mock('@/hooks/useEggSaleSellerData', () => ({
  useSellerListings: () => ({ data: mock.listings, isSuccess: true, isPending: false }),
  useSellerBookings: () => ({ data: [], isSuccess: true }),
  useSellerBasket: () => ({ data: null, isSuccess: true }),
}));
vi.mock('@/components/CreateEggSaleListingDialog', () => ({ default: () => <button>Redigera</button> }));
vi.mock('@/hooks/use-toast', () => ({ toast: mock.toast }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: mock.user } }, error: null }) },
  from: () => {
    const filters: Record<string, unknown> = {};
    let patch: unknown;
    const query = {
      update: (value: unknown) => { patch = value; return query; },
      eq: (key: string, value: unknown) => { filters[key] = value; return query; },
      select: () => query,
      single: async () => { mock.updates(patch, filters); return { data: { id: 'expired' }, error: mock.error }; },
    };
    return query;
  },
} }));
const now = Date.parse('2026-12-05T12:00:00Z');
const listing = (patch: Partial<SellerListing> = {}) => ({ id: 'expired', user_id: 'owner', title: 'Gårdsägg', slug: 'gardsagg', listing_kind: 'simple', is_active: true, expires_at: '2026-12-05T11:00:00Z', eggs_per_pack: 12, packs_available: 8, price_per_pack: 60, ...patch }) as SellerListing;
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidation = vi.spyOn(client, 'invalidateQueries');
  render(<QueryClientProvider client={client}><EggSalesListingsBrowser onShare={mock.share} /></QueryClientProvider>);
  fireEvent.click(screen.getByText('Hantera säljsida'));
  return invalidation;
}
beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(now);
  mock.user = 'owner'; mock.error = null; mock.listings = [listing()];
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('expired seller pages', () => {
  it('blocks sharing and renews only the owned simple listing for exactly 60 days', async () => {
    const invalidate = show();
    expect(screen.getAllByText('Utgången')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Dela' })).toBeDisabled();
    const renew = screen.getByRole('button', { name: 'Förnya 60 dagar' });
    fireEvent.click(renew); fireEvent.click(renew);
    await waitFor(() => expect(mock.updates).toHaveBeenCalledOnce());
    expect(mock.updates).toHaveBeenCalledWith({ expires_at: '2027-02-03T12:00:00.000Z', is_active: true }, { listing_kind: 'simple', id: 'expired', user_id: 'owner' });
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['public-egg-sale-listing-v3', 'gardsagg'] }));
    expect(mock.share).not.toHaveBeenCalled();
  });
  it('checks the current account before sending a renewal', async () => {
    mock.user = 'other-owner'; show();
    fireEvent.click(screen.getByRole('button', { name: 'Förnya 60 dagar' }));
    await waitFor(() => expect(mock.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte uppdatera säljsidan' })));
    expect(mock.updates).not.toHaveBeenCalled();
  });
  it('does not silently enable or renew expired full listings', () => {
    mock.listings = [listing({ listing_kind: 'full', is_active: false })]; show();
    expect(screen.getByRole('button', { name: 'Dela' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Förnya 60 dagar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aktivera' })).not.toBeInTheDocument();
    expect(mock.updates).not.toHaveBeenCalled();
  });
  it('does not claim renewal succeeded when persistence fails', async () => {
    mock.error = { message: 'Network failed' }; show();
    fireEvent.click(screen.getByRole('button', { name: 'Förnya 60 dagar' }));
    await waitFor(() => expect(mock.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte uppdatera säljsidan' })));
    expect(mock.toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Säljsidan är förnyad i 60 dagar' }));
    expect(screen.getByRole('button', { name: 'Dela' })).toBeDisabled();
  });
});
