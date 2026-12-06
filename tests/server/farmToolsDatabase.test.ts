// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { readdir, readFile } from "node:fs/promises";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const plan = "00000000-0000-4000-8000-000000000003";
const listing = "00000000-0000-4000-8000-000000000004";
const receipt = "00000000-0000-4000-8000-000000000005";
const stockholm = "(now() at time zone 'Europe/Stockholm')::date";
// Match CI explicitly; the override lets the whole file run against Stockholm too.
const sessionTimeZone = process.env.FARM_TOOLS_TEST_TIMEZONE ?? "UTC";
let db: PGlite;
async function scalar<T = string>(
  sql: string,
  args: unknown[] = []
): Promise<T> {
  const row = (await db.query<Record<string, T>>(sql, args)).rows[0];
  return row && Object.values(row)[0];
}
async function user(id: string) {
  await scalar("select set_config('claim.uid',$1,false)", [id]);
}

beforeAll(async () => {
  db = new PGlite();
  await scalar("select set_config('TimeZone',$1,false)", [sessionTimeZone]);
  expect(await scalar("show timezone")).toBe(sessionTimeZone);
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('claim.uid',true),'')::uuid$$;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,created_at timestamptz default now());
    create function has_farm_role_for_owner(uuid,text) returns boolean language sql as $$select $1=auth.uid()$$;
    create function has_role(uuid,text) returns boolean language sql as $$select current_setting('test.admin',true)='yes'$$;
    create table flocks(id uuid primary key default gen_random_uuid(),user_id uuid,name text);
    create table hatchings(id uuid primary key default gen_random_uuid(),user_id uuid,start_date date,expected_hatch_date date,egg_count integer,hatched_count integer default 0,status text,notes text);
    create table hatch_sessions(id uuid primary key default gen_random_uuid(),user_id uuid,flock_id uuid,name text,set_date date,expected_hatch_date date,actual_hatch_date date,eggs_set int,eggs_hatched int,status text);
    create table hens(id uuid primary key default gen_random_uuid(),user_id uuid,flock_id uuid,name text,hen_type text,breed text,is_active boolean,color text,image_url text,birth_date date,mother_id uuid,father_id uuid,hatch_session_id uuid,notes text);
    create table egg_logs(id uuid primary key default gen_random_uuid(),user_id uuid,date date,count int,notes text,hen_id uuid,flock_id uuid,created_at timestamptz default now());
    create table health_logs(id uuid primary key default gen_random_uuid(),user_id uuid,date date,type text);
    create table health_events(id uuid primary key default gen_random_uuid(),user_id uuid,hen_id uuid,flock_id uuid,event_date date,withdrawal_egg_days int,egg_safe_from date);
    create table egg_goals(id uuid primary key default gen_random_uuid(),user_id uuid,target_count int,period text,is_active boolean);
    create table test_farm_members(owner_id uuid,member_id uuid);
    create function get_farm_user_ids(owner_id uuid) returns setof uuid language sql stable as $$select $1 where $1 is not null union select m.member_id from public.test_farm_members m where m.owner_id=$1$$;
    create table public_egg_sale_listings(id uuid primary key,user_id uuid,is_active boolean,listing_kind text,eggs_per_pack int,price_per_pack numeric,price_tiers jsonb,stock_source text,packs_available int,stock_packs int,sold_out_manually boolean,created_at timestamptz default now());
    create table public_egg_sale_bookings(id uuid primary key default gen_random_uuid(),listing_id uuid,seller_user_id uuid,packs int,status text default 'reserved',payment_status text default 'unpaid',picked_up_at timestamptz,updated_at timestamptz default now(),customer_name text,customer_email text,customer_phone text,customer_message text,pickup_slot_id uuid,pickup_person_name text,pickup_person_phone text);
    create function get_public_egg_sale_reserved_packs(uuid) returns integer language sql stable as $$select coalesce(sum(packs),0)::integer from public.public_egg_sale_bookings where listing_id=$1 and status<>'cancelled'$$;
    create table egg_sales(id uuid primary key default gen_random_uuid(),user_id uuid,customer text,eggs int,amount numeric,paid boolean,sale_date date);
    create table transactions(id uuid primary key default gen_random_uuid(),user_id uuid,date date,type text,category text,amount numeric,description text);
    create table feed_records(id uuid primary key,user_id uuid,date date,feed_type text,amount_kg numeric,cost numeric);
    create table inventory_items(id uuid primary key default gen_random_uuid(),user_id uuid,category text,name text,unit text,current_quantity numeric default 0);
    create table inventory_transactions(id uuid primary key default gen_random_uuid(),user_id uuid,inventory_item_id uuid,transaction_type text,quantity numeric,cost numeric,transaction_date date,notes text);
    create function apply_inventory() returns trigger language plpgsql as $$begin update public.inventory_items set current_quantity=current_quantity+new.quantity where id=new.inventory_item_id;return new;end$$;
    create trigger apply_inventory after insert on inventory_transactions for each row execute function apply_inventory();
    create table digital_orders(product_slug text,customer_email text,status text,refunded_at timestamptz,livemode boolean);
    create table reminders(id uuid primary key default gen_random_uuid(),user_id uuid,title text,due_date date,reminder_type text,recurrence text,status text);
    insert into auth.users(id,email,email_confirmed_at) values('${owner}','owner@example.test',now()),('${other}','other@example.test',now());
  `);
  for (const file of (await readdir("supabase/migrations"))
    .filter((s) => s.startsWith("20261128") && s.endsWith(".sql"))
    .sort()) {
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  }
}, 30000);
afterEach(async () => {
  // A failed assertion in a guest check must not leak its role or session date
  // into the next database test.
  await db.exec("reset role");
  await scalar("select set_config('TimeZone',$1,false)", [sessionTimeZone]);
  await user("");
  await scalar("select set_config('test.admin','no',false)");
});
afterAll(() => db.close());

it("keeps plans separate from livestock and accepts one arrival and one explicit hatch outcome", async () => {
  await user(owner);
  await scalar("select save_flock_plan($1,$2,4,200,4000)", [plan, "Sussex"]);
  expect(await scalar("select count(*)::int from hens")).toBe(0);
  await user(other);
  await expect(
    scalar("select receive_flock_plan($1,4,'Ny flock')", [plan])
  ).rejects.toThrow();
  await user(owner);
  const flock = await scalar("select receive_flock_plan($1,4,'Ny flock')", [
    plan,
  ]);
  expect(
    await scalar("select receive_flock_plan($1,4,'Ny flock')", [plan])
  ).toBe(flock);
  const hatch = await scalar(
    `insert into hatchings(user_id,start_date,expected_hatch_date,egg_count,status) values(auth.uid(),${stockholm}-24,${stockholm}-3,6,'incubating') returning id`
  );
  expect(
    await scalar("select outcome_date from hatchings where id=$1", [hatch])
  ).toBeNull();
  await expect(
    scalar(
      `select confirm_hatch_outcome($1,7,${stockholm},$2,null,null,true)`,
      [hatch, flock]
    )
  ).rejects.toThrow();
  const session = await scalar(
    `select confirm_hatch_outcome($1,2,${stockholm},$2,null,null,true)`,
    [hatch, flock]
  );
  expect(
    await scalar(
      `select confirm_hatch_outcome($1,2,${stockholm},$2,null,null,true)`,
      [hatch, flock]
    )
  ).toBe(session);
  expect(
    await scalar("select count(*)::int from hens where hen_type='chick'")
  ).toBe(2);
  expect(await scalar("select count(*)::int from hens")).toBe(6);
});

it("reserves only whole packs, returns cancellations and journals a paid pickup exactly once", async () => {
  await user(owner);
  await db.query(
    "insert into public_egg_sale_listings(id,user_id,is_active,listing_kind,eggs_per_pack,price_per_pack) values($1,$2,true,'full',6,30)",
    [listing, owner]
  );
  await scalar(`select configure_egg_basket(${stockholm},20,2,$1)`, [listing]);
  expect(await scalar("select publish_basket_packs()")).toBe(3);
  const book = () =>
    scalar(
      "insert into public_egg_sale_bookings(listing_id,packs,customer_name) values($1,2,'Kund') returning id",
      [listing]
    );
  const first = await book();
  expect(await scalar("select basket_listing_packs($1)", [listing])).toBe(1);
  await expect(book()).rejects.toThrow();
  await db.query(
    "update public_egg_sale_bookings set status='cancelled' where id=$1",
    [first]
  );
  expect(await scalar("select basket_listing_packs($1)", [listing])).toBe(3);
  const request = "00000000-0000-4000-8000-000000000098";
  const retry = () =>
    db.query(
      "insert into public_egg_sale_bookings(listing_id,packs,customer_name,basket_request_id,basket_amount) values($1,2,'Kund',$2,60) returning id",
      [listing, request]
    );
  const id = (await retry()).rows[0].id;
  expect((await retry()).rows).toHaveLength(0);
  await expect(
    db.query(
      "insert into public_egg_sale_bookings(listing_id,packs,customer_name,basket_request_id,basket_amount) values($1,1,'Annan',$2,30)",
      [listing, request]
    )
  ).rejects.toThrow();
  await db.query(
    "update public_egg_sale_bookings set status='picked_up',payment_status='paid' where id=$1",
    [id]
  );
  await db.query(
    "update public_egg_sale_bookings set payment_status='paid' where id=$1",
    [id]
  );
  expect(
    await scalar(
      "select count(*)::int from egg_sales where source_booking_id=$1",
      [id]
    )
  ).toBe(1);
  expect(
    await scalar(
      "select coalesce(sum(amount),0)::int from transactions where type='income'"
    )
  ).toBe(60);
  expect(await scalar("select (my_egg_basket()->>'available')::int")).toBe(6);
  await expect(
    scalar(
      `insert into egg_sales(user_id,eggs,sale_date) values(auth.uid(),7,${stockholm}) returning id`
    )
  ).rejects.toThrow();
  await expect(
    db.query("delete from egg_sales where source_booking_id=$1", [id])
  ).rejects.toThrow();
  await db.query(
    "update public_egg_sale_bookings set payment_status='refunded' where id=$1",
    [id]
  );
  expect(
    await scalar("select count(*)::int from transactions where type='income'")
  ).toBe(0);
});

it.each(["UTC", "Europe/Stockholm"])("bounds guest access, repeated rounds and revocation with session timezone %s", async timezone => {
  await scalar("select set_config('TimeZone',$1,false)", [timezone]);
  await user(owner);
  const day = await scalar("select " + stockholm + "::text");
  const before = await scalar<number>("select coalesce(sum(count),0)::int from egg_logs");
  const key = await scalar(
    "insert into care_passes(starts_on,ends_on,morning,evening) values($1::date,$1::date,'Vatten','Stäng') returning token",
    [day]
  );
  await db.exec("set role anon");
  try {
    expect(await scalar("select read_care_pass($1)->>'morning'", [key])).toBe(
      "Vatten"
    );
    expect(await scalar("select read_care_pass($1)->>'day'", [key])).toBe(day);
    await expect(db.query("select * from care_passes")).rejects.toThrow();
    await expect(
      scalar("select complete_care_round($1,$2::date-1,'morning',3,'')", [key, day])
    ).rejects.toThrow(/Dagen har ändrats/);
    expect(
      await scalar("select complete_care_round($1,$2::date,'morning',3,'')", [
        key, day,
      ])
    ).toBe(true);
    expect(
      await scalar("select complete_care_round($1,$2::date,'morning',3,'')", [
        key, day,
      ])
    ).toBe(false);
  } finally {
    await db.exec("reset role");
  }
  expect(await scalar("select sum(count)::int from egg_logs")).toBe(before + 3);
  await db.query("update care_passes set revoked_at=now() where token=$1", [
    key,
  ]);
  expect(await scalar("select read_care_pass($1)", [key])).toBeNull();
  await expect(
    scalar("select complete_care_round($1,$2::date,'evening',0,'')", [key, day])
  ).rejects.toThrow();
});

it("posts receipts to feed, inventory and finance atomically, and reverses removal", async () => {
  await user(owner);
  const save = () =>
    scalar(
      `select save_feed_receipt($1,'Värpfoder',${stockholm},20,175,null)`,
      [receipt]
    );
  await save();
  await save();
  expect(
    await scalar("select current_quantity::int from inventory_items")
  ).toBe(20);
  expect(
    await scalar("select sum(amount)::int from transactions where id=$1", [
      receipt,
    ])
  ).toBe(175);
  await expect(
    db.query("delete from transactions where id=$1", [receipt])
  ).rejects.toThrow();
  await db.query("delete from feed_records where id=$1", [receipt]);
  expect(
    await scalar("select current_quantity::int from inventory_items")
  ).toBe(0);
  expect(
    await scalar("select count(*)::int from transactions where id=$1", [
      receipt,
    ])
  ).toBe(0);
});

it("gates guide access, starts the calendar once and imports each handoff once", async () => {
  await user(owner);
  await expect(
    scalar(`select start_farm_program('mina-forsta-hons',${stockholm})`)
  ).rejects.toThrow(/guideköpet/);
  await expect(
    scalar(`select start_farm_program('klack-tillsammans',${stockholm}-1)`)
  ).rejects.toThrow(/Välj ett startdatum inom ett år/);
  await expect(
    scalar(`select start_farm_program('klack-tillsammans',${stockholm}+366)`)
  ).rejects.toThrow(/Välj ett startdatum inom ett år/);
  expect(
    await scalar(`select start_farm_program('klack-tillsammans',${stockholm})`)
  ).toBe(true);
  expect(
    await scalar(`select start_farm_program('klack-tillsammans',${stockholm})`)
  ).toBe(false);
  expect(await scalar("select count(*)::int from reminders")).toBe(3);
  await expect(scalar("select farm_growth_totals()")).rejects.toThrow(/Åtkomst nekad/);
  await db.query(
    "insert into digital_orders values('mina-forsta-hons','OWNER@example.test','paid',null,true)"
  );
  expect(
    await scalar(`select start_farm_program('mina-forsta-hons',${stockholm})`)
  ).toBe(true);
  await scalar("select set_config('test.admin','yes',false)");
  expect(await scalar("select farm_growth_totals()")).toMatchObject({
    accounts: 2,
    planned: 1,
    arrived: 1,
    sellers: 1,
    pickup: 1,
    repeat: 0,
  });
  await scalar("select set_config('test.admin','no',false)");
  const bird = await scalar("select id from hens where hen_type='hen' limit 1");
  const pass = await scalar("select create_hen_handoff($1,false,false)", [
    bird,
  ]);
  await expect(
    scalar("select receive_hen_handoff($1,null)", [pass])
  ).rejects.toThrow();
  await user(other);
  const newHen = await scalar("select receive_hen_handoff($1,null)", [pass]);
  expect(await scalar("select receive_hen_handoff($1,null)", [pass])).toBe(
    newHen
  );
  expect(
    await scalar("select count(*)::int from hens where user_id=$1", [other])
  ).toBe(1);
});

async function newAccount() {
  return scalar("insert into auth.users(id) values(gen_random_uuid()) returning id");
}
async function collect(
  account: string,
  offset: number,
  count: number,
  hen: string | null = null,
  flock: string | null = null
) {
  return scalar(
    "insert into egg_logs(user_id,date,count,hen_id,flock_id) values($1," +
      stockholm +
      "+$2::int,$3,$4,$5) returning id",
    [account, offset, count, hen, flock]
  );
}

it("fits logged dates including zero, pauses on stale records, and scores only a saved, completed seven-day period", async () => {
  const account = await newAccount();
  await user(account);
  const report = () =>
    scalar<import("../../src/lib/productionForecast").ForecastReport>("select egg_forecast_report()");
  await db.query(
    "insert into egg_logs(user_id,date,count) select $1," + stockholm + "-i,90 from generate_series(40,70)i",
    [account]
  );
  expect(await report()).toMatchObject({ recorded: 0, week: null, score: null });
  await db.query(
    "insert into egg_logs(user_id,date,count) select $1," + stockholm + "-i,4 from generate_series(14,27)i",
    [account]
  );
  await collect(account, -4, 0);
  await collect(account, -3, 4);
  expect(await report()).toMatchObject({ recorded: 16, recent: 2, week: null });
  await collect(account, -1, 4);
  await collect(account, -1, 2);
  const first = await report();
  expect(first.recorded).toBe(17);
  expect(first.average).toBeCloseTo(66 / 17);
  expect(first.week).not.toBeNull();
  expect(first.low!).toBeLessThanOrEqual(first.week!);
  expect(first.high!).toBeGreaterThanOrEqual(first.week!);
  expect(first.days[first.today]).toBeUndefined();
  expect(first.score).toMatchObject({ estimate: first.week, actual: null });

  // In this isolated clock fixture a genuine saved issue becomes eight days old.
  await db.query("update egg_forecast_snapshots set issued_on=issued_on-8 where user_id=$1", [account]);
  expect((await report()).score).toMatchObject({ recorded: 3, actual: null, estimate: first.week });
  for (const gap of [-7, -6, -5, -2]) await collect(account, gap, 2);
  expect((await report()).score).toMatchObject({
    recorded: 7,
    actual: 18,
    estimate: first.week,
    low: first.low,
    high: first.high,
  });
  await collect(account, -1, 10);
  expect((await report()).score).toMatchObject({ actual: 28, estimate: first.week });
  const teammate = await newAccount();
  await db.query("insert into test_farm_members values($1,$2)", [account, teammate]);
  expect((await report()).score).toMatchObject({ actual: null });
  await user(teammate);
  expect(await report()).toMatchObject({ recorded: 0, score: null });
  await db.exec("set role anon");
  try {
    await expect(db.query("select egg_forecast_report()")).rejects.toThrow();
    await expect(db.query("select * from egg_forecast_snapshots")).rejects.toThrow();
  } finally {
    await db.exec("reset role");
  }
});

it("keeps treated and uncertain plocks out of actual sale and handles late, amended and expired withdrawal records", async () => {
  const seller = await newAccount(),
    keeper = await newAccount(),
    stranger = await newAccount();
  await db.query("insert into test_farm_members values($1,$2),($2,$1)", [seller, keeper]);
  await user(seller);
  const group = await scalar("insert into flocks(user_id,name) values($1,'A') returning id", [seller]);
  const groupB = await scalar("insert into flocks(user_id,name) values($1,'B') returning id", [seller]);
  const hen = await scalar("insert into hens(user_id,flock_id) values($1,$2) returning id", [seller, group]);
  const otherHen = await scalar("insert into hens(user_id,flock_id) values($1,$2) returning id", [
    seller,
    group,
  ]);
  const page = await scalar(
    "insert into public_egg_sale_listings(id,user_id,is_active,listing_kind,eggs_per_pack,price_per_pack,packs_available,price_tiers) values(gen_random_uuid(),$1,true,'full',2,10,100,'[]') returning id",
    [seller]
  );
  await db.query("select configure_egg_basket(" + stockholm + "-10,0,0,$1)", [page]);
  const direct = await collect(seller, -3, 4, hen);
  const mixed = await collect(seller, -3, 6, null, group);
  await collect(seller, -3, 2, otherHen);
  await collect(seller, -3, 2, null, groupB);
  await collect(seller, -1, 2, hen); // first date after the recorded interval
  const before = await collect(seller, -5, 2, hen);
  const totals = () => scalar<Record<string, number>>("select my_egg_basket()");
  expect(await totals()).toMatchObject({ collected: 18, available: 18, withheld: 0 });
  const treatment = await scalar(
    "insert into health_events(user_id,hen_id,flock_id,egg_hold_from,event_date,withdrawal_egg_days,egg_safe_from) values($1,$2,$3," +
      stockholm +
      "-4," +
      stockholm +
      "-2,1," +
      stockholm +
      "-1) returning id",
    [keeper, hen, group]
  );
  expect(await totals()).toMatchObject({ collected: 18, available: 8, withheld: 4, awaiting_review: 6 });
  expect(await scalar("select basket_listing_packs($1)", [page])).toBe(4);
  await expect(
    db.query("insert into public_egg_sale_bookings(listing_id,packs) values($1,5)", [page])
  ).rejects.toThrow(/färre ägg/);
  await expect(
    db.query("insert into egg_sales(user_id,sale_date,eggs) values($1," + stockholm + ",9)", [seller])
  ).rejects.toThrow(/säljbara/);
  const revision = await scalar("select revision from my_basket_withdrawals() where log_id=$1", [mixed]);
  const confirm = (id: string, version: string, held: number) =>
    db.query("select confirm_egg_withdrawal($1,$2,$3)", [id, version, held]);
  await expect(confirm(direct, revision, 0)).rejects.toThrow();
  await expect(confirm(mixed, revision, 7)).rejects.toThrow();
  await user(stranger);
  expect(await db.query("select * from my_basket_withdrawals()").then((r) => r.rows)).toHaveLength(0);
  await expect(confirm(mixed, revision, 0)).rejects.toThrow();
  await user(seller);
  await confirm(mixed, revision, 2);
  await confirm(mixed, revision, 2);
  await expect(confirm(mixed, revision, 0)).rejects.toThrow(/ändrats/);
  expect(await totals()).toMatchObject({ available: 12, withheld: 6, awaiting_review: 0 });
  await db.query("update egg_logs set count=8 where id=$1", [mixed]);
  expect(await totals()).toMatchObject({ collected: 20, available: 8, withheld: 4, awaiting_review: 8 });
  await db.query("delete from health_events where id=$1", [treatment]);
  expect(await totals()).toMatchObject({ available: 8, withheld: 0, awaiting_review: 12 });
  await db.query(
    "insert into health_events(user_id,event_date,egg_safe_from) values($1," +
      stockholm +
      "-5," +
      stockholm +
      "-4)",
    [keeper]
  );
  expect(await scalar("select kind from my_basket_withdrawals() where log_id=$1", [before])).toBe("known");
  await db.query(
    "insert into health_events(user_id,flock_id,event_date,egg_safe_from) values($1,$2," +
      stockholm +
      "-3," +
      stockholm +
      "-1)",
    [seller, group]
  );
  expect(await scalar("select kind from my_basket_withdrawals() where log_id=$1", [mixed])).toBe("known");
  await db.exec("set role authenticated");
  try {
    await expect(db.query("select * from egg_withdrawal_lots")).rejects.toThrow();
  } finally {
    await db.exec("reset role");
  }
});
