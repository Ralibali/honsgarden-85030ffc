import { supabase } from '@/integrations/supabase/client';
import { getFarmUserIds } from '@/lib/farmScope';
import { readSellerPages } from '@/lib/readSellerPages';
import type { FeedEggRow, FeedPurchase } from '@/lib/feedForecast';

async function ownersFor(accountId: string, signal: AbortSignal) {
  const { data, error } = await supabase.auth.getUser();
  if (error || data.user?.id !== accountId) throw new Error('Logga in igen för att hämta foderunderlaget.');
  const owners = await getFarmUserIds(accountId);
  if (signal.aborted) throw new DOMException('Hämtningen avbröts.', 'AbortError');
  return owners;
}

/** Same farm membership and stable pagination as the feed/egg journals. The
 * expected account is captured by the query, never reselected after a switch. */
export async function readFeedCostPurchases(accountId: string, signal: AbortSignal): Promise<FeedPurchase[]> {
  const owners = await ownersFor(accountId, signal);
  return readSellerPages<FeedPurchase & { id: string }>((from, to) => supabase.from('feed_records')
    .select('id,date,cost,amount_kg,feed_category,feed_type,brand,created_at')
    .in('user_id', owners).order('date', { ascending: false }).order('id')
    .range(from, to).abortSignal(signal));
}

export async function readFeedCostEggs(accountId: string, signal: AbortSignal): Promise<FeedEggRow[]> {
  const owners = await ownersFor(accountId, signal);
  return readSellerPages<FeedEggRow & { id: string }>((from, to) => supabase.from('egg_logs')
    .select('id,date,count').in('user_id', owners)
    .order('date', { ascending: false }).order('id').range(from, to).abortSignal(signal));
}
