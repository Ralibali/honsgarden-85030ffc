// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, afterEach, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const owner = "10000000-0000-4000-8000-000000000001";
const editor = "20000000-0000-4000-8000-000000000002";
const viewer = "30000000-0000-4000-8000-000000000003";
const other = "40000000-0000-4000-8000-000000000004";
const today = "(now() at time zone 'Europe/Stockholm')::date";
const migration = (name: string) =>
  readFile("supabase/migrations/" + name + ".sql", "utf8");
let db: PGlite;
const sql = async (q: string, values: unknown[] = []) => {
  const row = (await db.query<Record<string, unknown>>(q, values)).rows[0];
  return row && Object.values(row)[0];
};
const user = (id: string) =>
  sql("select set_config('claim.uid',$1,false)", [id]);
const start = () =>
  sql(
    `insert into hatchings(user_id,start_date,egg_count) values(auth.uid(),${today}-29,6) returning id`
  );
const complete = (id: unknown) =>
  sql(`select confirm_hatch_outcome($1,3,${today}-7,null,null,null,true)`, [
    id,
  ]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema auth,storage to authenticated,anon;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('claim.uid',true),'')::uuid$$;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}'), ('${editor}'), ('${viewer}'), ('${other}');
    create table profiles(user_id uuid primary key,subscription_status text,is_lifetime_premium boolean,premium_expires_at timestamptz);
    create table bundle_entitlements(user_id uuid primary key,active boolean,active_until timestamptz);
    create table farm_members(user_id uuid, farm_id int, role text);
    insert into farm_members values ('${owner}',1,'owner'), ('${editor}',1,'editor'), ('${viewer}',1,'viewer');
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated;
    create table flocks(id uuid primary key default gen_random_uuid(),user_id uuid,name text);
    create table egg_logs(user_id uuid);
    create table health_events(user_id uuid);
    create table hen_photos(user_id uuid);
    create table inventory_items(user_id uuid);
    create table inventory_transactions(user_id uuid);
    create table hens(id uuid primary key default gen_random_uuid(), user_id uuid,flock_id uuid references flocks(id) on delete set null,name text,hen_type text,breed text,is_active boolean,birth_date date);
    create table hatchings(id uuid primary key default gen_random_uuid(),user_id uuid not null,start_date date not null,expected_hatch_date date,egg_count integer,hatched_count integer default 0,status text default 'incubating',notes text);
    create function update_updated_at_column() returns trigger language plpgsql as $$begin new.updated_at := now(); return new; end$$;
    create type app_role as enum('admin');
    create function has_role(uuid,app_role) returns boolean language sql as $$select false$$;
    create function get_farm_user_ids(uuid) returns setof uuid language sql as $$select $1$$;
  `);
  // Reuse the production schema (including the generated 21-day column),
  // role helper and the exact pre-v2 outcome RPC.
  await db.exec(
    await migration("20260810094816_06dc72e9-b367-4f93-a521-4816f5353ea5")
  );
  const model = await migration(
    "20260513202501_591a17d1-fe39-4a82-a3ff-cd513a5d430c"
  );
  await db.exec(model.split("-- 1.4")[0]);
  const policies = await migration(
    "20260513212441_d3e60a07-c4f0-4b7e-a73a-59f4a84d9854"
  );
  await db.exec(
    policies.slice(policies.indexOf("-- 4."), policies.indexOf("-- 9."))
  );
  await db.exec(
    await migration("20261128090000_flock_plans_and_hatch_outcomes")
  );
  await db.exec(`
    grant select,insert,update,delete on hatchings,hatch_sessions,hens,breeding_pairs,flocks to authenticated;
    alter table hens enable row level security;
    insert into hatch_sessions(user_id,name,set_date,eggs_set) values ('${viewer}','Äldre historik',${today}-80,0);
    insert into hatchings(user_id,start_date,expected_hatch_date,egg_count) values ('${other}',${today}-24,${today}-3,4);
  `);
  await db.exec(await migration("20261219140000_hatching_v2"));
}, 60000);
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec("begin; set local role authenticated;");
  await user(owner);
});
afterEach(async () => {
  await db.exec("rollback");
});

it("preserves pre-existing batches, backfills the free start and retries completion only once", async () => {
  await user(other);
  expect(await sql("select can_start_hatch()")).toBe(false);
  const old = await sql("select id from hatchings");
  const session = await complete(old);
  expect(await complete(old)).toBe(session);
  expect(await sql("select count(*)::int from hens")).toBe(3);
  expect(await sql("select count(*)::int from hatch_sessions")).toBe(1);
});

it("reserves exactly one free start per owner, even on multi-row writes or deletion", async () => {
  expect(await sql("select can_start_hatch()")).toBe(true);
  await db.exec("savepoint race");
  await expect(
    sql(`insert into hatchings(user_id,start_date,egg_count)
    select auth.uid(),${today},6 from generate_series(1,2)`)
  ).rejects.toThrow(/Plus/);
  await db.exec("rollback to race");
  expect(await sql("select can_start_hatch()")).toBe(true);
  const id = await start();
  expect(await sql("select can_start_hatch()")).toBe(false);
  expect(
    await sql(
      "update hatchings set status='hatched' where id=$1 returning id",
      [id]
    )
  ).toBeUndefined();
  await sql("delete from hatchings where id=$1", [id]);
  await expect(start()).rejects.toThrow(/Plus/);
});

it("never charges the first batch for logging, result, profiles or weekly records after trial expiry", async () => {
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',false,now()+interval '1 day'); set local role authenticated;`
  );
  const id = await start();
  expect(await sql("select can_start_hatch()")).toBe(true);
  await db.exec(
    "reset role; update profiles set premium_expires_at=now()-interval '1 minute'; set local role authenticated;"
  );
  expect(await sql("select can_start_hatch()")).toBe(false);
  await sql(
    "insert into hatch_observations(hatch_id,egg_no,status) values($1,1,'uncertain')",
    [id]
  );
  await complete(id);
  const week =
    "insert into hatch_weeks(hatch_id,week_no,chick_count,temperature_c) values($1,2,$2,21.5) on conflict(hatch_id,week_no) do update set chick_count=excluded.chick_count returning id";
  const first = await sql(week, [id, 3]);
  expect(await sql(week, [id, 2])).toBe(first);
  expect(await sql("select chick_count from hatch_weeks")).toBe(2);
  await expect(start()).rejects.toThrow(/Plus/);
});

