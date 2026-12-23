// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFunction, SERVICE_KEY, type Row } from './edgeFunctionHarness';

// Provperiodens mejl får bara nå den som är på prov och har sagt ja till
// reklam. Betalande medlemmar har också ett slutdatum och ska aldrig få veta
// att "provperioden tar slut".

const NOW = '2026-12-23T08:00:00Z';
const day = (offset: number, time = '10:00:00Z') => {
  const date = new Date(NOW);
  date.setUTCDate(date.getUTCDate() + offset);
  return `${date.toISOString().slice(0, 10)}T${time}`;
};
const profile = (fields: Row): Row => ({
  user_id: 'u1', email: 'medlem@example.test', display_name: 'Anna Berg',
  subscription_status: 'premium', is_lifetime_premium: false, ...fields,
});

const SAID_YES: Row = { user_metadata: { marketing_opt_in: true } };

async function run(profiles: Row[], fixtures: Record<string, Row[]> = {}, account: Row = SAID_YES) {
  const { handler, emails, calls } = loadFunction('trial-email-sequence', {
    profiles,
    egg_logs: [{ count: 4 }, { count: 6 }],
    hens: [{ id: 'h1' }],
    ...fixtures,
  }, {}, account);
  const response = await handler(new Request('https://test.invalid', {
    method: 'POST', headers: { Authorization: `Bearer ${SERVICE_KEY}` },
  }));
  expect(response.status).toBe(200);
  return { emails, calls, summary: await response.json() };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
});
afterEach(() => vi.useRealTimers());

describe('betalande medlemmar', () => {
  it.each([
    ['förnyas om två dagar', { created_at: day(-400), premium_expires_at: day(2) }],
    ['förnyas i dag', { created_at: day(-400), premium_expires_at: day(0) }],
    ['slutade för tre dagar sedan', { created_at: day(-400), premium_expires_at: day(-3), subscription_status: 'free' }],
    ['köpte Plus under provet', { created_at: day(-5), premium_expires_at: day(25) }],
    ['köpte Plus efter provet', { created_at: day(-10), premium_expires_at: day(29) }],
  ])('får inget mejl: %s', async (_, fields) => {
    expect((await run([profile(fields)])).emails).toEqual([]);
  });
});

describe('medlemmar på prov', () => {
  it('får sin sammanställning två dagar före slutet', async () => {
    const { emails } = await run([profile({ created_at: day(-5), premium_expires_at: day(2) })]);
    expect(emails).toHaveLength(1);
    expect(emails[0].to).toBe('medlem@example.test');
    expect(emails[0].html).toContain('två dagar kvar av din provperiod');
    expect(emails[0].html).toContain('39 kr/mån');
  });

  it('får besked på sista dagen', async () => {
    const { emails } = await run([profile({ created_at: day(-7), premium_expires_at: day(0) })]);
    expect(emails).toHaveLength(1);
    expect(emails[0].html).toContain('Din gratisperiod tar slut idag');
    expect(emails[0].html).toContain('299 kr/år');
  });

  it('får ett sista mejl tre dagar efter, när nattjobbet har tagit bort slutdatumet', async () => {
    const { emails } = await run([
      profile({ created_at: day(-10), premium_expires_at: null, subscription_status: 'free' }),
    ]);
    expect(emails).toHaveLength(1);
    expect(emails[0].html).toContain('finns sparad och säker');
  });

  it('får det sista mejlet även om nattjobbet inte har körts', async () => {
    const { emails } = await run([profile({ created_at: day(-10), premium_expires_at: day(-3) })]);
    expect(emails).toHaveLength(1);
  });

  it('får varje mejl högst en gång', async () => {
    const { emails, summary } = await run(
      [profile({ created_at: day(-5), premium_expires_at: day(2) })],
      { lifecycle_emails_sent: [{ id: 'l1' }] },
    );
    expect(emails).toEqual([]);
    expect(summary.trial_day5.skipped).toBe(1);
  });

  it('får inget mejl övriga dagar', async () => {
    for (const age of [0, 1, 4, 6, 8, 9, 11]) {
      const { emails } = await run([profile({ created_at: day(-age), premium_expires_at: day(7 - age) })]);
      expect(emails, `dag ${age}`).toEqual([]);
    }
  });

  it.each([
    ['svarade nej', { user_metadata: { marketing_opt_in: false } }],
    ['aldrig fick frågan', { user_metadata: {} }],
    ['saknar uppgifter', {}],
  ])('får inget mejl om medlemmen %s', async (_, account) => {
    for (const fields of [
      { created_at: day(-5), premium_expires_at: day(2) },
      { created_at: day(-7), premium_expires_at: day(0) },
      { created_at: day(-10), premium_expires_at: null, subscription_status: 'free' },
    ]) {
      const { emails, calls } = await run([profile(fields)], {}, account);
      expect(emails).toEqual([]);
      expect(calls).not.toContainEqual(expect.objectContaining({ table: 'lifecycle_emails_sent', method: 'insert' }));
    }
  });

  it('kan säga nej till fler mejl', async () => {
    const { emails } = await run([profile({ created_at: day(-7), premium_expires_at: day(0) })]);
    expect(emails[0].html).toContain('Vill du inte ha fler mejl om Plus?');
    expect(emails[0].html).toContain('mailto:info@auroramedia.se');
  });
});

it('läser bara konton som är nya nog att vara på prov', async () => {
  const { calls } = await run([]);
  expect(calls).toContainEqual({ table: 'profiles', method: 'gte', args: ['created_at', '2026-12-11T08:00:00.000Z'] });
});
