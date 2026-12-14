// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildAchievements } from '@/components/Achievements';
import { computeLogStreak } from '@/lib/logStreak';

const member = '00000000-0000-4000-8000-000000000001';
const farmOwner = '00000000-0000-4000-8000-000000000002';
const loner = '00000000-0000-4000-8000-000000000003';
const farm = '00000000-0000-4000-8000-000000000100';
let db: PGlite;

const migration = (name: string) => readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');
/** The last definition of one function in a migration, so tests run the real SQL. */
async function fn(file: string, name: string) {
  const sql = await migration(file);
  const start = sql.toLowerCase().lastIndexOf(`create or replace function public.${name}(`);
  if (start < 0) throw new Error(`${name} missing in ${file}`);
  const tag = /\bAS\s+(\$\w*\$)/i.exec(sql.slice(start))![1];
  const bodyStart = sql.indexOf(tag, start) + tag.length;
  return sql.slice(start, sql.indexOf(tag, bodyStart) + tag.length) + ';';
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function as(role: 'anon' | 'authenticated' | 'postgres', user = '') {
  await db.exec(`reset role;${role === 'postgres' ? '' : `set role ${role};`}
    select set_config('request.jwt.claim.sub','${user}',false), set_config('request.jwt.claim.role','${role === 'postgres' ? '' : role}',false);`);
}
async function claim(id: string, tier = 'diamond', user = member) {
  await as('authenticated', user);
  const { rows } = await db.query<{ r: { inserted: boolean; granted_days: number; eligible: boolean } }>(
    'select claim_achievement_reward($1, $2) r', [id, tier]);
  await as('postgres');
  return rows[0].r;
}
async function premiumDays(user = member) {
  const { rows } = await db.query<{ expires: string | null }>('select premium_expires_at as expires from profiles where user_id = $1', [user]);
  return rows[0].expires ? Math.round((new Date(rows[0].expires).getTime() - Date.now()) / 86_400_000) : 0;
}
async function attempt(sql: string, params: unknown[] = []) {
  try { await db.query(sql, params); return 'ok'; } catch (error) { return (error as Error).message; }
}
async function eggs(user: string, rows: Array<[number, number, string | null]>) {
  for (const [offset, count, hen] of rows) {
    await db.query('insert into egg_logs(user_id, date, count, hen_id) values ($1, $2, $3, $4)', [user, day(offset), count, hen]);
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select nullif(current_setting('request.jwt.claim.role',true),'')$$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on all functions in schema auth to anon, authenticated, service_role;
    create type app_role as enum ('admin','user');
    create table user_roles(user_id uuid, role app_role);
    create function has_role(_user_id uuid, _role app_role) returns boolean language sql stable security definer set search_path=public
      as $$select exists(select 1 from public.user_roles where user_id=_user_id and role=_role)$$;
    create table profiles(user_id uuid primary key, subscription_status text default 'free', premium_expires_at timestamptz,
      is_lifetime_premium boolean not null default false, referral_code text, stripe_customer_id text);
    create table achievement_rewards(user_id uuid not null, achievement_id text not null, granted_days integer not null default 0,
      unique (user_id, achievement_id));
    create table egg_logs(id uuid primary key default gen_random_uuid(), user_id uuid not null, date date not null,
      count integer not null, hen_id uuid);
    create table hens(id uuid primary key default gen_random_uuid(), user_id uuid not null, is_active boolean not null default true);
    create table feed_records(id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table transactions(id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table daily_chores(id uuid primary key default gen_random_uuid(), user_id uuid not null);
    create table farm_members(farm_id uuid, user_id uuid);
    insert into profiles(user_id) values ('${member}'), ('${farmOwner}'), ('${loner}');
    insert into farm_members values ('${farm}', '${farmOwner}'), ('${farm}', '${member}');
    grant select, insert on egg_logs, hens, feed_records, transactions, daily_chores to authenticated;
    grant select on profiles, achievement_rewards to authenticated;
  `);
  for (const [file, name] of [
    ['20260316092200_3a19dda6-1cac-4c75-a336-5960b99afac8.sql', 'get_farm_user_ids'],
    ['20261214230300_restore_rewards_and_internal_rpcs.sql', 'grant_premium_days'],
    ['20261214230300_restore_rewards_and_internal_rpcs.sql', 'protect_subscription_fields'],
  ]) await db.exec(await fn(file, name));
  await db.exec(`
    create trigger protect_subscription_fields_trigger before update on profiles for each row execute function protect_subscription_fields();
    grant execute on all functions in schema public to anon, authenticated, service_role;
  `);
  await db.exec(await migration('20261214230400_server_checked_achievement_rewards.sql'));
}, 30000);
afterAll(() => db?.close());

beforeEach(async () => {
  await as('postgres');
  await db.exec(`
    alter table profiles disable trigger user;
    update profiles set subscription_status = 'free', premium_expires_at = null;
    alter table profiles enable trigger user;
    delete from achievement_rewards; delete from egg_logs; delete from hens;
    delete from feed_records; delete from transactions; delete from daily_chores;
  `);
});

describe('achievement rules', () => {
  it('match the achievements the app shows', async () => {
    const app = buildAchievements([], [], 0).map(({ id, tier, target }) => ({ id, tier, target }));
    const server = [];
    for (const { id } of app) {
      const { rows } = await db.query<{ tier: string; target: number }>('select tier, target from achievement_rule($1)', [id]);
      server.push({ id, ...rows[0] });
    }
    expect(server).toEqual(app);
  });

  it('unlock the same achievements as the app for the same data', async () => {
    const hen = '00000000-0000-4000-8000-00000000a001';
    const henRows = Array.from({ length: 6 }, (_, i) => ({ user_id: member, is_active: i < 5 }));
    for (const row of henRows) await db.query('insert into hens(user_id, is_active) values ($1, $2)', [row.user_id, row.is_active]);
    const eggRows: Array<[number, number, string | null]> = [];
    for (let offset = -8; offset <= 0; offset += 1) eggRows.push([offset, offset === -3 ? 11 : 2, offset === -2 ? hen : null]);
    eggRows.push([-40, 0, null], [-41, 4, null]);
    await eggs(member, eggRows);
    await db.exec(`insert into feed_records(user_id) select '${member}' from generate_series(1, 10);
      insert into transactions(user_id) values ('${member}'); insert into daily_chores(user_id) values ('${member}');`);

    const appEggs = eggRows.map(([offset, count, hen_id]) => ({ date: day(offset), count, hen_id }));
    const streak = computeLogStreak(appEggs, day(0)).current;
    const unlockedInApp = buildAchievements(
      appEggs as never, henRows as never, streak, Array(10).fill({}) as never, [{}] as never, [{}] as never,
    ).filter((a) => a.unlocked).map((a) => a.id).sort();

    const { rows } = await db.query<{ id: string }>(`
      select a.id from unnest($1::text[]) as a(id), achievement_rule(a.id) r
      where achievement_progress($2, r.metric) >= r.target order by a.id`,
    [buildAchievements([], [], 0).map((a) => a.id), member]);
    expect(rows.map((r) => r.id)).toEqual(unlockedInApp);
    expect(unlockedInApp).toEqual(expect.arrayContaining(['first-egg', 'dozen', 'streak-7', 'flock-5', 'super-day', 'feed-tracker']));
  });
});

describe('claim_achievement_reward', () => {
  it('records nothing for an achievement the user has not earned', async () => {
    expect(await claim('thousand-eggs')).toEqual({ inserted: false, granted_days: 0, eligible: false });
    const { rows } = await db.query('select 1 from achievement_rewards');
    expect(rows).toHaveLength(0);
    expect(await premiumDays()).toBe(0);
  });

  it('grants the days of the rule tier, not the tier the app sends', async () => {
    await eggs(member, [[0, 1, null]]);
    expect(await claim('first-egg', 'diamond')).toEqual({ inserted: true, granted_days: 1, eligible: true });
    expect(await premiumDays()).toBe(1);
    expect(await claim('first-egg', 'diamond')).toEqual({ inserted: false, granted_days: 0, eligible: true });
    expect(await premiumDays()).toBe(1);
  });

  it('lets a claim succeed once the requirement is met', async () => {
    await eggs(member, [[0, 11, null]]);
    expect((await claim('dozen')).eligible).toBe(false);
    await eggs(member, [[-1, 1, null]]);
    expect(await claim('dozen')).toEqual({ inserted: true, granted_days: 1, eligible: true });
  });

  it('counts the data of the whole farm, as the app does', async () => {
    for (let i = 0; i < 5; i += 1) await db.query('insert into hens(user_id) values ($1)', [farmOwner]);
    expect(await claim('flock-5', 'bronze')).toEqual({ inserted: true, granted_days: 2, eligible: true });
    expect((await claim('flock-5', 'bronze', loner)).eligible).toBe(false);
  });

  it('counts a streak of logged days, including days with no eggs, up to yesterday', async () => {
    await eggs(member, [[-1, 0, null], [-2, 1, null], [-3, 0, null], [-4, 2, null], [-5, 1, null], [-6, 1, null]]);
    expect((await claim('streak-7')).eligible).toBe(false);
    await eggs(member, [[-7, 1, null]]);
    expect(await claim('streak-7')).toEqual({ inserted: true, granted_days: 1, eligible: true });
  });

  it('does not count a streak that ended days ago or has a gap', async () => {
    await eggs(member, [[-3, 1, null], [-4, 1, null], [-5, 1, null], [-6, 1, null], [-7, 1, null], [-8, 1, null], [-9, 1, null]]);
    expect((await claim('streak-7')).eligible).toBe(false);
    await eggs(member, [[0, 1, null], [-1, 1, null]]);
    expect((await claim('streak-7')).eligible).toBe(false);
  });

  it('stops at seven days of premium in total', async () => {
    await eggs(member, Array.from({ length: 30 }, (_, i) => [-i, 4, null] as [number, number, null]));
    expect((await claim('streak-30')).granted_days).toBe(3);
    expect((await claim('hundred-eggs')).granted_days).toBe(2);
    expect((await claim('dozen')).granted_days).toBe(1);
    expect((await claim('first-egg')).granted_days).toBe(1);
    expect(await claim('streak-7')).toEqual({ inserted: true, granted_days: 0, eligible: true });
    expect(await premiumDays()).toBe(7);
  });

  it('rejects unknown achievements and anonymous calls', async () => {
    await as('authenticated', member);
    expect(await attempt(`select claim_achievement_reward('free-week','diamond')`)).toBe('invalid achievement id');
    await as('anon');
    expect(await attempt(`select claim_achievement_reward('first-egg','bronze')`)).toMatch(/permission denied/);
  });

  it('keeps the rule and progress helpers out of reach of users', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await as(role, member);
      expect(await attempt(`select achievement_progress($1, 'total_eggs')`, [loner])).toMatch(/permission denied/);
      expect(await attempt(`select * from achievement_rule('first-egg')`)).toMatch(/permission denied/);
    }
  });
});

describe('rollback', () => {
  it('restores the previous claim function and removes the helpers', async () => {
    const rollback = await readFile(new URL('../../supabase/rollback/20261214230400_server_checked_achievement_rewards.rollback.sql', import.meta.url), 'utf8');
    const copy = new PGlite();
    try {
      await copy.exec(`create role anon; create role authenticated; create role service_role;
        create schema auth; create function auth.uid() returns uuid language sql as $$select null::uuid$$;
        create table achievement_rewards(user_id uuid, achievement_id text, granted_days integer default 0, unique(user_id, achievement_id));
        create table egg_logs(user_id uuid, date date, count integer, hen_id uuid);
        create table hens(user_id uuid, is_active boolean); create table feed_records(user_id uuid);
        create table transactions(user_id uuid); create table daily_chores(user_id uuid);
        create function get_farm_user_ids(_uid uuid) returns setof uuid language sql as $$select _uid$$;
        create function grant_premium_days(_user_id uuid, _days integer) returns void language sql as $$select$$;`);
      await copy.exec(await migration('20261214230400_server_checked_achievement_rewards.sql'));
      await copy.exec(rollback);
      const { rows } = await copy.query<{ proname: string; body: string }>(`select proname, prosrc as body from pg_proc
        where proname in ('claim_achievement_reward', 'achievement_rule', 'achievement_progress')`);
      expect(rows.map((r) => r.proname)).toEqual(['claim_achievement_reward']);
      expect(rows[0].body).toContain(`WHEN 'diamond' THEN 5`);
      expect(rows[0].body).not.toContain('achievement_progress');
    } finally {
      await copy.close();
    }
  });
});