it("honors lifetime and active bundle access, and does not rely on stale status alone", async () => {
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',true,null); set local role authenticated;`
  );
  await start();
  await start();
  await db.exec(
    `reset role; update profiles set is_lifetime_premium=false; set local role authenticated;`
  );
  expect(await sql("select can_start_hatch()")).toBe(false);
  await db.exec(
    `reset role; insert into bundle_entitlements values ('${owner}',true,now()+interval '1 day'); set local role authenticated;`
  );
  await start();
  expect(await sql("select count(*)::int from hatchings")).toBe(3);
});

it("keeps history and chicks linked to the same species, dates, equipment and breed", async () => {
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',true,null); set local role authenticated;`
  );
  for (const [species, duration] of Object.entries({
    chicken: 21,
    duck: 28,
    muscovy: 35,
    quail: 17,
    goose: 28,
    turkey: 28,
  })) {
    const id = await sql(
      `insert into hatchings(user_id,start_date,egg_count,species,breed,incubator_type)
      values(auth.uid(),${today}-44,6,$1,'Exempel','Maskin A') returning id`,
      [species]
    );
    expect(
      await sql(
        "select expected_hatch_date-start_date from hatchings where id=$1",
        [id]
      )
    ).toBe(duration);
    const session = await complete(id);
    expect(
      await sql(
        "select expected_hatch_date-set_date from hatch_sessions where id=$1 and species=$2 and incubator_type='Maskin A'",
        [session, species]
      )
    ).toBe(duration);
    expect(
      await sql(
        "select count(*)::int from hens where hatch_session_id=$1 and species=$2 and breed='Exempel'",
        [session, species]
      )
    ).toBe(3);
  }
});

