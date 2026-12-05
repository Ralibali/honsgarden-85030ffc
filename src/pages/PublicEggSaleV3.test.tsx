import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEggSaleV3 from './PublicEggSaleV3';

const mocks = vi.hoisted(() => ({
  listing: {} as Record<string, unknown>, slots: [] as Record<string, unknown>[],
  loadListing: vi.fn(), createOrder: vi.fn(), insert: vi.fn(), rpc: vi.fn(), seo: vi.fn(), event: vi.fn(), notify: vi.fn(),
}));
vi.mock('@/lib/eggSalePricing', async importOriginal => ({ ...await importOriginal<typeof import('@/lib/eggSalePricing')>(), atomicEggOrdersEnabled: true }));
vi.mock('@/lib/analytics', () => ({ trackEvent: (...args: unknown[]) => mocks.event(...args) }));
vi.mock('@/hooks/useSeo', () => ({ useSeo: (...args: unknown[]) => mocks.seo(...args) }));
vi.mock('@/components/marketing/EggAlertSignup', () => ({ default: () => null }));
vi.mock('@/components/egg-sales/SwishQR', () => ({ default: ({ value }: { value: string }) => <output data-testid="swish-payload">{decodeURIComponent(value.split('data=')[1])}</output> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  from: (table: string) => {
    const query = {
      select: () => query, eq: () => query, order: () => query, gte: () => query, limit: () => query,
      maybeSingle: () => mocks.loadListing(),
      insert: (payload: unknown) => mocks.insert(table, payload),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: table === 'egg_sale_pickup_slots' ? mocks.slots : [], error: null }).then(resolve),
    };
    return query;
  },
  rpc: (...args: unknown[]) => mocks.rpc(...args),
  channel: () => { const channel = { on: () => channel, subscribe: () => channel }; return channel; },
  removeChannel: vi.fn(), functions: { invoke: (...args: unknown[]) => mocks.notify(...args) },
} }));

