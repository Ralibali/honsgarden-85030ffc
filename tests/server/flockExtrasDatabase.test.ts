// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, beforeEach, afterEach, expect, it } from 'vitest';

const owner = '10000000-0000-4000-8000-000000000001';
const editor = '20000000-0000-4000-8000-000000000002';
const viewer = '30000000-0000-4000-8000-000000000003';
const outsider = '40000000-0000-4000-8000-000000000004';
const flock = '50000000-0000-4000-8000-000000000005';
const duck = '60000000-0000-4000-8000-000000000006';
const chick = '70000000-0000-4000-8000-000000000007';
const otherBird = '80000000-0000-4000-8000-000000000008';
const day = "(now() at time zone 'Europe/Stockholm')::date";
const migration = (name: string) => readFile('supabase/migrations/' + name + '.sql', 'utf8');
let db: PGlite;
let rollback: string;

async function value(sql: string, args: unknown[] = []) {
  const row = (await db.query<Record<string, unknown>>(sql, args)).rows[0];
  return row && Object.values(row)[0];
}
const login = (uid: string) => value("select set_config('claim.uid', $1, true)", [uid]);
async function blocked(query: string, args: unknown[] = []) {
  await db.exec('savepoint denied');
  await expect(value(query, args)).rejects.toThrow();
  await db.exec('rollback to savepoint denied');
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    grant usage on schema auth,storage to authenticated,anon;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('claim.uid',true),'')::uuid$$;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}'), ('${editor}'), ('${viewer}'), ('${outsider}');
    create table farm_members(user_id uuid, farm_id int, role text);
    insert into farm_members values ('${owner}',1,'owner'), ('${editor}',1,'editor'), ('${viewer}',1,'viewer');
    create table flocks(id uuid primary key,user_id uuid);
    insert into flocks values ('${flock}','${owner}');
    create table hens(id uuid primary key default gen_random_uuid(),user_id uuid not null, name text, hen_type text,
      species text default 'chicken', birth_date date, death_date date, is_active boolean, flock_id uuid, image_url text,
      breed text, color text, mother_id uuid, father_id uuid, notes text);
    insert into hens(id,user_id,name,hen_type,species,birth_date,is_active) values
      ('${duck}','${owner}','Viola','hen','duck',${day}-30,true),
      ('${chick}','${owner}','Frö','chick','chicken',${day}-5,true),
      ('${otherBird}','${outsider}','Bosse','hen','chicken',${day}-50,true);
    create table hen_photos(user_id uuid,hen_id uuid,photo_url text,file_path text);
    insert into hen_photos values ('${owner}','${duck}','old-url',null);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    create policy uploads on storage.objects for insert to authenticated with check (split_part(name,'/',1)=auth.uid()::text);
    alter table hens enable row level security;
    alter table hen_photos enable row level security;
    grant all on storage.objects, hen_photos, hens to authenticated;
  `);
  await db.exec(await migration('20260810094816_06dc72e9-b367-4f93-a521-4816f5353ea5'));
  const rls = await migration('20260513212441_d3e60a07-c4f0-4b7e-a73a-59f4a84d9854');
  await db.exec(rls.slice(rls.indexOf('-- 5.'), rls.indexOf('-- 6.')));
  await db.exec(rls.slice(rls.indexOf('-- 11.'), rls.indexOf('-- 12.')));
  await db.exec(await migration('20261128095000_hen_handoffs'));
  await db.exec(await migration('20261219144000_flock_extras'));
  rollback = (await readFile('supabase/rollback/20261219144000_flock_extras.rollback.sql', 'utf8'))
    .replace(/^begin;$/m, '').replace(/^commit;$/m, '');
}, 60000);

afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec('begin; set local role authenticated;');
  await login(owner);
});
afterEach(async () => { await db.exec('rollback'); });

it('keeps one weight per day, detects stale values and checks role, ownership and date', async () => {
  const write = `select save_hen_weight($1,${day},$2,$3)`;
  expect(await value(write, [duck, 1040, null])).toBe(1040);
  await blocked(write, [duck, 999, null]);
  await blocked(write, [duck, 0, 1040]);
  await blocked(`select save_hen_weight($1,${day}+1,123,null)`, [duck]);
  await blocked(`select save_hen_weight($1,${day}-31,123,null)`, [duck]);
  await login(editor);
  expect(await value(write, [duck, 1050, 1040])).toBe(1050);
  await blocked(write, [otherBird, 200, null]);
  await login(viewer);
  expect(await value('select grams from hen_weighings')).toBe(1050);
  await blocked(write, [duck, 42, 1050]);
  await blocked('update hen_weighings set grams=33');
  await login(outsider);
  expect(await value('select count(*)::int from hen_weighings')).toBe(0);
  await db.exec('set local role anon');
  await blocked(write, [duck, 200, 1050]);
});

it('moves the full selection atomically, retaining weight and profile through adulthood', async () => {
  const move = 'select move_flock_birds($1,$2::uuid[])';
  await value(`select save_hen_weight($1,${day},90,null)`, [chick]);
  await blocked(move, [flock, [duck, duck]]);
  await blocked(move, [flock, [duck, otherBird]]);
  expect(await value('select count(*)::int from hens where flock_id is not null')).toBe(0);
  await login(viewer);
  await blocked(move, [flock, [duck, chick]]);
  await login(editor);
  expect(await value(move, [flock, [duck, chick]])).toBe(2);
  await value("update hens set hen_type='hen' where id=$1", [chick]);
  expect(await value('select grams from hen_weighings w join hens h on h.id=w.hen_id where h.flock_id=$1', [flock])).toBe(90);
  await blocked(move, [flock, [duck]]);
});

it('keeps legacy album reads while restricting new photos to editors of that bird', async () => {
  const put = "insert into storage.objects values ('hen-photos',$1)";
  const link = "insert into hen_photos values (auth.uid(),$1,$2,$2)";
  await login(viewer);
  expect(await value('select photo_url from hen_photos')).toBe('old-url');
  await blocked(put, [viewer + '/' + duck + '/img.jpg']);
  await blocked(link, [duck, viewer + '/' + duck + '/img.jpg']);
  await login(editor);
  const path = editor + '/' + duck + '/img.jpg';
  await value(put, [path]);
  await value(link, [duck, path]);
  await blocked(link, [chick, path]);
  await blocked(put, [editor + '/' + otherBird + '/img.jpg']);
  expect(await value('select count(*)::int from hen_photos')).toBe(2);
});

it('preserves species through a single-use handoff without copying the private album or weight', async () => {
  const token = await value('select create_hen_handoff($1,false,false)', [duck]);
  const content = await value('select read_hen_handoff($1)', [token]);
  expect(content).toMatchObject({ species: 'duck', name: 'Viola', photo: null });
  expect(content).not.toHaveProperty('grams');
  await login(outsider);
  const imported = await value('select receive_hen_handoff($1,null)', [token]);
  expect(await value('select species from hens where id=$1', [imported])).toBe('duck');
  expect(await value('select receive_hen_handoff($1,null)', [token])).toBe(imported);
  await login(editor);
  await blocked('select receive_hen_handoff($1,null)', [token]);
});

it('restores previous pass functions on rollback before use and does not erase weights', async () => {
  await db.exec('reset role; savepoint preuse;');
  await db.exec(rollback);
  expect(await value("select to_regclass('public.hen_weighings')")).toBeNull();
  const token = await value('select create_hen_handoff($1,false,false)', [chick]);
  expect(await value('select read_hen_handoff($1)', [token])).not.toHaveProperty('species');
  await db.exec('rollback to savepoint preuse');
  await value(`select save_hen_weight($1,${day},80,null)`, [chick]);
  await db.exec('savepoint hasdata');
  await expect(db.exec(rollback)).rejects.toThrow(/Återställ endast klienten/);
  await db.exec('rollback to savepoint hasdata');
  expect(await value('select grams from hen_weighings')).toBe(80);
});