it("permits farm editors and viewers only within their roles, including private photos", async () => {
  const id = await start();
  const path = owner + "/" + id + "/" + editor + ".jpg";
  await user(editor);
  await sql("insert into storage.objects values ('hatch-journal',$1)", [path]);
  await sql(
    "insert into hatch_observations(id,hatch_id,egg_no,photo_path) values ($1,$2,1,$3)",
    [editor, id, path]
  );
  expect(await sql("select user_id from hatch_observations")).toBe(owner);
  expect(
    await sql("delete from storage.objects returning name")
  ).toBeUndefined();
  await user(viewer);
  expect(await sql("select photo_path from hatch_observations")).toBe(path);
  expect(await sql("select name from storage.objects")).toBe(path);
  expect(await sql("delete from hatchings returning id")).toBeUndefined();
  await user(other);
  expect(await sql("select count(*)::int from storage.objects")).toBe(0);
  expect(await sql("select count(*)::int from hatch_observations")).toBe(0);
  await user(editor);
  await complete(id);
  await sql(
    "insert into hatch_weeks(hatch_id,week_no,chick_count) values ($1,1,3)",
    [id]
  );
  await user(viewer);
  expect(await sql("select chick_count from hatch_weeks")).toBe(3);
  expect(
    await sql("update hatch_weeks set chick_count=2 returning id")
  ).toBeUndefined();
  await user(other);
  expect(await sql("select count(*)::int from hatch_weeks")).toBe(0);
});

it.each([
  [
    "viewer observation",
    viewer,
    "insert into hatch_observations(hatch_id,egg_no) values ($1,1)",
  ],
  [
    "viewer upload",
    viewer,
    "insert into storage.objects values ('hatch-journal', $1)",
  ],
  [
    "viewer confirmation",
    viewer,
    `select confirm_hatch_outcome($1,1,${today},null,null,null,false)`,
  ],
  [
    "foreign observation",
    other,
    "insert into hatch_observations(hatch_id,egg_no) values ($1,1)",
  ],
  [
    "foreign confirmation",
    other,
    `select confirm_hatch_outcome($1,1,${today},null,null,null,false)`,
  ],
  [
    "missing photo",
    owner,
    "insert into hatch_observations(hatch_id,egg_no,photo_path) values ($1,1,'bad')",
  ],
  [
    "non-existent egg",
    owner,
    "insert into hatch_observations(hatch_id,egg_no) values ($1,7)",
  ],
  [
    "before start",
    owner,
    `insert into hatch_observations(hatch_id,egg_no,observed_on) values ($1,1,${today}-30)`,
  ],
  [
    "premature brooder",
    owner,
    "insert into hatch_weeks(hatch_id,week_no,chick_count) values ($1,1,3)",
  ],
  [
    "too many chicks",
    owner,
    `select confirm_hatch_outcome($1,7,${today},null,null,null,false)`,
  ],
])("rejects %s", async (label, actor, query) => {
  const id = await start();
  await user(actor);
  await expect(
    sql(query, [
      label === "viewer upload" ? owner + "/" + id + "/" + editor + ".jpg" : id,
    ])
  ).rejects.toThrow();
});

it.each([
  [
    "future week",
    "insert into hatch_weeks(hatch_id,week_no,chick_count) values ($1,3,3)",
  ],
  [
    "impossible count",
    "insert into hatch_weeks(hatch_id,week_no,chick_count) values ($1,1,4)",
  ],
  [
    "observations after confirmation",
    "insert into hatch_observations(hatch_id,egg_no) values ($1,2)",
  ],
])("rejects %s", async (_, query) => {
  const id = await start();
  await complete(id);
  await expect(sql(query, [id])).rejects.toThrow();
});

