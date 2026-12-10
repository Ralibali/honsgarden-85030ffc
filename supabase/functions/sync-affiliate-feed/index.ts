import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { type FeedAdvertiser } from './addrevenue.ts';
import { isAwinFeedUrl, readFeedText, resolveAwinFeedUrl } from './awin.ts';
import { importResult, parseAffiliateFeed, saveAffiliateRecords } from './import.ts';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
type Client = SupabaseClient;

async function sync(client: Client, advertiser: FeedAdvertiser, timestamp: string) {
  const awin = isAwinFeedUrl(advertiser.product_feed_url);
  const feedUrl = awin ? resolveAwinFeedUrl(advertiser.product_feed_url, Deno.env.get('AWIN_API_KEY')) : advertiser.product_feed_url;
  const response = await fetch(feedUrl);
  if (!response.ok) throw new Error(`feed ${response.status}`);
  const text = await readFeedText(response);
  const records = parseAffiliateFeed(text, advertiser, timestamp);

  await saveAffiliateRecords(client, advertiser.id, records, timestamp);
  return {
    slug: advertiser.slug,
    matched: records.length,
    in_stock: records.filter((record) => record.in_stock).length,
  };
}

Deno.serve(async (request) => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  const bearer = (request.headers.get('Authorization') ?? '').replace('Bearer ', '').trim();
  const legacyAllowed = Boolean(secret) && (bearer === secret || request.headers.get('x-cron-secret') === secret);
  // Scheduled runs carry the platform-managed scheduling credential instead of CRON_SECRET.
  if (!legacyAllowed && authenticateCronRequest(request)) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const client = createClient(SUPABASE_URL, SERVICE_ROLE);
  const timestamp = new Date().toISOString();
  let slug = new URL(request.url).searchParams.get('slug');
  if (!slug) {
    // Managed schedules send the merchant in a static JSON body.
    const body = await request.json().catch(() => null);
    if (body && typeof body.slug === 'string' && /^[a-z0-9-]{1,64}$/.test(body.slug)) slug = body.slug;
  }
  let query = client.from('affiliate_advertisers')
    .select('id, slug, product_feed_url')
    .eq('is_active', true)
    .not('product_feed_url', 'is', null);
  if (slug) query = query.eq('slug', slug);

  const { data, error } = await query;
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const summary: Record<string, unknown>[] = [];
  for (const advertiser of data ?? []) {
    try { summary.push(await sync(client, advertiser as FeedAdvertiser, timestamp)); }
    catch (syncError) {
      summary.push({
        slug: advertiser.slug,
        error: syncError instanceof Error ? syncError.message : String(syncError),
      });
    }
  }

  const result = importResult(summary);
  return new Response(JSON.stringify({ ok: result.ok, timestamp, summary }, null, 2), {
    status: result.status,
    headers: { 'Content-Type': 'application/json' },
  });
});
