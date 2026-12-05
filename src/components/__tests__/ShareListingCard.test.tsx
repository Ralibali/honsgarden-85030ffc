import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareListingCard from '@/components/egg-sales/ShareListingCard';
import type { SellerListing } from '@/lib/eggSalesSeller';

const mocks = vi.hoisted(() => ({ toast: vi.fn(), event: vi.fn(), clipboard: vi.fn(), share: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.event }));
const listing = { id: 'one', slug: 'min-gard', title: 'Min gård', theme: {}, price_per_pack: 60.5, eggs_per_pack: 12, pickup_info: 'Fredag 16–18', is_active: true, sold_out_manually: false } as SellerListing;
beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: mocks.clipboard } });
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const view = (item = listing) => render(<MemoryRouter><ShareListingCard listing={item} remaining={4} publicBaseUrl="https://honsgarden.se" /></MemoryRouter>);

describe('listing sharing', () => {
  it('only confirms and measures a successfully copied link', async () => {
    mocks.clipboard.mockResolvedValue(undefined);
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera länk' }));
    await screen.findByRole('button', { name: 'Länk kopierad' });
    expect(mocks.clipboard).toHaveBeenCalledWith('https://honsgarden.se/s/min-gard');
    expect(mocks.event).toHaveBeenCalledWith('Egg Sale Shared', { method: 'link' });
  });
  it('keeps the selectable URL and reports a clipboard failure without false success', async () => {
    mocks.clipboard.mockRejectedValue(new Error('permission denied'));
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiera länk' }));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Kunde inte kopiera' })));
    expect(screen.getByLabelText('Din länk')).toHaveValue('https://honsgarden.se/s/min-gard');
    expect(mocks.event).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Länk kopierad' })).not.toBeInTheDocument();
  });
  it('does not count cancelling native sharing as a share or an error', async () => {
    mocks.share.mockRejectedValue(new DOMException('User cancelled', 'AbortError'));
    Object.defineProperty(navigator, 'share', { configurable: true, value: mocks.share });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Dela säljsida' }));
    await waitFor(() => expect(mocks.share).toHaveBeenCalled());
    expect(mocks.event).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
  it('prevents promotion of a paused page', () => {
    view({ ...listing, is_active: false });
    expect(screen.getByRole('button', { name: 'Dela säljsida' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kopiera länk' })).toBeDisabled();
    expect(screen.getByText('Pausad')).toBeInTheDocument();
  });
});


describe('expired listing promotions', () => {
  it.each(['2000-01-01T00:00:00Z', 'invalid'])('disables promotions for %s even while is_active remains true', (expires_at) => {
    view({ ...listing, expires_at });
    expect(screen.getByText('Utgången')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dela säljsida' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Kopiera länk' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Hämta QR-skylt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Öppna' })).not.toBeInTheDocument();
  });
  it('checks the current deadline again when the share action is clicked', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T11:59:59Z'));
    view({ ...listing, expires_at: '2026-12-05T12:00:00Z' });
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
    fireEvent.click(screen.getByRole('button', { name: 'Dela säljsida' }));
    expect(mocks.clipboard).not.toHaveBeenCalled();
    expect(mocks.share).not.toHaveBeenCalled();
    expect(mocks.event).not.toHaveBeenCalled();
  });
});
