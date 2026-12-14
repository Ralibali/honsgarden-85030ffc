// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { escapeHtml } from '../../supabase/functions/_shared/html';

const seller = '00000000-0000-4000-8000-000000000001';
const buyer = '00000000-0000-4000-8000-000000000002';
const listing = '00000000-0000-4000-8000-000000000010';
const hostile = '<a href="https://evil.example">Klicka & få pengarna</a>';
let db: PGlite;

const migration = (name: string) => readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');
async function lastEmail() {
  const { rows } = await db.query<{ payload: { html: string; text: string; to: string } }>(
    'select payload from sent_emails order by id desc limit 1');
  return rows[0].payload;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create table sent_emails(id serial primary key, queue text, payload jsonb);
    create function enqueue_email(queue_name text, payload jsonb) returns bigint language sql
      as $$insert into sent_emails(queue,payload) values(queue_name,payload) returning id::bigint$$;
    create table profiles(user_id uuid primary key, email text, display_name text, phone text);
    create table public_egg_sale_listings(id uuid primary key, user_id uuid, title text, slug text, location text, pickup_info text,
      latitude numeric, longitude numeric, price_per_pack numeric, swish_number text, swish_name text, swish_message text, is_active boolean default true);
    create table egg_sale_pickup_slots(id uuid primary key, starts_at timestamptz, ends_at timestamptz);
    create table public_egg_sale_bookings(id uuid primary key default gen_random_uuid(), listing_id uuid, seller_user_id uuid,
      customer_name text, customer_email text, packs integer, total_price_sek numeric, pickup_slot_id uuid, status text default 'reserved');
    create table egg_sale_booking_tokens(booking_id uuid, token text);
    create table marketplace_listings(id uuid primary key, title text, slug text);
    create table marketplace_messages(id uuid primary key default gen_random_uuid(), listing_id uuid, sender_user_id uuid, recipient_user_id uuid, content text);
    create table user_notifications(user_id uuid, type text, title text, body text, link text, metadata jsonb);
    insert into profiles values ('${seller}','seller@example.test','Säljare',null), ('${buyer}','buyer@example.test',$q$${hostile}$q$,null);
    insert into public_egg_sale_listings(id,user_id,title,pickup_info,price_per_pack,swish_number,swish_name,location)
      values ('${listing}','${seller}',$q$${hostile}$q$,$q$" onmouseover="x$q$,60,'123 456','<b>Swish</b>','Byn "1"');
    insert into marketplace_listings values ('${listing}',$q$${hostile}$q$,'annons');
  `);
  await db.exec(await migration('20261214230100_escape_email_html.sql'));
  await db.exec(`
    create trigger buyer_confirm after insert on public_egg_sale_bookings for each row execute function send_booking_confirmation_to_buyer();
    create trigger seller_message after insert on marketplace_messages for each row execute function notify_seller_on_marketplace_message();
  `);
}, 30000);
afterAll(() => db?.close());

describe('email HTML escaping', () => {
  it('escapes in SQL the same way as in the edge functions', async () => {
    const { rows } = await db.query<{ out: string }>('select html_escape($1) as out', [`${hostile}'`]);
    expect(rows[0].out).toBe(escapeHtml(`${hostile}'`));
    expect(escapeHtml(null)).toBe('');
  });

  it('keeps a booker’s name and the seller’s listing text from becoming HTML', async () => {
    await db.query(`insert into public_egg_sale_bookings(listing_id,seller_user_id,customer_name,customer_email,packs,total_price_sek)
      values($1,$2,$3,'victim@example.test',1,60)`, [listing, seller, hostile]);
    const email = await lastEmail();
    expect(email.to).toBe('victim@example.test');
    expect(email.html).not.toContain('<a href="https://evil.example"');
    expect(email.html).not.toContain('<b>Swish</b>');
    expect(email.html).not.toContain('" onmouseover="x');
    expect(email.html).toContain('Tack &lt;a href=&quot;https://evil.example&quot;&gt;Klicka &amp; få pengarna&lt;/a&gt;!');
    expect(email.html).toContain('&lt;b&gt;Swish&lt;/b&gt;');
    // Plain text is not HTML, so it keeps the characters as written.
    expect(email.text).toContain(`Tack ${hostile}!`);
  });

  it('keeps a buyer’s message from becoming HTML in the seller’s email', async () => {
    await db.query('insert into marketplace_messages(listing_id,sender_user_id,recipient_user_id,content) values($1,$2,$3,$4)',
      [listing, buyer, seller, hostile]);
    const email = await lastEmail();
    expect(email.to).toBe('seller@example.test');
    expect(email.html).not.toContain('<a href="https://evil.example"');
    expect(email.html.match(/&lt;a href=&quot;https:\/\/evil\.example&quot;&gt;/g)?.length).toBe(3);
  });
});

describe('email escaping rollback', () => {
  it('restores the previous functions and drops html_escape', async () => {
    await db.exec(await readFile(new URL('../../supabase/rollback/20261214230100_escape_email_html.rollback.sql', import.meta.url), 'utf8'));
    const { rows } = await db.query<{ n: number }>(`select count(*)::int n from pg_proc where proname='html_escape'`);
    expect(rows[0].n).toBe(0);
    await db.query(`insert into public_egg_sale_bookings(listing_id,seller_user_id,customer_name,customer_email,packs,total_price_sek)
      values($1,$2,'Anna','anna@example.test',1,60)`, [listing, seller]);
    expect((await lastEmail()).html).toContain('Tack Anna!');
  });
});
