// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { withdrawalRateLimitAllows } from '../../supabase/functions/_shared/withdrawalRateLimit';

let db: PGlite;
let failing = false;

/** The same rpc call shape the edge function makes, answered by the real SQL. */
const admin = {
  async rpc(fn: string, args: Record<string, unknown>) {
    if (failing) return { data: null, error: { message: 'database unavailable' } };
    const { rows } = await db.query<{ allowed: boolean }>(
      `select public.${fn}($1, $2, $3, $4) allowed`,
      [args.p_scope, args.p_key_hash, args.p_max, args.p_window_minutes],
    );
    return { data: rows[0].allowed, error: null };
  },
};

const attempts = async (n: number, input: Parameters<typeof withdrawalRateLimitAllows>[1]) => {
  const results: boolean[] = [];
  for (let i = 0; i < n; i += 1) results.push(await withdrawalRateLimitAllows(admin, input));
  return results;
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec('create role service_role;');
  await db.exec(await readFile(new URL('../../supabase/migrations/20260907025947_c74ee7c7-4de7-440f-9d16-0f36bbaa7aeb.sql', import.meta.url), 'utf8')
    .then((sql) => {
      const end = 'TO service_role;';
      const grant = sql.indexOf(`GRANT EXECUTE ON FUNCTION public.digital_rate_limit(`);
      return sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.digital_rate_limits'), sql.indexOf(end, grant) + end.length);
    }));
});
afterAll(() => db?.close());
beforeEach(async () => {
  failing = false;
  await db.exec('delete from public.digital_rate_limits');
});

describe('withdrawalRateLimitAllows', () => {
  it('stops one address after 20 lookups in the window', async () => {
    const results = await attempts(21, { action: 'lookup', ip: '203.0.113.7', orderNumber: null });
    expect(results.slice(0, 20).every(Boolean)).toBe(true);
    expect(results[20]).toBe(false);
    expect(await withdrawalRateLimitAllows(admin, { action: 'lookup', ip: '203.0.113.8', orderNumber: null })).toBe(true);
  });

  it('stops guessing e-mail addresses for one order from many addresses', async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 11; i += 1) {
      results.push(await withdrawalRateLimitAllows(admin, { action: 'lookup', ip: `198.51.100.${i}`, orderNumber: 'HG-1001' }));
    }
    expect(results.slice(0, 10).every(Boolean)).toBe(true);
    expect(results[10]).toBe(false);
  });

  it('caps all requests together, so forged addresses do not help', async () => {
    for (let i = 0; i < 300; i += 1) {
      expect(await withdrawalRateLimitAllows(admin, { action: 'lookup', ip: `forged-${i}`, orderNumber: null })).toBe(true);
    }
    expect(await withdrawalRateLimitAllows(admin, { action: 'lookup', ip: 'forged-new', orderNumber: null })).toBe(false);
  });

  it('counts requests without an address under one shared key', async () => {
    const results = await attempts(21, { action: 'submit', ip: null, orderNumber: null });
    expect(results[20]).toBe(false);
  });

  it('refuses when the database cannot answer', async () => {
    failing = true;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await withdrawalRateLimitAllows(admin, { action: 'lookup', ip: '203.0.113.7', orderNumber: 'HG-1' })).toBe(false);
    spy.mockRestore();
  });
});
