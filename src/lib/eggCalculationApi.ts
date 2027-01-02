import { supabase } from '@/integrations/supabase/client';
import { withRequestTimeout } from '@/lib/requestTimeout';
import { todayLocal } from '@/lib/datetime';
import type { CalculationInputs, SavedCalculation } from '@/lib/eggCalculation';

export async function readCalculation(accountId: string) {
  const { data, error } = await withRequestTimeout(signal => supabase.from('egg_calculations')
    .select('*').eq('user_id', accountId).abortSignal(signal).maybeSingle());
  if (error || (data && data.user_id !== accountId)) throw new Error('Kunde inte läsa kalkylen.');
  return data;
}

export async function saveCalculation(accountId: string, draft: CalculationInputs & { draft_id: string }, previousId: string | null, target: string) {
  const { data, error } = await withRequestTimeout(signal => supabase.rpc('save_egg_calculation', {
    p_account: accountId, p_draft: draft.draft_id, p_previous: previousId, p_start: todayLocal(),
    p_flock: target === 'all' || target === 'new' ? null : target, p_create_flock: target === 'new',
    p_hens: draft.hen_count, p_rate: draft.eggs_per_hen_week, p_feed: draft.feed_cost_month,
    p_other: draft.other_cost_month, p_price: draft.egg_price,
  }).abortSignal(signal).single<SavedCalculation>());
  if (error || data?.user_id !== accountId || data.draft_id !== draft.draft_id) throw new Error('Kunde inte spara kalkylen.');
  return data;
}

export async function deleteCalculation(accountId: string, draftId: string) {
  const { data, error } = await withRequestTimeout(signal => supabase.from('egg_calculations')
    .delete().eq('user_id', accountId).eq('draft_id', draftId).select('draft_id').abortSignal(signal).single());
  if (error || data?.draft_id !== draftId) throw new Error('Kunde inte ta bort kalkylen.');
}
