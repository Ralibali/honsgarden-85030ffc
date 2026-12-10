// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { importResult, parseAffiliateFeed, saveAffiliateRecords } from '../../supabase/functions/sync-affiliate-feed/import';
import { isRelevantAdtraction } from '../../supabase/functions/sync-affiliate-feed/adtraction';
import { isSuitableAutomaticAffiliateProduct } from '../../supabase/functions/_shared/affiliateProductEligibility';
import { parseDelimited } from '../../supabase/functions/sync-affiliate-feed/csv';

const advertiser = { id: 'advertiser-1', slug: 'p-lindberg', product_feed_url: 'https://adtraction.com/productfeed.htm?format=CSV' };
const timestamp = '2026-12-10T08:00:00Z';
const columns = ['SKU', 'Name', 'Description', 'Category', 'Price', 'OriginalPrice', 'Currency', 'Instock', 'ImageUrl', 'ProductUrl', 'TrackingUrl'];
const item = { SKU: 'drink-1', Name: 'Vattenautomat för höns', Description: 'Vatten till hönsgården', Category: 'Fjäderfä', Price: '199', OriginalPrice: '249', Currency: 'SEK', Instock: 'yes', ImageUrl: 'https://merchant.example/image.jpg', ProductUrl: 'https://merchant.example/water', TrackingUrl: 'https://do.p-lindberg.se/t/t?a=1954027468&as=2056181186&cupa_sku=drink-1' };

function feed(rows = [item], delimiter = '\t') {
  const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
  return [columns, ...rows.map((row) => columns.map((column) => row[column as keyof typeof row]))]
    .map((row) => row.map(quote).join(delimiter)).join('\n');
}

describe('affiliate import preflight', () => {
  it('does not swallow subsequent products after literal apostrophes in feed text', () => {
    const text = "'SKU'\t'Name'\t'Description'\n'one'\t'Spare part'\t'Fits the 1970\"'-1980\"'model and Farmer\"'s part'\n" +
      "'two'\t'Foderautomat'\t'För höns'\n'four'\t'Vattenautomat'\t'För höns'";
    const rows = parseDelimited(text, '\t', "'");
    expect(rows.map((row) => row.SKU)).toEqual(['one', 'two', 'four']);
    expect(rows[1]).toEqual({ SKU: 'two', Name: 'Foderautomat', Description: 'För höns' });
  });

  it('keeps multiline fields, escaped quotes and BOM-prefixed headers', () => {
    expect(parseDelimited('\uFEFF"id","name"\r\n"one","Water ""Auto""\n5 l"\r\n"two","Feed"', ','))
      .toEqual([{ id: 'one', name: 'Water "Auto"\n5 l' }, { id: 'two', name: 'Feed' }]);
  });

  it.each(["'SKU'\t'Name'\n'one'\t'Unfinished", "'SKU'\t'Name'\n'one'\t'Name'\t'Unexpected column'"])(
    'rejects structurally malformed data instead of treating a partial catalog as complete', (text) => {
      expect(() => parseDelimited(text, '\t', "'")).toThrow(/previous catalog retained/);
    },
  );

  it('imports verified tracking links and current values from a valid quoted TSV', () => {
    const records = parseAffiliateFeed(feed(), advertiser, timestamp);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ external_id: item.SKU, affiliate_url: item.TrackingUrl, in_stock: true, last_scraped_at: timestamp, price: '199 kr' });
  });

  it.each(['', '<html>Feed unavailable</html>', feed([], '\t'), feed([item], ';')])('rejects empty or wrong-format content before catalog writes', (text) => {
    expect(() => parseAffiliateFeed(text, advertiser, timestamp)).toThrow(/previous catalog retained/);
  });

  it('refuses to retire the catalog when a valid feed contains no eligible products', () => {
    expect(() => parseAffiliateFeed(feed([{ ...item, Name: 'Bilvård', Description: 'Tvätta din bil', Category: 'Bil' }]), advertiser, timestamp)).toThrow(/Manual review required/);
    expect(() => parseAffiliateFeed(feed([{ ...item, TrackingUrl: '' }]), advertiser, timestamp)).toThrow(/previous catalog retained/);
  });

  it('accepts a real sold-out catalog without inventing inventory', () => {
    const records = parseAffiliateFeed(feed([{ ...item, Instock: 'no' }]), advertiser, timestamp);
    expect(records).toHaveLength(1);
    expect(records[0].in_stock).toBe(false);
  });

  it('supports escaped quotes and decoded Swedish product entities', () => {
    const records = parseAffiliateFeed(feed([{ ...item, Name: "Vattenautomat 'Liten' för h&ouml;ns", Description: '', Category: '' }]), advertiser, timestamp);
    expect(records[0].name).toBe("Vattenautomat 'Liten' för höns");
  });
});