it("denies manual sessions as a free user", async () => {
  await expect(
    sql(
      `insert into hatch_sessions(user_id,name,set_date,eggs_set) values(auth.uid(),'A',${today},3)`
    )
  ).rejects.toThrow(/row-level/);
});

it("rejects mixed species in a planned pair", async () => {
  const hen = await sql(
    "insert into hens(user_id,hen_type,species) values(auth.uid(),'hen','duck') returning id"
  );
  const rooster = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'rooster') returning id"
  );
  await expect(
    sql(
      "insert into breeding_pairs(user_id,name,rooster_id,hen_ids) values(auth.uid(),'Pair',$1,array[$2::uuid])",
      [rooster, hen]
    )
  ).rejects.toThrow(/samma art/);
});

it("rejects a parent from another species during confirmation", async () => {
  const id = await start();
  const mother = await sql(
    "insert into hens(user_id,hen_type,species) values(auth.uid(),'hen','duck') returning id"
  );
  await expect(
    sql(`select confirm_hatch_outcome($1,3,${today},null,$2,null,true)`, [
      id,
      mother,
    ])
  ).rejects.toThrow(/modern/);
});

it("round-trips an unused migration and refuses rollback over a saved journal", async () => {
  const rollback = await readFile(
    "supabase/rollback/20261219140000_hatching_v2.rollback.sql",
    "utf8"
  );
  // The test already wraps each case in a transaction.
  const inside = rollback.replace(/^begin;$/m, "").replace(/^commit;$/m, "");
  await db.exec("reset role");
  await db.exec(inside);
  expect(
    await sql(
      "select confdeltype from pg_constraint where conname='hatch_sessions_flock_id_fkey'"
    )
  ).toBe("c");
  expect(await sql("select count(*)::int from hatchings")).toBe(1);
  await db.exec(await migration("20261219140000_hatching_v2"));
  await db.exec("set local role authenticated");
  const id = await start();
  await sql("insert into hatch_observations(hatch_id,egg_no) values ($1,1)", [
    id,
  ]);
  await db.exec("reset role");
  await expect(db.exec(inside)).rejects.toThrow(/Sparade uppgifter/);
});

it("rolls back a failed start without spending the one free batch", async () => {
  await db.exec("savepoint invalid");
  await expect(
    sql(`insert into hatchings(user_id,start_date,egg_count,breeding_pair_id)
    values(auth.uid(),${today},10,gen_random_uuid())`)
  ).rejects.toThrow(/avelspar/);
  await db.exec("rollback to invalid");
  expect(await sql("select can_start_hatch()")).toBe(true);
  await start();
});

it("rejects manual changes to a chick's species and preserves the pair on confirmation", async () => {
  const rooster = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'rooster') returning id"
  );
  const pair = await sql(
    "insert into breeding_pairs(user_id,name,rooster_id) values(auth.uid(),'P',$1) returning id",
    [rooster]
  );
  const id = await sql(
    `insert into hatchings(user_id,start_date,egg_count,breeding_pair_id)
    values(auth.uid(),${today}-29,6,$1) returning id`,
    [pair]
  );
  const session = await complete(id);
  expect(
    await sql("select breeding_pair_id from hatch_sessions where id=$1", [
      session,
    ])
  ).toBe(pair);
  await expect(
    sql("update hens set species='duck' where hatch_session_id=$1", [session])
  ).rejects.toThrow(/knuten/);
});

it("blocks anonymous direct RPC calls", async () => {
  await db.exec("set local role anon");
  await expect(sql("select can_start_hatch()")).rejects.toThrow(
    /permission denied/
  );
});

