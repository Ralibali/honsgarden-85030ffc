// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

const owner = '10000000-0000-4000-8000-000000000001';
const editor = '20000000-0000-4000-8000-000000000002';
const viewer = '30000000-0000-4000-8000-000000000003';
const other = '40000000-0000-4000-8000-000000000004';
const flock = '50000000-0000-4000-8000-000000000005';
const today = "(now() at time zone 'Europe/Stockholm')::date";
const migration = (name: string) => readFile('supabase/migrations/' + name + '.sql', 'utf8');
const corrections = '20261221120000_hatch_corrections';

type Row = Record<string, string | number | boolean | null>;
type Batch = {
  notes: string | null;
  species: string;
  egg_count: number;
  start_date: string;
  expected_hatch_date: string;
  breed: string | null;
  incubator_type: string | null;
  breeding_pair_id: string | null;
  status: string;
  hatched_count: number | null;
  outcome_date: string | null;
  outcome_session_id: string | null;
  version: string;
};
let db: PGlite;

const rows = async (query: string, values: unknown[] = []) => (await db.query<Row>(query, values)).rows;
const sql = async (query: string, values: unknown[] = []) => {
  const [row] = await rows(query, values);
  return row && Object.values(row)[0];
};
const login = (id: string) => sql("select set_config('claim.uid',$1,true)", [id]);
const asAdmin = async (query: string) => {
  await db.exec('reset role');
  await db.exec(query);
  await db.exec('set local role authenticated');
};
const day = (offset: number) => sql(`select (${today}+$1::integer)::text`, [offset]) as Promise<string>;
async function refused(run: () => Promise<unknown>, reason: RegExp) {
  await db.exec('savepoint refused');
  await expect(run()).rejects.toThrow(reason);
  await db.exec('rollback to refused');
}

const start = (age = 24, eggs = 12) =>
  sql(
    `insert into hatchings(user_id,start_date,egg_count,notes) values(auth.uid(),${today}-$1::integer,$2,'Vårkullen') returning id`,
    [age, eggs]
  );
// Dates and the version as text: a JavaScript date would drop the microseconds.
const read = async (id: unknown) =>
  (
    await rows(
      `select notes,species,egg_count,start_date::text,expected_hatch_date::text,breed,incubator_type,breeding_pair_id,
        status,hatched_count,outcome_date::text,outcome_session_id,updated_at::text as version from hatchings where id=$1`,
      [id]
    )
  )[0] as unknown as Batch;
const edit = async (id: unknown, changes: Partial<Batch> = {}, seen?: Batch) => {
  const b = { ...(seen ?? (await read(id))), ...changes };
  return sql('select update_hatch($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
    id,
    b.version,
    b.notes,
    b.species,
    b.egg_count,
    b.start_date,
    b.breed,
    b.incubator_type,
    b.breeding_pair_id,
  ]);
};
const finish = (id: unknown, count: number, age = 2, birds = true) =>
  sql(`select confirm_hatch_outcome($1,$2,${today}-$3::integer,$4,null,null,$5)`, [
    id,
    count,
    age,
    flock,
    birds,
  ]);
const correct = async (id: unknown, count: number, date?: string, birds = true, seen?: Batch) => {
  const b = seen ?? (await read(id));
  return sql('select correct_hatch_outcome($1,$2,$3,$4,$5,$6)', [
    id,
    count,
    date ?? b.outcome_date,
    birds,
    b.hatched_count,
    b.outcome_date,
  ]);
};
const reopen = async (id: unknown, seen?: Batch) => {
  const b = seen ?? (await read(id));
  return sql('select reopen_hatch($1,$2,$3)', [id, b.hatched_count, b.outcome_date]);
};
const observe = (id: unknown, egg: number, status = 'developing', age = 1) =>
  sql(
    `insert into hatch_observations(hatch_id,egg_no,status,observed_on) values($1,$2,$3,${today}-$4::integer) returning id`,
    [id, egg, status, age]
  );
