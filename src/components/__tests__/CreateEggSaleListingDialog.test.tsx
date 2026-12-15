import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateEggSaleListingDialog from '@/components/CreateEggSaleListingDialog';
import type { SellerListing } from '@/lib/eggSalesSeller';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn(), update: vi.fn(), insert: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn(), invalidate: vi.fn(), toast: vi.fn() }));
vi.mock('@/hooks/use-toast', () => ({ toast: mocks.toast }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: mocks.invalidate }) }));
vi.mock('@/components/LegalReadinessChecklist', () => ({ default: () => null }));
vi.mock('@/hooks/useEggFeedCost', () => ({ useEggFeedCost: () => ({ status: 'unavailable', estimate: null, retry: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: mocks.getUser }, from: mocks.from } }));
const listing = { id: 'listing-1', slug: 'min-gard', user_id: 'owner', title: 'Min gård', description: 'Gårdens ägg', price_per_pack: 60.5, eggs_per_pack: 12, packs_available: 8, stock_packs: 4, stock_source: 'manual', is_active: false, auto_publish: false, reko_enabled: false, reko_recurring_biweekly: false, updated_at: '2026-12-05T10:00:00Z' } as SellerListing;

beforeEach(() => {
  vi.clearAllMocks();
  const chain = { update: mocks.update, insert: mocks.insert, eq: mocks.eq, select: mocks.select, single: mocks.single };
  for (const fn of [mocks.from, mocks.update, mocks.insert, mocks.eq, mocks.select]) fn.mockReturnValue(chain);
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
  mocks.single.mockResolvedValue({ data: { id: 'listing-1', slug: 'min-gard' }, error: null });
  mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(cleanup);

function openEditor() {
  render(<CreateEggSaleListingDialog listing={listing} trigger={<button>Redigera</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'Redigera' }));
  return screen.getByRole('button', { name: 'Spara ändringar' }).closest('form')!;
}

describe('seller listing edits', () => {
  it('retains the URL, paused state and publication settings and scopes the write to owner and revision', async () => {
    const form = openEditor();
    fireEvent.change(screen.getByLabelText('Rubrik *'), { target: { value: 'Uppdaterad rubrik' } });
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
    expect(mocks.update.mock.calls[0][0]).toMatchObject({ title: 'Uppdaterad rubrik', slug: 'min-gard', is_active: false, auto_publish: false, price_per_pack: 60.5 });
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('stock_source');
    expect(mocks.eq).toHaveBeenCalledWith('user_id', 'owner');
    expect(mocks.eq).toHaveBeenCalledWith('updated_at', listing.updated_at);
  });
  it('sends one write when submit is triggered twice before the network response', async () => {
    let resolve!: (value: unknown) => void;
    mocks.single.mockReturnValue(new Promise((done) => { resolve = done; }));
    const form = openEditor();
    fireEvent.submit(form); fireEvent.submit(form);
    await waitFor(() => expect(mocks.single).toHaveBeenCalledOnce());
    await act(async () => resolve({ data: { id: 'listing-1', slug: 'min-gard' }, error: null }));
    expect(mocks.update).toHaveBeenCalledOnce();
  });
  it('refuses another account before attempting the write', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'another-owner' } }, error: null });
    fireEvent.submit(openEditor());
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it('keeps changes in the form after a revision conflict', async () => {
    mocks.single.mockResolvedValue({ data: null, error: { code: 'PGRST116' } });
    const form = openEditor();
    fireEvent.change(screen.getByLabelText('Rubrik *'), { target: { value: 'Min nya rubrik' } });
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('har ändrats') })));
    expect(screen.getByLabelText('Rubrik *')).toHaveValue('Min nya rubrik');
    expect(screen.getByRole('button', { name: 'Spara ändringar' })).not.toBeDisabled();
  });
});
