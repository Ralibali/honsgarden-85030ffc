import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OrderPortal from '../OrderPortal';

const mock = vi.hoisted(() => ({ rpc: vi.fn(), notify: vi.fn(), toast: vi.fn(), booking: {} as Record<string, unknown> }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => mock.rpc(...args), functions: { invoke: (...args: unknown[]) => mock.notify(...args) } } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mock.toast }) }));
vi.mock('@/components/marketing/EggAlertSignup', () => ({ default: () => null }));
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,fixture' } }));

function order() {
  return { data: { ok: true, booking: mock.booking, listing: { id: 'listing', slug: 'solbacka', title: 'Solbacka ägg', eggs_per_pack: 6, price_per_pack: 50, swish_number: '0701234567', swish_name: 'Säljaren' }, pickup_slot: null }, error: null };
}
function show() {
  return render(<HelmetProvider><MemoryRouter initialEntries={['/bestallning/private-token']}><Routes><Route path="/bestallning/:token" element={<OrderPortal />} /></Routes></MemoryRouter></HelmetProvider>);
}
async function privateMetadata() {
  await waitFor(() => {
    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
    expect(document.head.querySelector('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.booking = { id: 'booking', reference: 'ABC12345', customer_name: 'Köparen', packs: 2, eggs_per_pack_snapshot: 12, unit_price_sek: 60.5, total_price_sek: 121, status: 'reserved', payment_status: 'unpaid', created_at: '2026-12-05T12:00:00Z' };
  mock.rpc.mockImplementation(async () => order());
  mock.notify.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe('private egg order portal', () => {
  it.each(['paid', 'refunded'])('does not request another payment for a %s payment', async payment => {
    mock.booking.payment_status = payment;
    mock.booking.status = 'packed';
    show();
    await screen.findByRole('heading', { name: 'Solbacka ägg' });
    expect(screen.queryByRole('heading', { name: 'Betala med Swish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Öppna Swish' })).not.toBeInTheDocument();
    expect(screen.getByText(payment === 'paid' ? 'Betalt' : 'Återbetalt')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Byt tid' })).toBeInTheDocument();
    expect(screen.getByText('2 × 12-pack · totalt 24 ägg')).toBeInTheDocument();
    if (payment === 'paid') {
      fireEvent.click(screen.getByRole('button', { name: 'Avboka bokningen' }));
      expect(screen.getByText(/Betalningen återbetalas inte automatiskt/)).toBeInTheDocument();
    }
    await privateMetadata();
    expect(mock.notify).not.toHaveBeenCalled();
  });

  it.each(['no_show', 'refunded', 'cancelled'])('hides payment and pickup changes for a closed %s order', async status => {
    mock.booking.status = status;
    show();
    await screen.findByRole('heading', { name: 'Solbacka ägg' });
    expect(screen.queryByRole('button', { name: 'Byt tid' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Avboka bokningen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Betala med Swish' })).not.toBeInTheDocument();
  });

  it('keeps an unpaid collected order payable without offering cancellation', async () => {
    mock.booking.status = 'picked_up';
    mock.booking.picked_up_at = '2026-12-05T13:00:00Z';
    show();
    expect(await screen.findByRole('link', { name: 'Öppna Swish' })).toHaveAttribute('href', expect.stringContaining('https://app.swish.nu/1/p/sw/'));
    expect(screen.queryByRole('button', { name: 'Byt tid' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Avboka bokningen' })).not.toBeInTheDocument();
  });

  it('applies private metadata while loading and when a token does not exist', async () => {
    let finish!: (value: unknown) => void;
    mock.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    show();
    expect(screen.getByRole('status', { name: 'Hämtar beställningen' })).toBeInTheDocument();
    await privateMetadata();
    await act(async () => finish({ data: { ok: false, reason: 'invalid' }, error: null }));
    expect(await screen.findByRole('heading', { name: 'Ogiltig orderlänk' })).toBeInTheDocument();
    await privateMetadata();
  });

  it('distinguishes a network failure from an invalid link and allows retry', async () => {
    mock.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Tillfälligt anslutningsfel' } });
    show();
    expect(await screen.findByRole('heading', { name: 'Beställningen kunde inte hämtas' })).toBeInTheDocument();
    await privateMetadata();
    fireEvent.click(screen.getByRole('button', { name: 'Försök igen' }));
    expect(await screen.findByRole('heading', { name: 'Solbacka ägg' })).toBeInTheDocument();
    expect(mock.rpc).toHaveBeenNthCalledWith(2, 'get_order_by_token', { p_token: 'private-token' });
  });
});