const chicks = async (id: unknown) =>
  rows(
    `select id,name,flock_id,mother_id,birth_date::text from hens
      where hatch_session_id=(select outcome_session_id from hatchings where id=$1) order by name`,
    [id]
  );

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
    create table storage.objects(bucket_id text,name text,owner_id text,primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated;
    create table flocks(id uuid primary key default gen_random_uuid(),user_id uuid,name text);
    insert into flocks values ('${flock}','${owner}','Kycklinggruppen');
    create table egg_logs(user_id uuid);
    create table health_events(user_id uuid);
    create table hen_photos(user_id uuid,hen_id uuid,photo_url text,file_path text);
    create table inventory_items(user_id uuid);
    create table inventory_transactions(user_id uuid);
    create table hens(id uuid primary key default gen_random_uuid(),user_id uuid,flock_id uuid references flocks(id) on delete set null,
      name text,hen_type text,breed text,color text,notes text,image_url text,is_active boolean default true,birth_date date,death_date date,
      created_at timestamptz not null default now(),updated_at timestamptz not null default now());
    create table hatchings(id uuid primary key default gen_random_uuid(),user_id uuid not null,start_date date not null,
      expected_hatch_date date,egg_count integer,hatched_count integer default 0,status text default 'incubating',notes text,
      created_at timestamptz not null default now(),updated_at timestamptz not null default now());
    create function update_updated_at_column() returns trigger language plpgsql as $$begin new.updated_at := now(); return new; end$$;
    create type app_role as enum('admin');
    create function has_role(uuid,app_role) returns boolean language sql as $$select false$$;
    create function get_farm_user_ids(uuid) returns setof uuid language sql as $$select $1$$;
  `);
  await db.exec(await migration('20260810094816_06dc72e9-b367-4f93-a521-4816f5353ea5'));
  const model = await migration('20260513202501_591a17d1-fe39-4a82-a3ff-cd513a5d430c');
  await db.exec(model.split('-- 1.4')[0]);
  const policies = await migration('20260513212441_d3e60a07-c4f0-4b7e-a73a-59f4a84d9854');
  await db.exec(policies.slice(policies.indexOf('-- 4.'), policies.indexOf('-- 9.')));
  await db.exec(await migration('20261128090000_flock_plans_and_hatch_outcomes'));
  await db.exec(await migration('20261128095000_hen_handoffs'));
  await db.exec(`
    grant select,insert,update,delete on hatchings,hatch_sessions,hens,breeding_pairs,flocks to authenticated;
    alter table hens enable row level security;
    alter table hen_photos enable row level security;
  `);
  await db.exec(await migration('20261219140000_hatching_v2'));
  await db.exec(await migration('20261219144000_flock_extras'));
  await db.exec(await migration(corrections));
}, 60000);
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec('begin; set local role authenticated;');
  await login(owner);
});
afterEach(async () => {
  await db.exec('rollback');
});

it('edits an ongoing batch, follows the species and refuses a version that someone else has replaced', async () => {
  const id = await start(10);
  const seen = await read(id);
  const values = {
    notes: ' Höstkullen ',
    species: 'duck',
    egg_count: 9,
    start_date: await day(-9),
    breed: 'Pekin',
  };
  await login(editor);
  await edit(id, values);
  expect(await read(id)).toMatchObject({
    ...values,
    notes: 'Höstkullen',
    expected_hatch_date: await day(19),
  });
  // The response was lost and the same form is sent again.
  await edit(id, values, seen);
  await refused(() => edit(id, { notes: 'Annat' }, seen), /Någon annan har ändrat/);
  expect((await read(id)).notes).toBe('Höstkullen');
});

it('keeps an explicit expected date until the start or species changes', async () => {
  const id = await start(10);
  await asAdmin('update hatchings set expected_hatch_date=start_date+23');
  await edit(id, { notes: 'Vinterkullen', egg_count: 14 });
  expect((await read(id)).expected_hatch_date).toBe(await day(13));
  await edit(id, { start_date: await day(-8) });
  expect((await read(id)).expected_hatch_date).toBe(await day(13));
  await edit(id, { species: 'quail' });
  expect((await read(id)).expected_hatch_date).toBe(await day(9));
});

it('stays within the egg map and the species of the breeding pair', async () => {
  const id = await start(10);
  await observe(id, 8, 'developing', 3);
  await refused(() => edit(id, { egg_count: 7 }), /Ägg 8 finns/);
  await refused(async () => edit(id, { start_date: await day(-2) }), /Startdatumet kan inte vara senare/);
  for (const egg_count of [0, 1001]) await refused(() => edit(id, { egg_count }), /Kontrollera/);
  await edit(id, { egg_count: 8, start_date: await day(-3) });
  const hen = await sql(
    "insert into hens(user_id,name,hen_type,species) values(auth.uid(),'Viola','hen','duck') returning id"
  );
  const pair = (await sql(
    "insert into breeding_pairs(user_id,name,hen_ids) values(auth.uid(),'Ankorna',array[$1::uuid]) returning id",
    [hen]
  )) as string;
  await refused(() => edit(id, { breeding_pair_id: pair }), /avelspar/);
  await edit(id, { breeding_pair_id: pair, species: 'duck' });
  expect((await read(id)).breeding_pair_id).toBe(pair);
});

it('lets a free batch be corrected but not dated forward to become the next one', async () => {
  const id = await start(60);
  await edit(id, { start_date: await day(-10) });
  await asAdmin(
    `update hatchings set created_at=now()-interval '60 days',start_date=${today}-60,expected_hatch_date=${today}-39`
  );
  await refused(async () => edit(id, { start_date: await day(0) }), /Plus/);
  await edit(id, { start_date: await day(-61), notes: 'Rättat namn' });
  await login(editor);
  await edit(id, { start_date: await day(-59) });
  await login(owner);
  await asAdmin(`insert into profiles values ('${owner}','premium',true,null)`);
  await edit(id, { start_date: await day(0) });
  expect((await read(id)).start_date).toBe(await day(0));
});

it('refuses viewers, other farms, signed-out visitors and direct updates', async () => {
  const id = await start();
  const photo = await observe(id, 1);
  const open = await read(id);
  await finish(id, 3);
  const done = await read(id);
  const calls = [
    () => edit(id, { notes: 'x' }, open),
    () => correct(id, 4, undefined, true, done),
    () => reopen(id, done),
    () => sql('select remove_hatch_photo($1)', [photo]),
  ];
  for (const uid of [viewer, other]) {
    await login(uid);
    for (const call of calls) await refused(call, /Du kan inte ändra/);
  }
  await login(owner);
  await refused(calls[0], /avslutad/);
  expect(await rows("update hatchings set notes='x' returning id")).toEqual([]);
  await refused(() => sql('select hatch_chick_is_blank($1)', [photo]), /permission denied/);
  await db.exec('set local role anon');
  for (const call of calls) await refused(call, /permission denied/);
});

it('adds late hatchers next to named siblings, once, and updates the history', async () => {
  const id = await start();
  await finish(id, 2);
  const mother = await sql(
    `insert into hens(user_id,name,hen_type,birth_date) values(auth.uid(),'Agda','hen',${today}-400) returning id`
  );
  const [first] = await chicks(id);
  await sql('update hens set mother_id=$1 where hatch_session_id is not null', [mother]);
  await sql("update hens set name='Pärla',notes='Gul fläck' where id=$1", [first.id]);
  const seen = await read(id);
  await login(editor);
  await correct(id, 4);
  await correct(id, 4, undefined, true, seen);
  await refused(() => correct(id, 3, undefined, true, seen), /Någon annan har ändrat resultatet/);
  const birds = await chicks(id);
  expect(birds.map((b) => b.name)).toEqual(['Kyckling 2', 'Kyckling 3', 'Kyckling 4', 'Pärla']);
  expect(
    birds.every((b) => b.flock_id === flock && b.mother_id === mother && b.birth_date === seen.outcome_date)
  ).toBe(true);
  expect(await sql('select eggs_hatched from hatch_sessions')).toBe(4);
  await correct(id, 5, undefined, false);
  expect(await chicks(id)).toHaveLength(4);
  for (const count of [-1, 13]) await refused(() => correct(id, count), /Kontrollera antal/);
});

it('removes only untouched profiles, highest number first, and otherwise changes nothing', async () => {
  const id = await start();
  await finish(id, 5);
  const birds = await chicks(id);
  await sql("update hens set color='Svart' where id=$1", [birds[4].id]);
  await sql(`select save_hen_weight($1,${today},40,null)`, [birds[0].id]);
  await correct(id, 3);
  expect((await chicks(id)).map((b) => b.name)).toEqual(['Kyckling 1', 'Kyckling 2', 'Kyckling 5']);
  await refused(() => correct(id, 1), /egna uppgifter/);
  expect(await chicks(id)).toHaveLength(3);
  expect((await read(id)).hatched_count).toBe(3);
  await correct(id, 2);
  expect((await chicks(id)).map((b) => b.name)).toEqual(['Kyckling 1', 'Kyckling 5']);
});

it('moves birth dates with the result but not past a weight, a death, a week or an egg result', async () => {
  const id = await start();
  await observe(id, 1, 'hatched', 4);
  await observe(id, 2, 'removed', 4);
  await finish(id, 3, 4);
  await refused(() => correct(id, 0), /Äggkartan visar 1 kläckta och 1 borttagna/);
  await refused(() => correct(id, 12), /Äggkartan visar/);
  await correct(id, 3, await day(-3));
  expect((await chicks(id)).map((b) => b.birth_date)).toEqual(Array(3).fill(await day(-3)));
  const [first, second] = await chicks(id);
  await sql(`select save_hen_weight($1,${today}-2,41,null)`, [first.id]);
  await refused(async () => correct(id, 3, await day(-1)), /före det datumet/);
  await asAdmin('delete from hen_weighings');
  await sql(`update hens set death_date=${today}-2 where id=$1`, [second.id]);
  await refused(async () => correct(id, 3, await day(-1)), /före det datumet/);
  await refused(async () => correct(id, 3, await day(1)), /Kontrollera/);
  await sql('insert into hatch_weeks(hatch_id,week_no,chick_count) values($1,1,3)', [id]);
  await refused(() => correct(id, 2), /Vecka 1 har fler/);
  await correct(id, 3, await day(-10));
  await sql('insert into hatch_weeks(hatch_id,week_no,chick_count) values($1,2,2)', [id]);
  await refused(async () => correct(id, 3, await day(-6)), /Vecka 2 är redan noterad/);
});

it('reopens an untouched result, keeps the egg map and lets it be completed again', async () => {
  const id = await start();
  await observe(id, 1);
  await finish(id, 3);
  const seen = await read(id);
  await refused(() => reopen(id, { ...seen, hatched_count: 2 }), /Någon annan har ändrat/);
  await reopen(id);
  await reopen(id, seen);
  expect(await read(id)).toMatchObject({
    status: 'incubating',
    hatched_count: null,
    outcome_date: null,
    outcome_session_id: null,
  });
  expect(await sql('select count(*)::integer from hens where hatch_session_id is not null')).toBe(0);
  expect(await sql('select count(*)::integer from hatch_sessions')).toBe(0);
  await observe(id, 2, 'hatched');
  await finish(id, 4, 1);
  expect(await chicks(id)).toHaveLength(4);
  // Reopening is not a way to get another free batch.
  expect(await sql('select can_start_hatch()')).toBe(false);
});

it('refuses to reopen as soon as anything has been added about a chick or the batch', async () => {
  // A table that does not exist yet when the function is written.
  await asAdmin('create table later_feature(id serial,bird uuid references hens(id))');
  const id = await start();
  await finish(id, 2);
  const [bird] = await chicks(id);
  const changes = {
    'ett namn': "update hens set name='Sigge' where id=$1",
    'en anteckning': "update hens set notes='Pigg' where id=$1",
    'en ny roll': "update hens set hen_type='rooster' where id=$1",
    'en vikt': `select save_hen_weight($1,${today},40,null)`,
    'ett hönspass': 'select create_hen_handoff($1,false,false)',
    'ett avelspar':
      "insert into breeding_pairs(user_id,name,hen_ids) values(auth.uid(),'Avel',array[$1::uuid])",
    'en vecka':
      'insert into hatch_weeks(hatch_id,week_no,chick_count) select h.id,1,2 from hatchings h join hens c on c.hatch_session_id=h.outcome_session_id where c.id=$1',
    'en framtida tabell': 'insert into later_feature(bird) values($1)',
  };
  for (const [name, change] of Object.entries(changes)) {
    await db.exec('savepoint own');
    if (name === 'ett avelspar') await asAdmin('alter table breeding_pairs disable trigger user');
    if (name === 'en framtida tabell') await db.exec('reset role');
    await sql(change, [bird.id]);
    await db.exec('set local role authenticated');
    await refused(() => reopen(id), /egna uppgifter/);
    expect(await chicks(id), name).toHaveLength(2);
    await db.exec('rollback to own');
  }
  await asAdmin("update hatch_sessions set notes='Skriven före låsningen'");
  await refused(() => reopen(id), /egna uppgifter/);
});

it('lets go of a private photo for its owner or uploader, also after the batch is closed', async () => {
  const id = await start();
  const add = async (uid: string, egg: number) => {
    const observation = crypto.randomUUID();
    const path = [owner, id, observation].join('/') + '.jpg';
    await login(uid);
    await asAdmin(`insert into storage.objects values('hatch-journal','${path}','${uid}')`);
    await sql(
      `insert into hatch_observations(id,hatch_id,egg_no,status,note,observed_on,photo_path) values($1,$2,$3,'developing','Ådror',${today}-1,$4)`,
      [observation, id, egg, path]
    );
    return { observation, path };
  };
  const detach = (photo: { observation: string }) =>
    sql('select remove_hatch_photo($1)', [photo.observation]);
  const erase = (photo: { path: string }) =>
    rows('delete from storage.objects where name=$1 returning name', [photo.path]);
  const mine = await add(owner, 1);
  const theirs = await add(editor, 2);
  await login(editor);
  await refused(() => detach(mine), /Bara gårdens ägare/);
  expect(await detach(theirs)).toBe(theirs.path);
  await login(owner);
  await finish(id, 0, 0, false);
  expect(await erase(mine)).toEqual([]);
  expect(await detach(mine)).toBe(mine.path);
  // The file is still there: a retry has to be able to find it.
  expect(await detach(mine)).toBe(mine.path);
  expect(await erase(mine)).toHaveLength(1);
  expect(await detach(mine)).toBeNull();
  expect(await sql('select note from hatch_observations where id=$1', [mine.observation])).toBe('Ådror');
  expect(await sql('select count(*)::integer from hatch_observations where photo_path is not null')).toBe(0);
});

it('rolls back without touching corrected data and can be applied again', async () => {
  const id = await start();
  await finish(id, 3);
  await correct(id, 4);
  const before = await read(id);
  const rollback = await readFile('supabase/rollback/' + corrections + '.rollback.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(rollback.replace(/^begin;$/m, '').replace(/^commit;$/m, ''));
  const left = () =>
    sql(
      "select count(*)::integer from pg_proc where proname in ('update_hatch','correct_hatch_outcome','reopen_hatch','remove_hatch_photo','hatch_chick_is_blank')"
    );
  expect(await left()).toBe(0);
  expect(await read(id)).toEqual(before);
  await db.exec(await migration(corrections));
  expect(await left()).toBe(5);
  await db.exec('set local role authenticated');
  await correct(id, 3);
  expect(await chicks(id)).toHaveLength(3);
});
