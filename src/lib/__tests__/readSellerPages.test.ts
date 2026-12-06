import { describe, expect, it, vi } from 'vitest';
import { readSellerPages } from '@/lib/readSellerPages';

describe('complete seller history', () => {
  it('reads past the API row limit and keeps stable pages complete', async () => {
    const source = Array.from({ length: 1203 }, (_, i) => ({ id: String(i) }));
    const read = vi.fn(async (from: number, to: number) => ({ data: source.slice(from, to + 1), error: null }));
    expect(await readSellerPages(read)).toHaveLength(1203);
    expect(read.mock.calls).toEqual([[0, 499], [500, 999], [1000, 1499]]);
  });
  it('does not present a partial total after a later page fails', async () => {
    const failure = new Error('connection lost');
    const read = vi.fn().mockResolvedValueOnce({ data: [{ id: 'one' }, { id: 'two' }], error: null }).mockResolvedValueOnce({ data: null, error: failure });
    await expect(readSellerPages(read, 2)).rejects.toBe(failure);
  });
  it('deduplicates boundary records if a concurrent insertion shifts a page', async () => {
    const read = vi.fn().mockResolvedValueOnce({ data: [{ id: 'a' }, { id: 'b' }], error: null }).mockResolvedValueOnce({ data: [{ id: 'b' }, { id: 'c' }], error: null }).mockResolvedValueOnce({ data: [], error: null });
    expect(await readSellerPages(read, 2)).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  });
});
