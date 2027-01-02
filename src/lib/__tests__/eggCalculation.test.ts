import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDaysIso } from '@/lib/isoDay';
import { calculationError, CALCULATION_DRAFT_TTL, claimCalculation, clearCalculationDraft, DRAFT_KEY,
  reviewCalculation, storeCalculation, weeklyEstimate } from '@/lib/eggCalculation';

const inputs = { hen_count: 7, eggs_per_hen_week: 4.5, feed_cost_month: 210, other_cost_month: 60, egg_price: 5 };
const saved = { ...inputs, draft_id: 'draft', started_on: '2026-03-26', user_id: 'a', flock_id: 'flock' };
const eggs = Array.from({ length: 7 }, (_, i) => ({
  date: addDaysIso(saved.started_on, i)!, count: i === 3 ? 0 : 4, flock_id: 'flock',
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  clearCalculationDraft();
});

describe('private egg calculator draft', () => {
  it('only carries values for the first account in this tab', () => {
    expect(storeCalculation(inputs, null)).toBe(true);
    const claimed = claimCalculation('a');
    expect(claimed).toMatchObject({ ...inputs, account: 'a' });
    expect(claimCalculation('a')).toEqual(claimed);
    expect(claimCalculation('b')).toBeNull();
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(storeCalculation(inputs, 'a')).toBe(true);
    expect(claimCalculation('b')).toBeNull();
  });
  it('expires the draft even when the clock moves backwards', () => {
    vi.useFakeTimers();
    storeCalculation(inputs, null);
    vi.setSystemTime(Date.now() + CALCULATION_DRAFT_TTL);
    expect(claimCalculation('a')).toBeNull();
    storeCalculation(inputs, null);
    vi.setSystemTime(Date.now() - 10);
    expect(claimCalculation('a')).toBeNull();
  });
  it('degrades gracefully when browser storage is blocked or malformed', () => {
    sessionStorage.setItem(DRAFT_KEY, '{bad');
    expect(claimCalculation('a')).toBeNull();
    vi.spyOn(Storage.prototype,'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(storeCalculation(inputs, null)).toBe(false);
  });
  it.each([{ hen_count: 0 }, { hen_count: 1.5 }, { hen_count: 501 }, { eggs_per_hen_week: 8 },
    { feed_cost_month: -1 }, { other_cost_month: Infinity }, { egg_price: NaN }])('refuses invalid data %j', patch => {
    expect(calculationError({ ...inputs, ...patch })).toBeTruthy();
    expect(storeCalculation({ ...inputs, ...patch }, null)).toBe(false);
  });
});

describe('Agda after seven calendar days from confirmation', () => {
  it('crosses Swedish daylight saving time and compares only a completed week', () => {
    expect(weeklyEstimate(saved)).toBe(32);
    expect(reviewCalculation(saved, eggs, '2026-04-01')).toMatchObject({ due: false, actual: null, days: 7 });
    expect(reviewCalculation(saved, [...eggs, eggs[0], { ...eggs[0], date: '2026-04-02' }], '2026-04-02'))
      .toMatchObject({ due: true, actual: 28, days: 7, reviewOn: '2026-04-02' });
  });
  it('distinguishes a logged zero, missing dates, pending saves and unrelated flocks', () => {
    const past = '2026-04-08';
    expect(reviewCalculation(saved, eggs, past).actual).toBe(24);
    const incomplete = [...eggs.slice(1), { ...eggs[0], flock_id: null }, { ...eggs[0], flock_id: 'other' }];
    expect(reviewCalculation(saved, incomplete, past)).toMatchObject({ actual: null, days: 6, missing: '2026-03-26' });
    expect(reviewCalculation(saved, [...eggs, { ...eggs[0], pending: true }], past))
      .toMatchObject({ actual: null, syncing: true });
    expect(reviewCalculation({ ...saved, flock_id: null }, incomplete, past).actual).toBe(28);
  });
});

describe('Agda vid ofullständiga plock', () => {
  const unknown = { ...eggs[3], count: null as unknown as number };

  it.each(['först', 'sist'])('avvaktar när ett okänt antal kommer %s samma dag som noll', order => {
    const rows = order === 'först' ? [unknown, ...eggs] : [...eggs, unknown];
    expect(reviewCalculation(saved, rows, '2026-04-02')).toMatchObject({
      days: 6, invalid: eggs[3].date, actual: null, missing: undefined,
    });
  });

  it('skiljer ett ogiltigt plock från en saknad dag och utesluter andra flockar och veckor', () => {
    expect(reviewCalculation(saved, [unknown, ...eggs.filter((_, i) => i !== 3)], '2026-04-02'))
      .toMatchObject({ days: 6, invalid: eggs[3].date, missing: undefined, actual: null });
    expect(reviewCalculation(saved, [
      ...eggs, { ...unknown, flock_id: 'other' }, { ...unknown, date: '2026-04-02' },
    ], '2026-04-02')).toMatchObject({ days: 7, actual: 24 });
    expect(reviewCalculation(saved, [...eggs, { ...unknown, count: 2 }], '2026-04-02').actual).toBe(26);
  });
});
