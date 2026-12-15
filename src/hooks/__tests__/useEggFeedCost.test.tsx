import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEggFeedCost } from '../useEggFeedCost';

const mock = vi.hoisted(() => ({ user: { id: 'alice' } as { id: string } | null, loading: false, feed: vi.fn(), eggs: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mock.user, loading: mock.loading }) }));
vi.mock('@/lib/eggFeedCostData', () => ({ readFeedCostEggs: mock.eggs, readFeedCostPurchases: mock.feed }));
vi.mock('@/lib/datetime', () => ({ todayLocal: () => '2026-10-30' }));
const feed = [{ date: '2026-10-01', cost: 100 }, { date: '2026-10-21', cost: 150 }];
const eggs = [{ date: '2026-10-15', count: 60 }, { date: '2026-10-28', count: 3 }];
function setup(owner?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const hook = renderHook(() => useEggFeedCost(owner), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  return { ...hook, client };
}
beforeEach(() => {
  vi.clearAllMocks(); mock.user = { id: 'alice' }; mock.loading = false;
  mock.feed.mockResolvedValue(feed); mock.eggs.mockResolvedValue(eggs);
});
afterEach(cleanup);

describe('account-scoped feed estimate', () => {
  it('uses farm journal invalidation prefixes and hides old data after a refetch failure', async () => {
    const { result, client } = setup();
    await waitFor(() => expect(result.current.estimate?.status).toBe('ready'));
    expect(client.getQueryData(['feed', 'alice', 'egg-price-basis'])).toEqual(feed);
    expect(client.getQueryData(['eggs', 'alice', 'egg-price-basis'])).toEqual(eggs);
    mock.feed.mockRejectedValue(new Error('read failed'));
    await act(async () => { await client.invalidateQueries({ queryKey: ['feed'] }); });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.estimate).toBeNull();
  });
  it('does not reuse another account estimate or a late response after an account switch', async () => {
    let resolveAlice!: (value: typeof feed) => void;
    mock.feed.mockImplementation((account: string) => account === 'alice' ? new Promise(resolve => { resolveAlice = resolve; }) : Promise.resolve([]));
    mock.eggs.mockImplementation((account: string) => Promise.resolve(account === 'alice' ? eggs : []));
    const { result, rerender } = setup();
    await waitFor(() => expect(mock.feed).toHaveBeenCalledWith('alice', expect.anything()));
    mock.user = { id: 'bob' }; rerender();
    await act(async () => resolveAlice(feed));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.estimate).toEqual({ status: 'unavailable', reason: 'missing_cost' });
    expect(mock.feed).toHaveBeenCalledWith('bob', expect.anything());
  });
  it('does not read before auth settles or for a listing belonging to another account', async () => {
    mock.loading = true;
    const { result, rerender } = setup('other-owner');
    expect(result.current.status).toBe('loading');
    expect(mock.feed).not.toHaveBeenCalled();
    mock.loading = false; rerender();
    expect(result.current.status).toBe('unavailable');
    expect(result.current.estimate).toBeNull();
    expect(mock.feed).not.toHaveBeenCalled();
    expect(mock.eggs).not.toHaveBeenCalled();
  });
});
