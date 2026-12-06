import type { ComponentType, ReactNode } from 'react';
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EggSaleDashboard from '../EggSaleDashboard';
import EggSaleCustomize from '../EggSaleCustomize';
import { useSellerPickupBookings } from '@/hooks/useEggSaleSellerData';

const mock = vi.hoisted(() => ({
  listings: [] as Record<string, unknown>[],
  bookings: {} as Record<string, Record<string, unknown>[]>,
  isError: false,
  refetch: vi.fn(),
  update: vi.fn(),
  toast: vi.fn(),
  read: vi.fn(),
  authId: 'seller',
  missingSnapshot: false,
}));

vi.mock('@/hooks/useEggSaleSellerData', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/hooks/useEggSaleSellerData')>(),
  useSellerListings: () => ({ data: mock.listings, isLoading: false, isError: mock.isError, refetch: mock.refetch }),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'seller' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: (...args: unknown[]) => mock.toast(...args) }));
vi.mock('@/components/PlusFeatureGate', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/egg-sales/PriceTiersEditor', () => ({ default: ({ listing }: { listing: { id: string } }) => <p data-testid="price-listing">{listing.id}</p> }));
vi.mock('@/components/egg-sales/BulkPriceTiersPanel', () => ({ default: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: mock.authId } }, error: null }) },
  rpc: async () => ({ data: { views: 10, unique_visitors: 5 }, error: null }),
  from: (table: string) => {
    const filters: Record<string, unknown> = {};
    let update: unknown;
    let fields = '';
    let start = 0;
    let end: number | undefined;
    let signal: AbortSignal | undefined;
    const query = {
      select: (value: string) => { fields = value; return query; },
      eq: (key: string, value: unknown) => { filters[key] = value; return query; },
      is: (key: string, value: unknown) => { filters[key] = value; return query; },
      order: () => query,
      range: (from: number, to: number) => { start = from; end = to + 1; return query; },
      abortSignal: (value: AbortSignal) => { signal = value; return query; },
      returns: () => query,
      update: (payload: unknown) => { update = payload; return query; },
      single: async () => { mock.update(table, update, filters); return { data: { id: filters.id }, error: null }; },
      then: (resolve: (value: unknown) => unknown) => {
        mock.read({ table, fields, filters, start, signal });
        if (mock.missingSnapshot && fields.includes('eggs_per_pack_snapshot')) {
          return Promise.resolve({ data: null, error: { code: '42703', message: 'column eggs_per_pack_snapshot does not exist' } }).then(resolve);
        }
        const rows = table === 'public_egg_sale_bookings' ? mock.bookings[String(filters.listing_id)] || [] : [];
        return Promise.resolve({ data: rows.slice(start, end), error: null }).then(resolve);
      },
    };
    return query;
  },
} }));

function Location() {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="location">{location.search}</output><button onClick={() => navigate(-1)}>Browser back</button></>;
}

