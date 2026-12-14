import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  eggs: [] as Array<{ id: string; date: string; count: number; hen_id: null }>,
  rpc: vi.fn(),
  celebrate: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/lib/unlockBus', () => ({ emitUnlockCelebration: state.celebrate }));
vi.mock('@/lib/api', () => ({
  api: {
    getEggs: async () => state.eggs,
    getHens: async () => [],
    getStreak: async () => ({ current_streak: 0 }),
    getFeedRecords: async () => [],
    getTransactions: async () => [],
    getDailyChores: async () => [],
  },
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }),
    rpc: state.rpc,
  },
}));

import { useAchievementRewards } from '@/hooks/useAchievementRewards';

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useAchievementRewards', () => {
  beforeEach(() => {
    state.eggs = [{ id: 'pending-1', date: '2026-12-14', count: 1, hen_id: null }];
    state.rpc.mockReset();
    state.celebrate.mockReset();
  });

  it('claims again after the server said the achievement was not earned yet', async () => {
    state.rpc
      .mockResolvedValueOnce({ data: { inserted: false, granted_days: 0, eligible: false }, error: null })
      .mockResolvedValueOnce({ data: { inserted: true, granted_days: 1, eligible: true }, error: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderHook(() => useAchievementRewards(), { wrapper: wrapper(client) });

    await waitFor(() => expect(state.rpc).toHaveBeenCalledTimes(1));
    expect(state.celebrate).not.toHaveBeenCalled();

    state.eggs = [{ id: 'saved-1', date: '2026-12-14', count: 1, hen_id: null }];
    await act(async () => { await client.invalidateQueries({ queryKey: ['eggs'] }); });

    await waitFor(() => expect(state.rpc).toHaveBeenCalledTimes(2));
    expect(state.rpc).toHaveBeenLastCalledWith('claim_achievement_reward', { _achievement_id: 'first-egg', _tier: 'bronze' });
    await waitFor(() => expect(state.celebrate).toHaveBeenCalledWith(expect.objectContaining({ id: 'first-egg', premiumDays: 1 })));
  });

  it('does not claim the same achievement twice once it is recorded', async () => {
    state.rpc.mockResolvedValue({ data: { inserted: true, granted_days: 1, eligible: true }, error: null });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderHook(() => useAchievementRewards(), { wrapper: wrapper(client) });
    await waitFor(() => expect(state.rpc).toHaveBeenCalledTimes(1));

    state.eggs = [{ id: 'saved-1', date: '2026-12-14', count: 1, hen_id: null }];
    await act(async () => { await client.invalidateQueries({ queryKey: ['eggs'] }); });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(state.rpc).toHaveBeenCalledTimes(1);
  });
});
