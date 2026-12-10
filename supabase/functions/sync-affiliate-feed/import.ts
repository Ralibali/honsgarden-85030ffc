import { parseDelimited, type FeedRow } from './csv.ts';
import { isRelevantAddRevenue, mapAddRevenueProduct, type FeedAdvertiser } from './addrevenue.ts';
import { isRelevantAdtraction, mapAdtractionProduct } from './adtraction.ts';
import { isAwinFeedUrl, isRelevantAwin, mapAwinProduct } from './awin.ts';

function requireColumns(rows: FeedRow[], columns: string[]) {
  if (rows.length === 0) throw new Error('Empty feed; previous catalog retained. Review the feed before retrying.');
  if (columns.some((name) => !Object.prototype.hasOwnProperty.call(rows[0], name))) {
    throw new Error('Unexpected feed columns or delimiter; previous catalog retained.');
  }
}

function isWebUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

/** Fail closed before any writes when an empty/malformed feed looks like a purge. */
export function parseAffiliateFeed(text: string, advertiser: FeedAdvertiser, timestamp: string): Record<string, unknown>[] {
  let records: Record<string, unknown>[];
  if (isAwinFeedUrl(advertiser.product_feed_url)) {
    const rows = parseDelimited(text, ',');
    requireColumns(rows, ['product_name', 'aw_deep_link']);
    records = rows.filter((row) => (row.aw_product_id || row.merchant_product_id) && isRelevantAwin(row))
      .map((row) => mapAwinProduct(row, advertiser.id, timestamp));
  } else if (new URL(advertiser.product_feed_url).hostname === 'addrevenue.io') {
    const rows = parseDelimited(text, ';');
    requireColumns(rows, ['id', 'title', 'link']);
    records = rows.filter((row) => row.id && isRelevantAddRevenue(row, advertiser.slug))
      .map((row) => mapAddRevenueProduct(row, advertiser, timestamp));
  } else {
    const rows = parseDelimited(text, '\t', "'");
    requireColumns(rows, ['SKU', 'Name', 'Price', 'Instock', 'ImageUrl', 'TrackingUrl']);
    records = rows.filter((row) => row.SKU && isRelevantAdtraction(row))
      .map((row) => mapAdtractionProduct(row, advertiser.id, timestamp));
  }
  records = records.filter((record) => isWebUrl(record.image_url) && isWebUrl(record.affiliate_url));
  if (records.length === 0) {
    throw new Error('No eligible products with image and tracking link; previous catalog retained. Manual review required.');
  }
  return records;
}

type WriteResult = { error: { message?: string } | null };
type ProductWriter = {
  from(table: 'affiliate_products'): {
    upsert(records: Record<string, unknown>[], options: { onConflict: string }): PromiseLike<WriteResult>;
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): { lt(column: string, value: string): PromiseLike<WriteResult> };
    };
  };
};

export async function saveAffiliateRecords(client: ProductWriter, advertiserId: string, records: Record<string, unknown>[], timestamp: string) {
  if (records.length === 0) throw new Error('Empty import rejected; previous catalog retained.');
  for (let index = 0; index < records.length; index += 200) {
    const { error } = await client.from('affiliate_products').upsert(records.slice(index, index + 200), { onConflict: 'advertiser_id,external_id' });
    if (error) throw new Error(`Product import failed: ${error.message ?? 'database error'}`);
  }
  const { error } = await client.from('affiliate_products')
    .update({ in_stock: false, updated_at: timestamp })
    .eq('advertiser_id', advertiserId)
    .lt('last_scraped_at', timestamp);
  if (error) throw new Error(`Stock update failed: ${error.message ?? 'database error'}`);
}

export function importResult(summary: Record<string, unknown>[]) {
  const ok = summary.length > 0 && summary.every((result) => !result.error);
  return { ok, status: ok ? 200 : summary.length === 0 ? 404 : 502 };
}
