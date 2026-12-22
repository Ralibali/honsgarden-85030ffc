import { createClient } from 'npm:@supabase/supabase-js@2';
import { receive, type RecordNotice } from './handler.ts';

// Burst protection per running worker. Use gateway-wide throttling as well.
// No IP, free-text content or customer identifiers are written to logs.
const bursts = new Map<string, { until: number; count: number }>();
function allow(req: Request) {
  const now = Date.now();
  const address = req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim().slice(0, 64) || 'unknown';
  if (bursts.size >= 1000) {
    for (const [k,v] of bursts) if (now >= v.until) bursts.delete(k);
    if (bursts.size >= 1000 && !bursts.has(address)) return false;
  }
  const previous = bursts.get(address);
  const entry = previous && previous.until > now ? previous : { until: now + 60000, count: 0 };
  bursts.set(address, entry);
  return ++entry.count <= 20;
}

const record: RecordNotice = async (notice) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await db.from('web_withdrawal_notices').insert(notice).select('received_at').single();
  if (!result.error) return result.data.received_at;
  // A retry after a lost response must produce the original time. Never return another notice.
  if (result.error.code !== '23505') return null;
  const { data, error } = await db.from('web_withdrawal_notices')
    .select('received_at, customer_name, agreement, product, statement, receipt_format')
    .eq('request_id', notice.request_id).single();
  if (error || data.customer_name !== notice.customer_name || data.agreement !== notice.agreement ||
      data.product !== notice.product || data.statement !== notice.statement || data.receipt_format !== notice.receipt_format) return null;
  return data.received_at;
};

Deno.serve((request) => receive(request, record, () => allow(request)));

