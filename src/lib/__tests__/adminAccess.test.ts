import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adminCheck } from '@/lib/api';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/farmScope', () => ({ getUserId: async () => 'fixture-admin', getFarmUserIds: async () => ['fixture-admin'] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

beforeEach(() => rpc.mockReset());

describe('admin access read', () => {
  it('distinguishes an unavailable role check from a successful denial', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'Unavailable' } });
    await expect(adminCheck()).rejects.toThrow('Unavailable');
    rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(adminCheck()).resolves.toEqual({ is_admin: false });
    rpc.mockResolvedValueOnce({ data: true, error: null });
    await expect(adminCheck()).resolves.toEqual({ is_admin: true });
  });
});