it("keeps a linked result immutable even with Plus", async () => {
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',true,null); set local role authenticated;`
  );
  const id = await start();
  const linked = await complete(id);
  expect(
    await sql(
      "update hatch_sessions set eggs_hatched=5 where id=$1 returning id",
      [linked]
    )
  ).toBeUndefined();
  expect(
    await sql("delete from hatch_sessions where id=$1 returning id", [linked])
  ).toBeUndefined();
  expect(
    await sql("select eggs_hatched from hatch_sessions where id=$1", [linked])
  ).toBe(3);
  const manual = await sql(
    `insert into hatch_sessions(user_id,name,set_date,eggs_set) values(auth.uid(),'Tidigare',${today},5) returning id`
  );
  expect(
    await sql("delete from hatch_sessions where id=$1 returning id", [manual])
  ).toBe(manual);
});

it("validates the species of a historical session against both parents", async () => {
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',true,null); set local role authenticated;`
  );
  const hen = await sql(
    "insert into hens(user_id,hen_type,species) values(auth.uid(),'hen','duck') returning id"
  );
  const pair = await sql(
    "insert into breeding_pairs(user_id,name,hen_ids) values(auth.uid(),'P',array[$1::uuid]) returning id",
    [hen]
  );
  await expect(
    sql(
      `insert into hatch_sessions(user_id,name,set_date,eggs_set,breeding_pair_id)
    values(auth.uid(),'A',${today},3,$1)`,
      [pair]
    )
  ).rejects.toThrow(/avelspar/);
});

it("allows only the owner to clean up private files after batch removal", async () => {
  const id = await start();
  const path = owner + "/" + id + "/" + editor + ".jpg";
  await sql("insert into storage.objects values ('hatch-journal',$1)", [path]);
  await sql(
    "insert into hatch_observations(id,hatch_id,egg_no,photo_path) values ($1,$2,1,$3)",
    [editor, id, path]
  );
  expect(
    await sql("delete from storage.objects returning name")
  ).toBeUndefined();
  await sql("delete from hatchings where id=$1", [id]);
  await user(editor);
  expect(await sql("select name from storage.objects")).toBeUndefined();
  expect(
    await sql("delete from storage.objects returning name")
  ).toBeUndefined();
  await user(owner);
  expect(await sql("select name from storage.objects")).toBe(path);
  expect(await sql("delete from storage.objects returning name")).toBe(path);
});

it("cannot remove a completed batch through the old delete endpoint", async () => {
  const id = await start();
  const linked = await complete(id);
  expect(
    await sql("delete from hatchings where id=$1 returning id", [id])
  ).toBeUndefined();
  expect(
    await sql("select outcome_session_id from hatchings where id=$1", [id])
  ).toBe(linked);
});

it("an editor cannot spend the owner's free start", async () => {
  await user(editor);
  await db.exec("savepoint denied");
  await expect(
    sql(
      `insert into hatchings(user_id,start_date,egg_count) values($1,${today},5)`,
      [owner]
    )
  ).rejects.toThrow(/eget namn/);
  await db.exec("rollback to denied");
  await user(owner);
  expect(await sql("select can_start_hatch()")).toBe(true);
});

it("requires a real entitlement when no valid expiry exists", async () => {
  await start();
  await db.exec(`reset role; insert into profiles values ('${owner}','premium',false,null);
    insert into bundle_entitlements values ('${owner}',true,now()-interval '1 minute'); set local role authenticated;`);
  expect(await sql("select can_start_hatch()")).toBe(false);
  await expect(start()).rejects.toThrow(/Plus/);
});

