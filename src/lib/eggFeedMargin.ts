import { computeFeedForecast, MIN_EGGS_FOR_COST, type FeedEggRow, type FeedPurchase } from '@/lib/feedForecast';
import { addDaysIso, daysBetweenIso, isIsoDay } from '@/lib/isoDay';

// Price guidance needs recent evidence even when a purchase has no weight and
// the stock forecast therefore cannot detect that logging has stopped.
export const MAX_FEED_COST_AGE_DAYS = 90;
export const MAX_EGG_LOG_AGE_DAYS = 14;

export type FeedCostUnavailableReason = 'missing_cost' | 'invalid_data' | 'too_few_eggs' | 'stale_feed' | 'stale_eggs';
export type EggFeedCostEstimate =
  | { status: 'unavailable'; reason: FeedCostUnavailableReason; lastDate?: string }
  | {
    status: 'ready';
    basis: 'between_purchases' | 'since_first_purchase';
    from: string;
    through: string;
    feedCost: number;
    eggs: number;
    loggedDays: number;
    periodDays: number;
    latestPurchase: string;
    latestEggLog: string;
    costPerEgg: number;
  };

const unavailable = (reason: FeedCostUnavailableReason, lastDate?: string): EggFeedCostEstimate =>
  ({ status: 'unavailable', reason, ...(lastDate ? { lastDate } : {}) });

/** Use the existing feed forecast's cost basis, with stricter evidence checks
 * for a price decision. Unknown costs must never become a zero-cost purchase.
 * This is a farm-wide estimate, not the cost of a particular sold egg batch. */
export function estimateEggFeedCost(purchases: FeedPurchase[], eggs: FeedEggRow[], today: string): EggFeedCostEstimate {
  if (!isIsoDay(today) || purchases.some(row => !isIsoDay(row.date)) || eggs.some(row => !isIsoDay(row.date))) {
    return unavailable('invalid_data');
  }
  const pastPurchases = purchases.filter(row => row.date <= today);
  const paidDates = pastPurchases.filter(row => typeof row.cost === 'number' && Number.isFinite(row.cost) && row.cost > 0)
    .map(row => row.date).sort();
  if (!paidDates.length) return unavailable('missing_cost');
  const from = paidDates[0];
  const latestPurchase = paidDates[paidDates.length - 1];
  const relevantPurchases = pastPurchases.filter(row => row.date >= from);
  if (relevantPurchases.some(row => row.cost != null && (typeof row.cost !== 'number' || !Number.isFinite(row.cost) || row.cost < 0))) {
    return unavailable('invalid_data');
  }
  if (relevantPurchases.some(row => row.cost == null || row.cost === 0)) return unavailable('missing_cost');
  const relevantEggs = eggs.filter(row => row.date >= from && row.date <= today);
  if (relevantEggs.some(row => typeof row.count !== 'number' || !Number.isSafeInteger(row.count) || row.count < 0)) {
    return unavailable('invalid_data');
  }
  const forecast = computeFeedForecast(purchases, eggs, today);
  if (!forecast.costBasis || forecast.costPeriodEggs < MIN_EGGS_FOR_COST) return unavailable('too_few_eggs');
  if (!Number.isSafeInteger(forecast.costPeriodEggs) || !Number.isFinite(forecast.costPeriodSek) || forecast.costPeriodSek <= 0) {
    return unavailable('invalid_data');
  }
  if (forecast.stale || (daysBetweenIso(latestPurchase, today) ?? Infinity) > MAX_FEED_COST_AGE_DAYS) {
    return unavailable('stale_feed', latestPurchase);
  }
  const latestEggLog = relevantEggs.map(row => row.date).sort().at(-1);
  if (!latestEggLog || (daysBetweenIso(latestEggLog, today) ?? Infinity) > MAX_EGG_LOG_AGE_DAYS) {
    return unavailable('stale_eggs', latestEggLog);
  }
  // These are the boundaries selected by computeFeedForecast: the latest
  // purchase day is excluded for between_purchases, today is included otherwise.
  const through = forecast.costBasis === 'between_purchases' ? addDaysIso(latestPurchase, -1)! : today;
  const periodDays = (daysBetweenIso(from, through) ?? 0) + 1;
  const loggedDays = new Set(relevantEggs.filter(row => row.date <= through).map(row => row.date)).size;
  return {
    status: 'ready', basis: forecast.costBasis, from, through,
    feedCost: forecast.costPeriodSek, eggs: forecast.costPeriodEggs,
    loggedDays, periodDays, latestPurchase, latestEggLog,
    // Do not multiply the forecast's rounded per-egg value by the carton size.
    costPerEgg: forecast.costPeriodSek / forecast.costPeriodEggs,
  };
}

function numericInput(value: number | string | null | undefined): number | null {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  const number = typeof value === 'number' ? value : Number(value.trim().replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

/** All amounts remain unrounded until display. No mutation of prices/orders. */
export function eggPriceAfterFeed(
  price: number | string | null | undefined,
  packSize: number | string | null | undefined,
  estimate: EggFeedCostEstimate | null,
) {
  const pricePerPack = numericInput(price);
  const eggsPerPack = numericInput(packSize);
  if (pricePerPack == null || pricePerPack <= 0 || pricePerPack > 100_000
    || eggsPerPack == null || !Number.isInteger(eggsPerPack) || eggsPerPack < 1 || eggsPerPack > 1000) return null;
  const costPerEgg = estimate?.status === 'ready' && Number.isFinite(estimate.costPerEgg) && estimate.costPerEgg > 0
    ? estimate.costPerEgg : null;
  const feedPerPack = costPerEgg == null ? null : costPerEgg * eggsPerPack;
  return {
    pricePerEgg: pricePerPack / eggsPerPack,
    feedPerPack,
    remainingPerPack: feedPerPack == null ? null : pricePerPack - feedPerPack,
  };
}

export function formatFeedPrice(value: number): string {
  if (value !== 0 && Math.abs(value) < 0.005) return `${value < 0 ? '−' : ''}<0,01 kr`;
  return `${value.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kr`;
}
