// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

it('preserves verified feed links on inserts/upserts and rebuilds only an explicitly cleared link', async () => {
  const db = new PGlite();
  const advertiser = '00000000-0000-4000-8000-000000000001';
  try {
    await db.exec(`
      CREATE TABLE affiliate_products (id int PRIMARY KEY, advertiser_id uuid, product_url text, affiliate_url text, updated_at timestamptz);
      CREATE FUNCTION build_affiliate_url(uuid, text) RETURNS text LANGUAGE sql AS $$ SELECT 'https://legacy.example/?url=' || $2 $$;
    `);
    await db.exec(await readFile('supabase/migrations/20261210073421_preserve_verified_affiliate_links.sql', 'utf8'));
    await db.exec(`CREATE TRIGGER tr_affiliate_url BEFORE INSERT OR UPDATE OF product_url, advertiser_id ON affiliate_products FOR EACH ROW EXECUTE FUNCTION update_affiliate_url()`);
    const feed = 'https://do.p-lindberg.se/t/t?a=1954027468&as=2056181186&cupa_sku=123&url=https://www.p-lindberg.se/product';
    await db.query('INSERT INTO affiliate_products VALUES (1,$1,$2,$3,now())', [advertiser, 'https://www.p-lindberg.se/product', feed]);
    expect((await db.query('SELECT affiliate_url FROM affiliate_products WHERE id=1')).rows).toEqual([{ affiliate_url: feed }]);
    await db.query('INSERT INTO affiliate_products VALUES (1,$1,$2,$3,now()) ON CONFLICT(id) DO UPDATE SET advertiser_id=excluded.advertiser_id,product_url=excluded.product_url,affiliate_url=excluded.affiliate_url', [advertiser, 'https://www.p-lindberg.se/product', feed]);
    expect((await db.query('SELECT affiliate_url FROM affiliate_products WHERE id=1')).rows).toEqual([{ affiliate_url: feed }]);
    // ProductUrl may change while a feed's SKU-based tracking link is stable.
    await db.query('INSERT INTO affiliate_products VALUES (1,$1,$2,$3,now()) ON CONFLICT(id) DO UPDATE SET advertiser_id=excluded.advertiser_id,product_url=excluded.product_url,affiliate_url=excluded.affiliate_url', [advertiser, 'https://www.p-lindberg.se/new-slug', feed]);
    expect((await db.query('SELECT affiliate_url FROM affiliate_products WHERE id=1')).rows).toEqual([{ affiliate_url: feed }]);
    const nextFeed = 'https://addrevenue.io/t?c=3467121&a=984666&url=https://merchant.example/new';
    await db.query('UPDATE affiliate_products SET product_url=$1,affiliate_url=$2 WHERE id=1', ['https://merchant.example/new', nextFeed]);
    expect((await db.query('SELECT affiliate_url FROM affiliate_products WHERE id=1')).rows).toEqual([{ affiliate_url: nextFeed }]);
    await db.query('UPDATE affiliate_products SET product_url=$1,affiliate_url=NULL WHERE id=1', ['https://merchant.example/newer']);
    expect((await db.query('SELECT affiliate_url FROM affiliate_products WHERE id=1')).rows).toEqual([{ affiliate_url: 'https://legacy.example/?url=https://merchant.example/newer' }]);
  } finally { await db.close(); }
});