function renderSale() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const result = render(<MemoryRouter initialEntries={['/s/solbacka']}><QueryClientProvider client={client}><Routes><Route path="/s/:slug" element={<PublicEggSaleV3 />} /></Routes></QueryClientProvider></MemoryRouter>);
  return { ...result, client };
}
async function fillBooking() {
  await screen.findByRole('heading', { name: 'Solbacka ägg', level: 1 });
  fireEvent.change(screen.getByLabelText('Ditt namn'), { target: { value: 'Köparen' } });
  fireEvent.change(screen.getByLabelText('Telefonnummer'), { target: { value: '0701234567' } });
  fireEvent.change(screen.getByLabelText('E-post för bekräftelse'), { target: { value: 'kund@example.test' } });
}
function bookingForm() { return screen.getByRole('button', { name: 'Skicka bokningsförfrågan' }).closest('form')!; }
function confirmed(request: { p_packs: number; p_expected_total: number }) {
  return { data: { id: 'booking-id', reference: 'ABC12345', token: 'private-token', packs: request.p_packs, eggs_per_pack: 12, total_price_sek: request.p_expected_total }, error: null };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listing = { id: 'listing-id', user_id: 'seller-id', slug: 'solbacka', title: 'Solbacka ägg', description: 'Ägg från vår hönsgård.', packs_available: 8, eggs_per_pack: 12, price_per_pack: 60.5, p12_price: 60, location: 'Berg', pickup_info: 'Efter överenskommelse', contact_info: 'Fråga säljaren', swish_number: '0707654321', swish_name: 'Säljaren', swish_message: 'Ägg', is_active: true, sold_out_manually: false, theme: {}, price_tiers: [] };
  mocks.slots = [];
  mocks.loadListing.mockImplementation(async () => ({ data: mocks.listing, error: null }));
  mocks.createOrder.mockImplementation(async request => confirmed(request));
  mocks.insert.mockResolvedValue({ error: null });
  mocks.notify.mockResolvedValue({ error: null });
  mocks.rpc.mockImplementation(async (name, args) => {
    if (name === 'create_egg_order') return mocks.createOrder(args);
    if (name === 'basket_listing_packs') return { data: mocks.listing.packs_available, error: null };
    if (name === 'get_public_egg_sale_social_proof') return { data: { bookings_today: 0, last_booked_at: null }, error: null };
    if (name === 'is_verified_egg_seller') return { data: false, error: null };
    return { data: 0, error: null };
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('public egg sale booking', () => {
  it.each(['2000-01-01T00:00:00Z', 'invalid-date'])('keeps an active but expired listing unavailable and unindexed: %s', expires => {
    mocks.listing.expires_at = expires;
    renderSale();
    return screen.findByRole('heading', { name: 'Säljsidan har gått ut' }).then(() => {
      expect(screen.queryByRole('button', { name: 'Skicka bokningsförfrågan' })).not.toBeInTheDocument();
      expect(mocks.seo.mock.calls.at(-1)![0]).toMatchObject({ noindex: true, jsonLd: undefined });
      expect(mocks.createOrder).not.toHaveBeenCalled();
    });
  });

  it('rechecks expiry at submission if the page was opened before its deadline', async () => {
    const starts = Date.now();
    mocks.listing.expires_at = new Date(starts + 60_000).toISOString();
    renderSale();
    await fillBooking();
    vi.spyOn(Date, 'now').mockReturnValue(starts + 60_001);
    fireEvent.submit(bookingForm());
    await screen.findByRole('heading', { name: 'Säljsidan har gått ut' });
    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.event).not.toHaveBeenCalled();
  });

  it('keeps an accepted receipt available after the listing expires without allowing another booking', async () => {
    const starts = Date.now();
    mocks.listing.expires_at = new Date(starts + 60_000).toISOString();
    renderSale();
    await fillBooking();
    fireEvent.submit(bookingForm());
    await screen.findByRole('heading', { name: 'Bokningsförfrågan skickad' });
    vi.spyOn(Date, 'now').mockReturnValue(starts + 60_001);
    fireEvent.click(screen.getByText('Betalning med Swish'));
    fireEvent.click(screen.getByRole('button', { name: 'Visa Swish-kod' }));
    expect(screen.getByRole('link', { name: 'Öppna min beställning' })).toBeInTheDocument();
    expect(mocks.seo.mock.calls.at(-1)![0]).toMatchObject({ noindex: true, jsonLd: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Boka fler ägg' }));
    expect(await screen.findByRole('heading', { name: 'Säljsidan har gått ut' })).toBeInTheDocument();
    expect(mocks.createOrder).toHaveBeenCalledTimes(1);
  });

  it('uses the single-carton tier price in both metadata and the visible offer', async () => {
    mocks.listing.price_tiers = [{ min_qty: 1, max_qty: null, price_per_pack: 55.5 }];
    renderSale();
    await fillBooking();
    expect(within(bookingForm()).getByText('55,5 kr')).toBeInTheDocument();
    const seo = mocks.seo.mock.calls.at(-1)![0];
    expect(seo.description).toContain('för 55,5 kr');
    expect(seo.jsonLd[0].offers.price).toBe('55.5');
  });

  it('uses the exact base price and quantity tier, then keeps the accepted total for Swish', async () => {
    mocks.listing.price_tiers = [{ min_qty: 3, max_qty: null, price_per_pack: 55.25 }];
    renderSale();
    await fillBooking();
    expect(screen.getAllByText('60,5 kr').length).toBeGreaterThan(0);
    const product = mocks.seo.mock.calls.at(-1)![0].jsonLd[0];
    expect(product.offers.price).toBe('60.5');
    expect(product.offers).not.toHaveProperty('priceValidUntil');
    fireEvent.change(screen.getByLabelText('Antal kartor'), { target: { value: '3' } });
    expect(within(bookingForm()).getByText('165,75 kr')).toBeInTheDocument();
    fireEvent.submit(bookingForm());
    const receipt = await screen.findByRole('status');
    expect(receipt).toHaveTextContent('3 kartor · 36 ägg');
    expect(receipt).toHaveTextContent('165,75 kr');
    expect(mocks.createOrder).toHaveBeenCalledWith(expect.objectContaining({ p_packs: 3, p_expected_total: 165.75 }));
    expect(screen.getByRole('link', { name: 'Öppna min beställning' })).toHaveAttribute('href', '/bestallning/private-token');
    fireEvent.click(screen.getByText('Betalning med Swish'));
    fireEvent.click(screen.getByRole('button', { name: 'Visa Swish-kod' }));
    expect(JSON.parse(screen.getByTestId('swish-payload').textContent!)).toMatchObject({ amount: { value: 165.75 }, message: { value: 'Ägg ABC12345' } });
    expect(screen.queryByText('Betalningsförfrågan skickad')).not.toBeInTheDocument();
    expect(mocks.event.mock.calls).toEqual([['Egg Booking Started'], ['Egg Booking Created']]);
  });

  it('prevents simultaneous submissions, retains input on failure and reuses the request id on retry', async () => {
    let reject!: (error: Error) => void;
    mocks.createOrder.mockImplementationOnce(() => new Promise((_resolve, rejectPromise) => { reject = rejectPromise; }));
    renderSale();
    await fillBooking();
    const form = bookingForm();
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    await waitFor(() => expect(mocks.createOrder).toHaveBeenCalledTimes(1));
    await act(async () => reject(new Error('Tillfälligt anslutningsfel. Försök igen.')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tillfälligt anslutningsfel');
    expect(screen.getByLabelText('Ditt namn')).toHaveValue('Köparen');
    fireEvent.submit(bookingForm());
    await screen.findByRole('heading', { name: 'Bokningsförfrågan skickad' });
    expect(mocks.createOrder).toHaveBeenCalledTimes(2);
    expect(mocks.createOrder.mock.calls[0][0].p_request_id).toBe(mocks.createOrder.mock.calls[1][0].p_request_id);
    expect(mocks.event.mock.calls).toEqual([['Egg Booking Started'], ['Egg Booking Failed'], ['Egg Booking Started'], ['Egg Booking Created']]);
  });

  it('does not replace or blur a populated form during a listing background refresh', async () => {
    const { client } = renderSale();
    await fillBooking();
    const name = screen.getByLabelText('Ditt namn');
    name.focus();
    let resolve!: (value: unknown) => void;
    mocks.loadListing.mockImplementationOnce(() => new Promise(resolvePromise => { resolve = resolvePromise; }));
    act(() => { void client.invalidateQueries({ queryKey: ['public-egg-sale-listing-v3', 'solbacka'] }); });
    await waitFor(() => expect(mocks.loadListing).toHaveBeenCalledTimes(2));
    expect(name).toBeInTheDocument();
    expect(name).toHaveValue('Köparen');
    expect(name).toHaveFocus();
    expect(screen.queryByText('Hämtar säljsidan…')).not.toBeInTheDocument();
    await act(async () => resolve({ data: { ...mocks.listing, packs_available: 7 }, error: null }));
  });

  it('validates whole quantities and required pickup before any order or analytics request', async () => {
    mocks.slots = [{ id: 'slot', starts_at: '2027-01-10T12:00:00Z', ends_at: '2027-01-10T13:00:00Z', current_bookings: 0, max_bookings: 5 }];
    renderSale();
    await fillBooking();
    await screen.findByLabelText('Hämtningstid');
    fireEvent.change(screen.getByLabelText('Antal kartor'), { target: { value: '1.5' } });
    fireEvent.submit(bookingForm());
    expect(await screen.findByRole('alert')).toHaveTextContent('helt antal kartor');
    fireEvent.change(screen.getByLabelText('Antal kartor'), { target: { value: '1' } });
    fireEvent.submit(bookingForm());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Välj en hämtningstid'));
    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.event).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Hämtningstid'), { target: { value: 'slot' } });
    fireEvent.submit(bookingForm());
    expect(await screen.findByRole('status')).toHaveTextContent('13:00–14:00');
    expect(mocks.createOrder).toHaveBeenCalledWith(expect.objectContaining({ p_slot: 'slot' }));
  });

  it('keeps a sold-out listing useful with one waitlist entry and a contact-neutral confirmation', async () => {
    mocks.listing.packs_available = 0;
    let finish!: (value: unknown) => void;
    mocks.insert.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    renderSale();
    await screen.findByRole('heading', { name: 'När det finns ägg igen' });
    expect(screen.queryByRole('button', { name: 'Skicka bokningsförfrågan' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Namn'), { target: { value: 'Köparen' } });
    fireEvent.change(screen.getByLabelText('Telefon'), { target: { value: '0701234567' } });
    const form = screen.getByRole('button', { name: 'Anmäl intresse' }).closest('form')!;
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledTimes(1));
    expect(mocks.insert).toHaveBeenCalledWith('egg_sale_waitlist', expect.objectContaining({ customer_email: null, customer_phone: '0701234567', packs_wanted: 1 }));
    await act(async () => finish({ error: null }));
    expect(await screen.findByRole('status')).toHaveTextContent('Säljaren kan kontakta dig');
    expect(mocks.createOrder).not.toHaveBeenCalled();
  });

  it('stores recurring purchase interest paused until the seller agrees on the arrangement', async () => {
    renderSale();
    await screen.findByRole('heading', { name: 'Solbacka ägg', level: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Fråga om regelbundna köp' }));
    const form = screen.getByRole('button', { name: 'Skicka önskemål' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Namn'), { target: { value: 'Köparen' } });
    fireEvent.change(within(form).getByLabelText('E-post'), { target: { value: 'kund@example.test' } });
    fireEvent.change(within(form).getByLabelText('Hur ofta?'), { target: { value: 'biweekly' } });
    act(() => { fireEvent.submit(form); fireEvent.submit(form); });
    expect(await screen.findByRole('status')).toHaveTextContent('Inga återkommande bokningar är startade');
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledWith('egg_sale_subscriptions', expect.objectContaining({ status: 'paused', frequency: 'biweekly', packs: 1 }));
    expect(mocks.event).not.toHaveBeenCalled();
  });

  it('distinguishes a read error from a missing listing and keeps both unindexed', async () => {
    mocks.loadListing.mockResolvedValue({ data: null, error: new Error('Offline') });
    renderSale();
    expect(await screen.findByRole('heading', { name: 'Säljsidan kunde inte laddas' })).toBeInTheDocument();
    expect(mocks.seo.mock.calls.at(-1)![0]).toMatchObject({ noindex: true, jsonLd: undefined });
    mocks.loadListing.mockResolvedValue({ data: null, error: null });
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('heading', { name: 'Säljsidan hittades inte' })).toBeInTheDocument();
    expect(mocks.seo.mock.calls.at(-1)![0]).toMatchObject({ noindex: true, jsonLd: undefined });
  });
});
