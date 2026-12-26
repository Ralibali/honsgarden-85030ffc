import type { Tables } from '@/integrations/supabase/types';
import { addDaysIso } from '@/lib/isoDay';

export type SavedCalculation = Tables<'egg_calculations'>;
export type CalculationInputs = Pick<SavedCalculation, 'hen_count' | 'eggs_per_hen_week' | 'feed_cost_month' | 'other_cost_month' | 'egg_price'>;
type Draft = CalculationInputs & { draft_id: string; created: number; account: string | null };
type Egg = Pick<Tables<'egg_logs'>, 'date' | 'count' | 'flock_id'> & { pending?: boolean };

export const CALCULATION_DESTINATION = '/app/eggs?kalkyl=1';
export const DRAFT_KEY = 'honsgarden:egg-calculation:v1';
export const CALCULATION_DRAFT_TTL = 15 * 60_000;

export function calculationError(inputs: CalculationInputs) {
  const { hen_count, eggs_per_hen_week, feed_cost_month, other_cost_month, egg_price } = inputs;
  if (!Number.isInteger(hen_count) || hen_count < 1 || hen_count > 500) return 'Ange 1–500 hönor i heltal.';
  if (!Number.isFinite(eggs_per_hen_week) || eggs_per_hen_week < 0 || eggs_per_hen_week > 7) return 'Ange 0–7 ägg per höna och vecka.';
  if (![feed_cost_month, other_cost_month, egg_price].every(n => Number.isFinite(n) && n >= 0 && n <= 10_000_000))
    return 'Ange kostnader och äggpris mellan 0 och 10 000 000 kr.';
  return null;
}

export function storeCalculation(inputs: CalculationInputs, account: string | null): boolean {
  if (calculationError(inputs)) return false;
  try {
    const draft: Draft = { ...inputs, draft_id: crypto.randomUUID(), created: Date.now(), account };
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch { return false; }
}

export function clearCalculationDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* Device storage may be blocked. */ }
}

// Only this tab carries the draft through authentication. The first signed-in
// viewer claims the draft for review. Saving to the account is a separate action.
export function claimCalculation(account: string): Draft | null {
  try {
    const draft: Draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (!draft || !account) return null;
    const age = Date.now() - draft.created;
    if (typeof draft.created !== 'number' || age < 0 || age >= CALCULATION_DRAFT_TTL || calculationError(draft) ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(draft.draft_id) ||
      (draft.account !== null && draft.account !== account)) {
      clearCalculationDraft();
      return null;
    }
    if (draft.account === null) {
      draft.account = account;
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    }
    return draft;
  } catch {
    clearCalculationDraft();
    return null;
  }
}

export function weeklyEstimate(inputs: CalculationInputs) {
  return Math.round(inputs.hen_count * inputs.eggs_per_hen_week);
}

export function reviewCalculation(saved: SavedCalculation, eggs: Egg[], today: string) {
  const dates = Array.from({ length: 7 }, (_, i) => addDaysIso(saved.started_on, i)!);
  const reviewOn = addDaysIso(saved.started_on, 7)!;
  const due = today >= reviewOn;
  const days = new Set<string>();
  const invalidDays = new Set<string>();
  let total = 0;
  let syncing = false;
  for (const egg of eggs) {
    // Hen-only entries have no historical flock membership. Never guess.
    if (!dates.includes(egg.date) || egg.date > today || (saved.flock_id && egg.flock_id !== saved.flock_id)) continue;
    if (egg.pending) { syncing = true; continue; }
    if (!Number.isInteger(egg.count) || egg.count < 0) {
      invalidDays.add(egg.date);
      continue;
    }
    days.add(egg.date);
    total += egg.count;
  }
  // A second entry (including a logged zero) cannot validate an incomplete day.
  for (const day of invalidDays) days.delete(day);
  const invalid = dates.find(day => invalidDays.has(day));
  const missing = dates.find(day => day <= today && !days.has(day) && !invalidDays.has(day));
  return { due, reviewOn, missing, invalid, syncing, days: days.size, last: dates[6],
    actual: due && !syncing && days.size === 7 ? total : null };
}
