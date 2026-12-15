import { describe, expect, it } from 'vitest';
import { addDaysIso } from '@/lib/isoDay';
import { eggPriceAfterFeed, estimateEggFeedCost, formatFeedPrice } from '@/lib/eggFeedMargin';
import type { FeedEggRow, FeedPurchase } from '@/lib/feedForecast';

const dailyEggs = (count = 3, days = 30): FeedEggRow[] => Array.from({ length: days }, (_, day) => ({
  date: addDaysIso('2026-10-01', day)!, count,
}));
const purchases: FeedPurchase[] = [
  { date: '2026-10-01', amount_kg: 20, cost: 100 },
  { date: '2026-10-21', amount_kg: 20, cost: 150 },
];

describe('feed cost guidance at egg pricing', () => {
  it('uses the exact between-purchases period, excluding the last purchase and its egg day', () => {
    const result = estimateEggFeedCost(purchases, dailyEggs(), '2026-10-30');
    expect(result).toMatchObject({ status: 'ready', basis: 'between_purchases', from: '2026-10-01', through: '2026-10-20', feedCost: 100, eggs: 60, loggedDays: 20, periodDays: 20 });
    expect(eggPriceAfterFeed('60', '12', result)).toEqual({ pricePerEgg: 5, feedPerPack: 20, remainingPerPack: 40 });
    // Rounding the existing 1.67 kr/egg before multiplication would give 20.04.
    expect(eggPriceAfterFeed('15', '12', result)?.remainingPerPack).toBe(-5);
    expect(eggPriceAfterFeed('20', '12', result)?.remainingPerPack).toBe(0);
  });
  it('shows the fallback period and missing-day coverage rather than pretending days without logs are zero eggs', () => {
    const result = estimateEggFeedCost([purchases[0]], [{ date: '2026-10-01', count: 20 }, { date: '2026-10-10', count: 0 }], '2026-10-10');
    expect(result).toMatchObject({ status: 'ready', basis: 'since_first_purchase', from: '2026-10-01', through: '2026-10-10', eggs: 20, loggedDays: 2, periodDays: 10, costPerEgg: 5 });
  });
  it.each([null, undefined, 0])('does not silently treat an unpriced purchase (%s) as free feed', (cost) => {
    expect(estimateEggFeedCost([...purchases, { date: '2026-10-12', cost }], dailyEggs(), '2026-10-30'))
      .toEqual({ status: 'unavailable', reason: 'missing_cost' });
  });
  it.each([NaN, Infinity, -10])('rejects invalid costs (%s)', (cost) => {
    expect(estimateEggFeedCost([...purchases, { date: '2026-10-12', cost }], dailyEggs(), '2026-10-30').status).toBe('unavailable');
  });
  it.each([null, undefined, -1, 1.5, NaN, Infinity])('rejects an invalid recorded egg count (%s)', (count) => {
    expect(estimateEggFeedCost(purchases, [...dailyEggs(), { date: '2026-10-10', count }], '2026-10-30'))
      .toEqual({ status: 'unavailable', reason: 'invalid_data' });
  });
  it('does not use invalid dates, future records, or small samples to invent a cost', () => {
    expect(estimateEggFeedCost(purchases, dailyEggs(), '2026-02-30').status).toBe('unavailable');
    expect(estimateEggFeedCost([{ date: '2026-02-30', cost: 100 }], dailyEggs(), '2026-10-30').status).toBe('unavailable');
    expect(estimateEggFeedCost(purchases, dailyEggs(1, 10), '2026-10-10'))
      .toEqual({ status: 'unavailable', reason: 'too_few_eggs' });
    expect(estimateEggFeedCost([], dailyEggs(), '2026-10-30').status).toBe('unavailable');
    expect(estimateEggFeedCost([...purchases, { date: '2027-01-01', cost: 10_000 }], [...dailyEggs(), { date: '2027-01-01', count: 10_000 }], '2026-10-30'))
      .toEqual(estimateEggFeedCost(purchases, dailyEggs(), '2026-10-30'));
  });
  it('suppresses old prices even without weights, and suppresses old egg evidence even after a new purchase', () => {
    expect(estimateEggFeedCost([{ date: '2026-01-01', cost: 100 }], dailyEggs(), '2026-10-30'))
      .toMatchObject({ status: 'unavailable', reason: 'stale_feed', lastDate: '2026-01-01' });
    expect(estimateEggFeedCost(purchases.map(row => ({ ...row, amount_kg: null })), dailyEggs(3, 10), '2026-10-30'))
      .toMatchObject({ status: 'unavailable', reason: 'stale_eggs', lastDate: '2026-10-10' });
  });
  it('keeps an unavailable feed cost unknown while still showing a valid selling price per egg', () => {
    expect(eggPriceAfterFeed('60', '12', { status: 'unavailable', reason: 'missing_cost' }))
      .toEqual({ pricePerEgg: 5, feedPerPack: null, remainingPerPack: null });
    expect(eggPriceAfterFeed('60', '12', null)?.remainingPerPack).toBeNull();
  });
  it.each(['', ' ', null, undefined, 0, -1, NaN, Infinity, 'abc', '100001'])('does not calculate an invalid price %s', (price) => {
    expect(eggPriceAfterFeed(price, 12, null)).toBeNull();
  });
  it.each(['', null, 0, 6.5, -12, Infinity, 1001])('does not guess a carton size for %s', (size) => {
    expect(eggPriceAfterFeed(60, size, null)).toBeNull();
  });
  it('updates carton and tier calculations independently without changing the source prices', () => {
    const result = estimateEggFeedCost(purchases, dailyEggs(), '2026-10-30');
    const prices = ['60,50', '55', '15'];
    const original = [...prices];
    expect(prices.map(price => eggPriceAfterFeed(price, 6, result)?.remainingPerPack)).toEqual([50.5, 45, 5]);
    expect(prices).toEqual(original);
    expect(eggPriceAfterFeed(prices[0], 24, result)?.remainingPerPack).toBe(20.5);
  });
  it('never displays a positive sub-cent cost as zero', () => {
    expect(formatFeedPrice(0.001)).toBe('<0,01 kr');
    expect(formatFeedPrice(-0.001)).toBe('−<0,01 kr');
    expect(formatFeedPrice(0)).toBe('0,00 kr');
  });
});
