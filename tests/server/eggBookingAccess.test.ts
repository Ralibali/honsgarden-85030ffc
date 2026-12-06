// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const seller = '00000000-0000-4000-8000-000000000001';
const stranger = '00000000-0000-4000-8000-000000000002';
const listing = '00000000-0000-4000-8000-000000000010';
const otherListing = '00000000-0000-4000-8000-000000000011';
let db: PGlite;
let injectedSlot: string;
const migration = (name: string) => readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');

async function as(role: string, user = '') {
  await db.exec(`reset role;set role ${role};select set_config('request.jwt.claim.sub','${user}',false);`);
}
async function addSlot(listingId = listing, owner = seller) {
  return (await db.query<{ id: string }>(`insert into egg_sale_pickup_slots(listing_id,seller_user_id,starts_at,ends_at,max_bookings)
    values($1,$2,now()+interval '1 day',now()+interval '25 hours',100) returning id`, [listingId, owner])).rows[0].id;
}
async function addOrder(status = 'reserved', payment = 'unpaid', historicalPickup = false, slot: string | null = null) {
  await as('postgres');
  const selectedSlot = slot ?? (await db.query<{ id: string }>('select id from egg_sale_pickup_slots where listing_id=$1 and is_active and starts_at>now() order by id limit 1', [listing])).rows[0]?.id ?? null;
  const { rows } = await db.query<{ id: string }>(`insert into public_egg_sale_bookings(listing_id,seller_user_id,customer_name,customer_email,packs,pickup_slot_id)
    values($1,$2,'Testkund','buyer@example.test',1,$3) returning id`, [listing, seller, selectedSlot]);
  await db.query(`update public_egg_sale_bookings set status=$2,payment_status=$3,
    picked_up_at=case when $4 then now() else null end where id=$1`, [rows[0].id, status, payment, historicalPickup || status === 'picked_up']);
  const token = (await db.query<{ token: string }>('select token from egg_sale_booking_tokens where booking_id=$1', [rows[0].id])).rows[0].token;
  return { id: rows[0].id, token };
}
async function cancel(token: string, legacy = false) {
  return (await db.query<{ result: { ok: boolean; reason?: string } }>(`select ${legacy ? 'cancel_booking_by_token' : 'cancel_order_by_token'}($1) result`, [token])).rows[0].result;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
    create table profiles(user_id uuid,email text,display_name text);
    create table public_egg_sale_listings(id uuid primary key,user_id uuid not null,is_active boolean default true,sold_out_manually boolean default false,packs_available integer,price_per_pack numeric,price_tiers jsonb,eggs_per_pack integer default 12,slug text,title text,location text,pickup_info text,latitude numeric,longitude numeric,swish_number text,swish_name text,swish_message text);
    create table egg_sale_pickup_slots(id uuid primary key default gen_random_uuid(),listing_id uuid references public_egg_sale_listings(id),seller_user_id uuid,starts_at timestamptz,ends_at timestamptz,label text,max_bookings integer,current_bookings integer default 0,is_active boolean default true);
    create table public_egg_sale_bookings(id uuid primary key default gen_random_uuid(),listing_id uuid not null references public_egg_sale_listings(id),seller_user_id uuid,customer_name text,customer_phone text,customer_email text,customer_message text,packs integer,status text default 'reserved',payment_status text default 'unpaid',pickup_slot_id uuid,pickup_person_name text,pickup_person_phone text,created_at timestamptz default now(),updated_at timestamptz default now(),confirmed_at timestamptz,paid_at timestamptz,packed_at timestamptz,picked_up_at timestamptz,cancelled_at timestamptz,no_show_at timestamptz,refunded_at timestamptz);
    create table egg_sale_booking_tokens(id uuid default gen_random_uuid(),booking_id uuid unique references public_egg_sale_bookings(id),token text unique default replace(gen_random_uuid()::text,'-',''),used_at timestamptz);
    create table egg_sale_booking_events(id uuid default gen_random_uuid(),booking_id uuid,listing_id uuid,seller_user_id uuid,event_type text,old_status text,new_status text,actor text,metadata jsonb,created_at timestamptz default now());
    alter table egg_sale_booking_tokens enable row level security;
    alter table public_egg_sale_bookings enable row level security;
    alter table egg_sale_pickup_slots enable row level security;
    grant select on public_egg_sale_listings to anon,authenticated;
    grant all on egg_sale_pickup_slots to authenticated;
    grant select on egg_sale_pickup_slots to anon;
    grant all on public_egg_sale_bookings to anon,authenticated;
    insert into public_egg_sale_listings(id,user_id,packs_available,price_per_pack) values('${listing}','${seller}',1000,60),('${otherListing}','${stranger}',1000,60);
  `);
  const original = await migration('20260607120058_a4935968-fad7-4f3c-b737-15dad29a1843.sql');
  await db.exec(original.slice(original.indexOf('CREATE POLICY "Public reads active slots'), original.indexOf('CREATE TRIGGER trg_pickup_slots_updated_at')));
  await db.exec(original.slice(original.indexOf('CREATE OR REPLACE FUNCTION public.adjust_slot_count_on_booking()'), original.indexOf('-- 7. Verified')));
  await db.exec(await migration('20260610053549_85a2524b-9b96-4270-99a3-74b60087e354.sql'));
  const portal = await migration('20260622061904_5588afc3-0148-44ec-9723-70211b22cb7b.sql');
  await db.exec(portal.slice(portal.indexOf('-- 3b.')));
  await db.exec(await migration('20261007171618_atomic_egg_orders.sql'));
}, 30000);
afterAll(() => db?.close());

describe('before the access migration', () => {
  it('lets the legacy endpoint cancel an already collected order', async () => {
    const order = await addOrder('picked_up', 'paid');
    await as('anon');
    expect(await cancel(order.token, true)).toEqual({ ok: true });
    await as('postgres');
    const row = (await db.query<{ status: string; picked_up_at: string }>('select status,picked_up_at from public_egg_sale_bookings where id=$1', [order.id])).rows[0];
    expect(row.status).toBe('cancelled');
    expect(row.picked_up_at).toBeTruthy();
  });
  it('lets another seller attach a pickup time to a public listing they do not own', async () => {
    await as('authenticated', stranger);
    injectedSlot = await addSlot(listing, stranger);
    await as('anon');
    const { rows } = await db.query<{ result: { id: string } }>('select create_egg_order($1,$2,$3::jsonb,1,60,$4) result', [
      crypto.randomUUID(), listing, JSON.stringify({ name: 'Testkund', phone: '0701234567', email: 'buyer@example.test' }), injectedSlot,
    ]);
    expect(rows[0].result.id).toBeTruthy();
  });
});

describe('after the access migration', () => {
  beforeAll(async () => { await as('postgres'); await db.exec(await migration('20261205183000_egg_booking_access_guards.sql')); });

  it('deactivates an inconsistent old slot and rejects both foreign inserts and moves', async () => {
    await as('postgres');
    expect((await db.query<{ is_active: boolean }>('select is_active from egg_sale_pickup_slots where id=$1', [injectedSlot])).rows[0].is_active).toBe(false);
    await as('authenticated', stranger);
    await expect(addSlot(listing, stranger)).rejects.toThrow(/row-level security/);
    const own = await addSlot(otherListing, stranger);
    await expect(db.query('update egg_sale_pickup_slots set listing_id=$1 where id=$2', [listing, own])).rejects.toThrow(/row-level security/);
    await db.query('update egg_sale_pickup_slots set label=$1 where id=$2', ['Egen tid', own]);
    expect((await db.query<{ label: string }>('select label from egg_sale_pickup_slots where id=$1', [own])).rows[0].label).toBe('Egen tid');
  });

  it.each(['picked_up', 'no_show', 'refunded'])('keeps physical status %s closed through both cancellation endpoints', async status => {
    const order = await addOrder(status, 'paid');
    await as('anon');
    expect(await cancel(order.token)).toEqual({ ok: false, reason: 'not_cancellable' });
    expect(await cancel(order.token, true)).toEqual({ ok: false, reason: 'not_cancellable' });
  });

  it('protects historical pickup timestamps even when the status says paid', async () => {
    const order = await addOrder('paid', 'paid', true);
    await as('anon');
    expect(await cancel(order.token, true)).toEqual({ ok: false, reason: 'not_cancellable' });
  });

  it.each([['paid', 'paid'], ['packed', 'paid'], ['packed', 'refunded']])('can cancel %s with payment %s without changing that payment', async (status, payment) => {
    const order = await addOrder(status, payment);
    await as('anon');
    expect(await cancel(order.token, true)).toEqual({ ok: true });
    expect(await cancel(order.token, true)).toEqual({ ok: false, reason: 'used' });
    expect(await cancel(order.token)).toEqual({ ok: false, reason: 'already_cancelled' });
    await as('postgres');
    expect((await db.query('select status,payment_status from public_egg_sale_bookings where id=$1', [order.id])).rows[0]).toEqual({ status: 'cancelled', payment_status: payment });
    expect((await db.query('select * from egg_sale_booking_events where booking_id=$1', [order.id])).rows).toHaveLength(1);
  });

  it('returns the established invalid JSON response for a missing token', async () => {
    await as('anon');
    expect(await cancel('missing-token')).toEqual({ ok: false, reason: 'invalid' });
    expect(await cancel('missing-token', true)).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(['reserved', 'paid'])('keeps a used legacy token spent after the order is restored to %s', async status => {
    const order = await addOrder(status, status === 'paid' ? 'paid' : 'unpaid');
    await db.query('update egg_sale_booking_tokens set used_at=now() where booking_id=$1', [order.id]);
    await as('anon');
    expect(await cancel(order.token, true)).toEqual({ ok: false, reason: 'used' });
    await as('postgres');
    expect((await db.query('select status from public_egg_sale_bookings where id=$1', [order.id])).rows[0]).toEqual({ status });
    expect((await db.query('select * from egg_sale_booking_events where booking_id=$1', [order.id])).rows).toHaveLength(0);
  });

  it('releases a slot once while keeping the paid amount separate from cancellation', async () => {
    await as('postgres');
    const slot = await addSlot();
    const order = await addOrder('paid', 'paid', false, slot);
    await as('anon');
    expect(await cancel(order.token, true)).toEqual({ ok: true });
    expect(await cancel(order.token, true)).toEqual({ ok: false, reason: 'used' });
    await as('postgres');
    expect((await db.query('select current_bookings from egg_sale_pickup_slots where id=$1', [slot])).rows[0]).toEqual({ current_bookings: 0 });
    expect((await db.query('select payment_status from public_egg_sale_bookings where id=$1', [order.id])).rows[0]).toEqual({ payment_status: 'paid' });
  });

  it.each(['picked_up', 'no_show', 'refunded'])('does not reschedule a terminal %s order', async status => {
    const order = await addOrder(status);
    await as('postgres');
    const slot = await addSlot();
    await as('anon');
    const result = (await db.query<{ result: unknown }>('select reschedule_order_by_token($1,$2) result', [order.token, slot])).rows[0].result;
    expect(result).toEqual({ ok: false, reason: 'not_reschedulable' });
  });
});
