import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFeedCostEggs, readFeedCostPurchases } from '@/lib/eggFeedCostData';

const mock = vi.hoisted(() => ({
  getUser: vi.fn(), farm: vi.fn(), from: vi.fn(), select: vi.fn(), owners: vi.fn(), order: vi.fn(), range: vi.fn(), abort: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: mock.getUser }, from: mock.from } }));
vi.mock('@/lib/farmScope', () => ({ getFarmUserIds: mock.farm }));

beforeEach(() => {
  vi.clearAllMocks();
  mock.getUser.mockResolvedValue({ data: { user: { id: 'alice' } }, error: null });
  mock.farm.mockResolvedValue(['alice', 'farm-member']);
  const chain = { select: mock.select, in: mock.owners, order: mock.order, range: mock.range, abortSignal: mock.abort };
  for (const fn of [mock.from, mock.select, mock.owners, mock.order, mock.range]) fn.mockReturnValue(chain);
});

describe('feed price evidence reads', () => {
  it.each([readFeedCostEggs, readFeedCostPurchases])('reads all pages in stable order for the captured account and farm', async (read) => {
    const records = Array.from({ length: 1_103 }, (_, index) => ({ id: `row-${index}`, date: '2026-10-01', count: 1, cost: 1 }));
    mock.abort.mockImplementation(() => {
      const [from, to] = mock.range.mock.lastCall!;
      return Promise.resolve({ data: records.slice(from, to + 1), error: null });
    });
    const signal = new AbortController().signal;
    expect(await read('alice', signal)).toEqual(records);
    expect(mock.range.mock.calls).toEqual([[0, 499], [500, 999], [1000, 1499]]);
    expect(mock.farm).toHaveBeenCalledWith('alice');
    expect(mock.owners).toHaveBeenCalledWith('user_id', ['alice', 'farm-member']);
    expect(mock.order.mock.calls).toEqual(Array.from({ length: 3 }, () => [['date', { ascending: false }], ['id']]).flat());
    expect(mock.abort).toHaveBeenCalledWith(signal);
  });
  it('does not return a partial cost basis when a later page fails', async () => {
    mock.abort.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, i) => ({ id: String(i) })), error: null })
      .mockResolvedValueOnce({ data: null, error: new Error('page failed') });
    await expect(readFeedCostEggs('alice', new AbortController().signal)).rejects.toThrow('page failed');
  });
  it('refuses another account before requesting farm data', async () => {
    mock.getUser.mockResolvedValue({ data: { user: { id: 'bob' } }, error: null });
    await expect(readFeedCostPurchases('alice', new AbortController().signal)).rejects.toThrow('Logga in igen');
    expect(mock.farm).not.toHaveBeenCalled();
    expect(mock.from).not.toHaveBeenCalled();
  });
  it('honors cancellation before requesting rows', async () => {
    const controller = new AbortController(); controller.abort();
    await expect(readFeedCostEggs('alice', controller.signal)).rejects.toThrow();
    expect(mock.from).not.toHaveBeenCalled();
  });
});
