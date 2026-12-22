// The text-file receipt is returned only after the notice is durably recorded.
export const product = 'Hönsgården Premium';
const origins = new Set(['https://honsgarden.se', 'https://www.honsgarden.se', 'https://honsgarden.app', 'https://www.honsgarden.app']);
const validId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export type Notice = {
  request_id: string;
  customer_name: string;
  agreement: string;
  product: string;
  statement: string;
  receipt_format: 'text-file';
};
export type RecordNotice = (notice: Notice) => Promise<string | null>;

function field(x: unknown, length: number) {
  if (typeof x !== 'string' || x.length > length || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(x)) return '';
  return x.trim();
}

export async function receive(request: Request, record: RecordNotice, permitted: () => boolean) {
  const origin = request.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': origins.has(origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store', 'Vary': 'Origin',
  };
  const error = (status: number) => Response.json({ received: false }, { status, headers });
  if (!origins.has(origin)) return error(403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return error(405);
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') return error(415);
  if (!permitted()) return error(429);
  if (Number(request.headers.get('content-length')) > 4096) return error(413);
  let input;
  try {
    const reader = request.body?.getReader();
    if (!reader) return error(400);
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) { await reader.cancel(); return error(413); }
      chunks.push(value);
    }
    const raw = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { raw.set(chunk, offset); offset += chunk.byteLength; }
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch { return error(400); }
  const customer_name = field(input?.name, 120);
  const agreement = field(input?.agreement, 240);
  const request_id = field(input?.id, 36);
  if (!validId.test(request_id) || !customer_name || !agreement ||
      input?.confirmed !== true || input?.format !== 'text-file' || input?.product !== product) return error(400);
  const en = input.language === 'en';
  const statement = en
    ? 'I hereby withdraw from the agreement for ' + product + '. ' + agreement
    : 'Jag frånträder härmed avtalet om ' + product + '. ' + agreement;
  const notice: Notice = { request_id, customer_name, agreement, product, statement, receipt_format: 'text-file' };
  try {
    const received = await record(notice);
    if (!received || !Number.isFinite(Date.parse(received))) return error(503);
    const time = new Date(received).toISOString();
    const receipt = [
      en ? 'Acknowledgement of withdrawal' : 'Mottagningsbevis för ångermeddelande',
      'Aurora Media AB · honsgarden.se',
      (en ? 'Received (UTC) ' : 'Mottaget (UTC) ') + time,
      (en ? 'Reference ' : 'Referens ') + request_id,
      (en ? 'Name ' : 'Namn ') + customer_name,
      statement,
      en ? 'This confirms receipt of your notice. Any refund is processed separately.'
        : 'Vi har tagit emot meddelandet. Eventuell återbetalning hanteras separat.',
    ].join('\n');
    return Response.json({ received: true, id: request_id, receipt, receivedAt: time }, { headers });
  } catch { return error(503); }
}