describe('automatic product scope', () => {
  it.each(['Bultpistol för höns', 'Slaktkniv för fjäderfä', 'Löspatroner till bultpistol', 'Råttgift för hönshus', 'Insektsmedel för höns', 'Avmaskningsmedel för fjäderfä', 'Läkemedel för höns', 'Luftgevär vid hönsgård'])('excludes %s even with poultry keywords', (name) => {
    expect(isRelevantAdtraction({ Name: name })).toBe(false);
    expect(isSuitableAutomaticAffiliateProduct(name)).toBe(false);
  });

  it.each(['Hönshus', 'Foderautomat för höns', 'Foder för slaktkycklingar', 'Giftfri vattenautomat för höns'])('keeps ordinary poultry products such as %s', (name) => {
    expect(isRelevantAdtraction({ Name: name })).toBe(true);
  });
});

function writer() {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const lt = vi.fn().mockResolvedValue({ error: null });
  const eq = vi.fn(() => ({ lt }));
  const update = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ upsert, update }));
  return { client: { from }, upsert, update, eq, lt };
}

describe('catalog writes and import status', () => {
  it('does no writes on an empty import', async () => {
    const w = writer();
    await expect(saveAffiliateRecords(w.client, advertiser.id, [], timestamp)).rejects.toThrow(/previous catalog retained/);
    expect(w.client.from).not.toHaveBeenCalled();
  });

  it('never retires prior stock after a failed upsert', async () => {
    const w = writer();
    w.upsert.mockResolvedValueOnce({ error: { message: 'write denied' } });
    await expect(saveAffiliateRecords(w.client, advertiser.id, [item], timestamp)).rejects.toThrow('Product import failed');
    expect(w.update).not.toHaveBeenCalled();
  });

  it('reports a stock-update failure instead of claiming a complete success', async () => {
    const w = writer();
    w.lt.mockResolvedValueOnce({ error: { message: 'write denied' } });
    await expect(saveAffiliateRecords(w.client, advertiser.id, [item], timestamp)).rejects.toThrow('Stock update failed');
    expect(w.eq).toHaveBeenCalledWith('advertiser_id', advertiser.id);
    expect(w.lt).toHaveBeenCalledWith('last_scraped_at', timestamp);
  });

  it('batches new products before retiring old rows', async () => {
    const w = writer();
    await saveAffiliateRecords(w.client, advertiser.id, Array.from({ length: 401 }, (_, id) => ({ external_id: String(id) })), timestamp);
    expect(w.upsert.mock.calls.map(([rows]) => rows.length)).toEqual([200, 200, 1]);
    expect(w.update).toHaveBeenCalledTimes(1);
  });

  it('returns a failed overall result when any merchant failed or none were configured', () => {
    expect(importResult([{ slug: 'p-lindberg', matched: 20 }])).toEqual({ ok: true, status: 200 });
    expect(importResult([{ slug: 'p-lindberg', matched: 20 }, { slug: 'bonden', error: 'feed 400' }])).toEqual({ ok: false, status: 502 });
    expect(importResult([])).toEqual({ ok: false, status: 404 });
  });
});