it("retains the outcome and the birds' origin when the owner removes a flock", async () => {
  const flock = await sql(
    "insert into flocks(user_id,name) values(auth.uid(),'Startflock') returning id"
  );
  const batch = await start();
  const result = await sql(
    `select confirm_hatch_outcome($1,3,${today}-7,$2,null,null,true)`,
    [batch, flock]
  );
  expect(
    await sql("select flock_id from hatch_sessions where id=$1", [result])
  ).toBe(flock);
  await sql("delete from flocks where id=$1", [flock]);
  expect(
    await sql("select flock_id from hatch_sessions where id=$1", [result])
  ).toBeNull();
  expect(
    await sql("select eggs_hatched from hatch_sessions where id=$1", [result])
  ).toBe(3);
  expect(
    await sql("select outcome_session_id from hatchings where id=$1", [batch])
  ).toBe(result);
  expect(
    await sql(
      "select count(*)::int from hens where hatch_session_id=$1 and flock_id is null",
      [result]
    )
  ).toBe(3);
});

it("does not charge a free start for imported history, before or after migration", async () => {
  await user(viewer);
  expect(await sql("select can_start_hatch()")).toBe(true);
  await user(owner);
  await db.exec(
    `reset role; insert into profiles values ('${owner}','premium',false,now()+interval '1 day'); set local role authenticated;`
  );
  await sql(
    `insert into hatch_sessions(user_id,name,set_date,eggs_set) values(auth.uid(),'Tidigare',${today}-30,3)`
  );
  await db.exec(
    "reset role; update profiles set premium_expires_at=now()-interval '1 day'; set local role authenticated;"
  );
  expect(await sql("select can_start_hatch()")).toBe(true);
  await start();
  expect(await sql("select can_start_hatch()")).toBe(false);
});

it.each([0, 6])(
  "rejects %i when one has hatched and another has been removed",
  async (count) => {
    const id = await start();
    await sql(
      "insert into hatch_observations(hatch_id,egg_no,status) values($1,1,'hatched'),($1,2,'removed')",
      [id]
    );
    await db.exec("savepoint conflict");
    await expect(
      sql(`select confirm_hatch_outcome($1,$2,${today},null,null,null,true)`, [
        id,
        count,
      ])
    ).rejects.toThrow(/Äggkartan/);
    await db.exec("rollback to conflict");
    expect(await sql("select status from hatchings where id=$1", [id])).toBe(
      "incubating"
    );
    expect(await sql("select count(*)::int from hens")).toBe(0);
    await sql(
      `insert into hatch_observations(hatch_id,egg_no,status,observed_on)
    values ($1,1,'uncertain',${today}-1), ($1,2,'developing',${today})`,
      [id]
    );
    await sql(
      `select confirm_hatch_outcome($1,6,${today},null,null,null,true)`,
      [id]
    );
    expect(await sql("select count(*)::int from hens")).toBe(6);
  }
);

it.each([
  "1," + today + "-7,null,null,null,true",
  "3," + today + ",null,null,null,true",
  "3," + today + "-7,null,null,null,false",
])("distinguishes conflicting editor saves from a retry %s", async (args) => {
  const id = await start();
  const session = await complete(id);
  await user(editor);
  expect(await complete(id)).toBe(session);
  await expect(
    sql("select confirm_hatch_outcome($1," + args + ")", [id])
  ).rejects.toThrow(/annat resultat/);
});