function show(Page: ComponentType, url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const tree = () => <MemoryRouter initialEntries={[url]}><QueryClientProvider client={client}><Location /><Page /></QueryClientProvider></MemoryRouter>;
  const view = render(tree());
  return { refresh: () => view.rerender(tree()) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.isError = false;
  mock.authId = 'seller';
  mock.missingSnapshot = false;
  mock.listings = [
    { id: 'a', user_id: 'seller', title: 'Solbacka', slug: 'solbacka', eggs_per_pack: 12, price_per_pack: 60, theme: { headline: 'Solbackas ägg' }, sections: [] },
    { id: 'b', user_id: 'seller', title: 'Björkbacka', slug: 'bjorkbacka', eggs_per_pack: 6, price_per_pack: 30, theme: { headline: 'Björkbackas ägg' }, sections: [] },
  ];
  mock.bookings = {
    a: [{ id: 'order-a', customer_name: 'Kund A', packs: 1, status: 'reserved', payment_status: 'unpaid', created_at: '2026-12-05T12:00:00Z' }],
    b: [{ id: 'order-b', customer_name: 'Kund B', packs: 2, status: 'reserved', payment_status: 'unpaid', created_at: '2026-12-05T12:00:00Z' }],
  };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('seller page selection', () => {
  it('returns to the same pickup list after opening the matching booking', async () => {
    show(EggSaleDashboard, '/app/egg-sales/dashboard?listing=b&tab=pickups&period=unscheduled');
    expect(screen.getByRole('tab', { name: 'Hämtlista' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Kund B')).toBeVisible();
    expect(screen.queryByText('Kund A')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /öppna bokning.*Kund B/i }));
    const card = await screen.findByRole('group', { name: 'Bokning för Kund B' });
    await waitFor(() => expect(card).toHaveFocus());
    expect(screen.getByTestId('location')).toHaveTextContent('tab=bookings&period=unscheduled&booking=order-b');
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByText('Kund B')).toBeVisible();
    expect(screen.getByTestId('location')).toHaveTextContent('listing=b&tab=pickups&period=unscheduled');
    expect(screen.getByRole('tab', { name: 'Hämtlista' })).toHaveAttribute('aria-selected', 'true');
  });

  it('paginates private pickup rows with a minimal projection on the legacy schema', async () => {
    mock.missingSnapshot = true;
    mock.bookings.b = Array.from({ length: 501 }, (_, i) => ({ id: String(i), status: 'reserved' }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useSellerPickupBookings('b'), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.data).toHaveLength(501));
    const reads = mock.read.mock.calls.map(([read]) => read);
    expect(reads.map(read => read.start)).toEqual([0, 0, 500]);
    expect(reads[0].fields).toContain('eggs_per_pack_snapshot');
    expect(reads[1].fields).not.toContain('eggs_per_pack_snapshot');
    for (const read of reads) {
      expect(read.filters).toMatchObject({ listing_id: 'b', seller_user_id: 'seller', picked_up_at: null });
      expect(read.fields).toContain('egg_sale_pickup_slots(starts_at,ends_at,label)');
      expect(read.fields).not.toMatch(/\*|phone|email|token|customer_message/);
      expect(read.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('stops before reading customer names if the active session has changed', async () => {
    mock.authId = 'different-seller';
    show(EggSaleDashboard, '/app/egg-sales/dashboard?listing=b&tab=pickups');
    expect(await screen.findByRole('alert')).toHaveTextContent('Hämtlistan kunde inte hämtas');
    expect(mock.read).not.toHaveBeenCalled();
  });

  it('opens the requested listing and tab, updates the URL and follows browser history', async () => {
    show(EggSaleDashboard, '/app/egg-sales/dashboard?listing=b&tab=prices&source=overview');
    expect(screen.getByRole('button', { name: 'Björkbacka' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('tab', { name: 'Priser' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('price-listing')).toHaveTextContent('b');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Bokningar' }), { button: 0, ctrlKey: false });
    expect(await screen.findByText('Kund B')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('listing=b&tab=bookings&source=overview');
    fireEvent.click(screen.getByRole('button', { name: 'Browser back' }));
    expect(await screen.findByTestId('price-listing')).toHaveTextContent('b');
    expect(screen.getByRole('tab', { name: 'Priser' })).toHaveAttribute('aria-selected', 'true');
  });

  it('clears selected bookings when the seller changes listing', async () => {
    show(EggSaleDashboard, '/app/egg-sales/dashboard?listing=b');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Välj bokning för Kund B' }));
    expect(screen.getByText('1 valda')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Solbacka' }));
    expect(await screen.findByRole('checkbox', { name: 'Välj bokning för Kund A' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByText('1 valda')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('listing=a&tab=bookings');
  });

  it('preserves the selected listing draft across background refetches and saves that listing', async () => {
    const view = show(EggSaleCustomize, '/app/egg-sales/anpassa?listing=b&source=overview');
    const headline = await screen.findByLabelText('Egen rubrik (valfritt)');
    expect(headline).toHaveValue('Björkbackas ägg');
    fireEvent.change(headline, { target: { value: 'Mitt pågående utkast' } });
    mock.listings = mock.listings.map(listing => ({ ...listing, theme: { headline: 'Uppdatering från servern' } }));
    mock.isError = true;
    view.refresh();
    expect(screen.getByLabelText('Egen rubrik (valfritt)')).toHaveValue('Mitt pågående utkast');
    expect(screen.getByRole('alert')).toHaveTextContent('Dina ändringar finns kvar');
    fireEvent.click(screen.getByRole('button', { name: 'Spara' }));
    await waitFor(() => expect(mock.update).toHaveBeenCalledWith('public_egg_sale_listings', expect.objectContaining({ theme: expect.objectContaining({ headline: 'Mitt pågående utkast' }) }), { id: 'b', user_id: 'seller' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Solbacka' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Solbacka' }));
    expect(screen.getByTestId('location')).toHaveTextContent('listing=a&source=overview');
    expect(screen.getByLabelText('Egen rubrik (valfritt)')).toHaveValue('Uppdatering från servern');
  });

  it.each([['dashboard', EggSaleDashboard], ['customize', EggSaleCustomize]] as const)('shows a real loading error in %s instead of an empty shop', (_name, page) => {
    mock.isError = true;
    mock.listings = [];
    show(page, '/app/egg-sales?listing=b');
    expect(screen.getByRole('alert')).toHaveTextContent('Säljsidorna kunde inte hämtas');
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(mock.refetch).toHaveBeenCalledOnce();
    expect(screen.queryByText('Du har ingen säljsida ännu.')).not.toBeInTheDocument();
  });

  it('counts orders after Swedish midnight on the new calendar day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T23:30:00Z'));
    mock.bookings.a = [{ ...mock.bookings.a[0], created_at: '2026-12-05T23:10:00Z' }];
    show(EggSaleDashboard, '/app/egg-sales/dashboard?listing=a&tab=stats');
    expect(await screen.findByTitle('2026-12-06: 1')).toBeInTheDocument();
    expect(screen.getByTitle('2026-12-05: 0')).toBeInTheDocument();
  });
});