it("keeps the original pair after flock removal and rejects an unrelated or younger parent", async () => {
  const flock = await sql(
    "insert into flocks(user_id) values(auth.uid()) returning id"
  );
  const mother = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'hen') returning id"
  );
  const different = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'hen') returning id"
  );
  const father = await sql(
    `insert into hens(user_id,hen_type,birth_date) values(auth.uid(),'rooster',${today}-3) returning id`
  );
  const pair = await sql(
    "insert into breeding_pairs(user_id,name,hen_ids,rooster_id,flock_id) values(auth.uid(),'Vår',array[$1::uuid],$2,$3) returning id",
    [mother, father, flock]
  );
  const id = await sql(
    `insert into hatchings(user_id,start_date,egg_count,breeding_pair_id) values(auth.uid(),${today}-21,4,$1) returning id`,
    [pair]
  );
  await sql("delete from flocks where id=$1", [flock]);
  expect(
    await sql("select breeding_pair_id from hatchings where id=$1", [id])
  ).toBe(pair);
  const finish = (mom: unknown, dad: unknown) =>
    sql(`select confirm_hatch_outcome($1,2,${today},null,$2,$3,true)`, [
      id,
      mom,
      dad,
    ]);
  await db.exec("savepoint unrelated");
  await expect(finish(different, null)).rejects.toThrow(/avelspar/);
  await db.exec("rollback to unrelated");
  await expect(finish(mother, father)).rejects.toThrow(/ålder/);
  await db.exec("rollback to unrelated");
  const session = await finish(mother, null);
  expect(
    await sql(
      "select count(*)::int from hens where hatch_session_id=$1 and mother_id=$2",
      [session, mother]
    )
  ).toBe(2);
  await expect(finish(null, null)).rejects.toThrow(/annat resultat/);
});

it("allows a correction on a chick, protects registered ancestors and permits clearing unrelated legacy links", async () => {
  const id = await start();
  const session = await complete(id);
  const chick = await sql(
    "select id from hens where hatch_session_id=$1 limit 1",
    [session]
  );
  await sql("update hens set hen_type='rooster' where id=$1", [chick]);
  expect(
    await sql(
      "update hens set hen_type='pullet' where id=$1 returning hatch_session_id",
      [chick]
    )
  ).toBe(session);
  const father = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'rooster') returning id"
  );
  const mom = await sql(
    "insert into hens(user_id,hen_type) values(auth.uid(),'hen') returning id"
  );
  await sql("update hens set mother_id=$2,father_id=$3 where id=$1", [
    chick,
    mom,
    father,
  ]);
  await db.exec("savepoint parent");
  await expect(
    sql("update hens set hen_type='hen' where id=$1", [father])
  ).rejects.toThrow(/roll är knuten/);
  await db.exec(
    "rollback to parent; reset role; alter table hens disable trigger guard_bird_species;"
  );
  await sql("update hens set hen_type='pullet' where id=$1", [mom]);
  await db.exec(
    "alter table hens enable trigger guard_bird_species; set local role authenticated;"
  );
  await sql("delete from hens where id=$1", [father]);
  expect(
    await sql("select father_id from hens where id=$1", [chick])
  ).toBeNull();
  expect(await sql("select mother_id from hens where id=$1", [chick])).toBe(
    mom
  );
});

it("blocks indirect ancestry loops even with missing dates and respects shared ancestors", async () => {
  const mom = (id: unknown = null) =>
    sql(
      "insert into hens(user_id,hen_type,mother_id) values(auth.uid(),'hen',$1) returning id",
      [id]
    );
  const first = await mom();
  const second = await mom(first);
  const third = await mom(second);
  const sister = await mom(first);
  await sql("update hens set mother_id=$2 where id=$1", [third, sister]);
  await expect(
    sql("update hens set mother_id=$2 where id=$1", [first, third])
  ).rejects.toThrow(/egen förfader/);
});
it("checks dates when an existing parent or child is edited later", async () => {
  const mom = await sql(
    `insert into hens(user_id,hen_type,birth_date) values(auth.uid(),'hen',${today}-80) returning id`
  );
  const chick = await sql(
    `insert into hens(user_id,hen_type,mother_id,birth_date) values(auth.uid(),'chick',$1,${today}-5) returning id`,
    [mom]
  );
  await db.exec("savepoint dates");
  await expect(
    sql(`update hens set birth_date=${today} where id=$1`, [mom])
  ).rejects.toThrow(/äldre/);
  await db.exec("rollback to dates");
  await expect(
    sql(`update hens set birth_date=${today}-80 where id=$1`, [chick])
  ).rejects.toThrow(/äldre/);
});
