// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const member = '00000000-0000-4000-8000-000000000001';
const admin = '00000000-0000-4000-8000-000000000002';
const referrer = '00000000-0000-4000-8000-000000000003';
const oldMember = '00000000-0000-4000-8000-000000000004';
const farmOwner = '00000000-0000-4000-8000-000000000005';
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
async function as(role: 'anon' | 'authenticated' | 'service_role' | 'postgres', user = '') {
  const claimRole = role === 'postgres' ? '' : role;
  await db.exec(`reset role;${role === 'postgres' ? '' : `set role ${role};`}
    select set_config('request.jwt.claim.sub','${user}',false), set_config('request.jwt.claim.role','${claimRole}',false);`);
}
async function profile(id: string) {
  await as('postgres');
  return (await db.query<{ subscription_status: string; premium_expires_at: string | null; is_lifetime_premium: boolean }>(
    'select subscription_status, premium_expires_at, is_lifetime_premium from profiles where user_id=$1', [id])).rows[0];
}
async function reset() {
  await as('postgres');
  await db.exec(`alter table profiles disable trigger user;
    update profiles set subscription_status='free', premium_expires_at=null, is_lifetime_premium=false;
    alter table profiles enable trigger user; delete from referrals; delete from achievement_rewards; delete from egg_logs;`);
}
async function attempt(sql: string, params: unknown[] = []) {
  try { await db.query(sql, params); return 'ok'; } catch (error) { return (error as Error).message; }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select nullif(current_setting('request.jwt.claim.role',true),'')$$;
    grant usage on schema auth to anon,authenticated,service_role;
    grant execute on all functions in schema auth to anon,authenticated,service_role;
    create type app_role as enum ('admin','user');
    create table user_roles(user_id uuid, role app_role);
    create function has_role(_user_id uuid,_role app_role) returns boolean language sql stable security definer set search_path=public
      as $$select exists(select 1 from public.user_roles where user_id=_user_id and role=_role)$$;
    create table profiles(user_id uuid primary key, subscription_status text default 'free', premium_expires_at timestamptz,
      is_lifetime_premium boolean not null default false, referral_code text, referred_by text, stripe_customer_id text,
      display_name text, created_at timestamptz not null default now());
    create table referrals(id uuid primary key default gen_random_uuid(), referrer_user_id uuid not null, referred_user_id uuid not null unique,
      rewarded boolean not null default false, rewarded_at timestamptz, redeemed_at timestamptz, created_at timestamptz default now());
    create table achievement_rewards(user_id uuid not null, achievement_id text not null, granted_days integer not null default 0,
      unique (user_id, achievement_id));
    create table egg_logs(id uuid primary key default gen_random_uuid(), user_id uuid);
    create table rate_limits(user_id uuid, function_name text, window_start timestamptz, request_count integer,
      unique (user_id, function_name, window_start));
    create table farm_members(owner_id uuid, member_id uuid);
    create function get_farm_user_ids(_uid uuid) returns setof uuid language sql stable security definer set search_path=public
      as $$select _uid union select member_id from farm_members where owner_id=_uid union select owner_id from farm_members where member_id=_uid$$;
    grant select on profiles, referrals to anon, authenticated;
    grant select, insert on egg_logs, achievement_rewards to authenticated;
    grant update (referral_code, subscription_status, premium_expires_at) on profiles to authenticated;
    insert into user_roles values ('${admin}','admin');
    insert into profiles(user_id, referral_code, created_at) values
      ('${member}',null,now()), ('${admin}',null,now()), ('${referrer}','REFCODE1',now() - interval '1 year'),
      ('${oldMember}',null,now() - interval '30 days'), ('${farmOwner}',null,now() - interval '30 days');
  `);
  for (const [file, name] of [
    ['20260305105124_c71fbbc3-36c3-42db-bf90-cafda357b41a.sql', 'grant_premium_days'],
    ['20260419173448_4a47006c-2291-4d64-869c-bcd55975338e.sql', 'guard_premium_expires_at'],
    ['20260419173448_4a47006c-2291-4d64-869c-bcd55975338e.sql', 'set_lifetime_premium'],
    ['20260823180000_fix_signup_trial_grant.sql', 'protect_subscription_fields'],
    ['20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql', 'process_referral'],
    ['20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql', 'grant_referral_reward_for_referred'],
    ['20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql', 'trigger_referral_on_first_egg'],
    ['20260908155716_13acaded-5b17-442c-ae67-2ffb1205a4e1.sql', 'claim_achievement_reward'],
    ['20260409202134_4d6a8c97-2e6a-47e9-8238-b956849a8d6c.sql', 'check_rate_limit'],
    ['20260411083606_7a0f737a-0d16-437c-88df-2cf80eac4bc1.sql', 'get_farm_member_display_names'],
  ]) await db.exec(await fn(file, name));
  await db.exec(`
    insert into farm_members values ('${farmOwner}', '${member}');
    update profiles set display_name = 'Gårdsmedlem' where user_id = '${member}';
    create trigger referral_reward_on_first_egg after insert on egg_logs for each row execute function trigger_referral_on_first_egg();
    create trigger guard_premium_expires_at_trigger before update on profiles for each row execute function guard_premium_expires_at();
    create trigger protect_subscription_fields_trigger before update on profiles for each row execute function protect_subscription_fields();
    -- Supabase grants new functions in public to these roles by default.
    grant execute on all functions in schema public to anon, authenticated, service_role;
  `);
}, 30000);
afterAll(() => db?.close());

describe('before the lock migration', () => {
  it('lets an anonymous request give a never-paid account a century of premium', async () => {
    await reset();
    await as('anon');
    expect(await attempt('select grant_premium_days($1, 36500)', [member])).toBe('ok');
    const row = await profile(member);
    expect(row.subscription_status).toBe('premium');
    expect(new Date(row.premium_expires_at!).getFullYear()).toBeGreaterThan(new Date().getFullYear() + 90);
  });

  it('lets a user attach an old account to a referral code', async () => {
    await reset();
    await as('authenticated', member);
    const { rows } = await db.query<{ ok: boolean }>('select process_referral($1,$2) ok', ['refcode1', oldMember]);
    expect(rows[0].ok).toBe(true);
  });

  it('records achievement rewards without ever reaching the profile', async () => {
    await reset();
    await as('authenticated', member);
    const { rows } = await db.query<{ r: { granted_days: number } }>(`select claim_achievement_reward('first-egg','gold') r`);
    expect(rows[0].r.granted_days).toBe(3);
    expect((await profile(member)).subscription_status).toBe('free');
  });

  it('lets anyone read farm member names for another user and bump their rate limits', async () => {
    await reset();
    await as('anon');
    const names = await db.query('select * from get_farm_member_display_names($1)', [farmOwner]);
    expect(names.rows).toHaveLength(1);
    expect(await attempt(`select check_rate_limit($1,'agda-chat',1,1)`, [member])).toBe('ok');
  });
});

describe('after the lock migration', () => {
  beforeAll(async () => {
    await as('postgres');
    await db.exec(await migration('20261214230000_lock_premium_grants.sql'));
  });

  it('refuses anonymous and member calls to the internal grant functions', async () => {
    await reset();
    for (const [role, user] of [['anon', ''], ['authenticated', member]] as const) {
      await as(role, user);
      expect(await attempt('select grant_premium_days($1, 36500)', [member])).toMatch(/permission denied/);
      expect(await attempt('select set_lifetime_premium($1, true)', [member])).toMatch(/permission denied/);
      expect(await attempt('select grant_referral_reward_for_referred($1)', [member])).toMatch(/permission denied/);
    }
    expect((await profile(member)).subscription_status).toBe('free');
  });

  it('keeps the signup branch for requests without a role, but not for anonymous API calls', async () => {
    await reset();
    await as('postgres');
    await db.exec(`update profiles set subscription_status='premium', premium_expires_at=now()+interval '7 days' where user_id='${member}'`);
    expect((await profile(member)).subscription_status).toBe('premium');

    await reset();
    await db.exec(`select set_config('request.jwt.claim.role','anon',false);
      update profiles set subscription_status='premium', premium_expires_at=now()+interval '7 days' where user_id='${member}'`);
    expect((await profile(member)).subscription_status).toBe('free');
  });

  it('lets admins change premium through admin_set_premium only', async () => {
    await reset();
    await as('authenticated', member);
    expect(await attempt(`select admin_set_premium($1,'lifetime')`, [member])).toMatch(/Endast administratörer/);
    await as('anon');
    expect(await attempt(`select admin_set_premium($1,'lifetime')`, [member])).toMatch(/permission denied/);

    await as('authenticated', admin);
    expect(await attempt(`select admin_set_premium($1,'days',30)`, [member])).toBe('ok');
    let row = await profile(member);
    expect(row.subscription_status).toBe('premium');
    expect(row.is_lifetime_premium).toBe(false);

    await as('authenticated', admin);
    expect(await attempt(`select admin_set_premium($1,'lifetime')`, [member])).toBe('ok');
    expect((await profile(member)).is_lifetime_premium).toBe(true);

    await as('authenticated', admin);
    expect(await attempt(`select admin_set_premium($1,'free')`, [member])).toBe('ok');
    row = await profile(member);
    expect(row).toMatchObject({ subscription_status: 'free', premium_expires_at: null, is_lifetime_premium: false });

    await as('authenticated', admin);
    expect(await attempt(`select admin_set_premium($1,'days',0)`, [member])).toMatch(/mellan 1 och 3650/);
  });

  it('accepts a referral only for the caller’s own new account', async () => {
    await reset();
    await as('authenticated', member);
    const forOther = await db.query<{ ok: boolean }>('select process_referral($1,$2) ok', ['refcode1', oldMember]);
    expect(forOther.rows[0].ok).toBe(false);
    await as('anon');
    expect(await attempt('select process_referral($1,$2)', ['refcode1', member])).toMatch(/permission denied/);
    await as('authenticated', oldMember);
    const oldAccount = await db.query<{ ok: boolean }>('select process_referral($1,$2) ok', ['refcode1', oldMember]);
    expect(oldAccount.rows[0].ok).toBe(false);
    await as('authenticated', member);
    const own = await db.query<{ ok: boolean }>('select process_referral($1,$2) ok', ['refcode1', member]);
    expect(own.rows[0].ok).toBe(true);
  });
});

describe('after the reward and RPC migration', () => {
  beforeAll(async () => {
    await as('postgres');
    await db.exec(await migration('20261214230300_restore_rewards_and_internal_rpcs.sql'));
  });

  it('extends premium when a member claims an achievement, up to seven days in total', async () => {
    await reset();
    await as('authenticated', member);
    const claim = async (id: string, tier: string) =>
      (await db.query<{ r: { inserted: boolean; granted_days: number } }>('select claim_achievement_reward($1,$2) r', [id, tier])).rows[0].r;
    expect(await claim('first-egg', 'gold')).toEqual({ inserted: true, granted_days: 3 });
    const first = await profile(member);
    expect(first.subscription_status).toBe('premium');
    const days = (iso: string) => Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
    expect(days(first.premium_expires_at!)).toBe(3);

    await as('authenticated', member);
    expect(await claim('first-egg', 'gold')).toEqual({ inserted: false, granted_days: 0 });
    expect(await claim('ten-eggs', 'diamond')).toEqual({ inserted: true, granted_days: 0 });
    expect(await claim('streak', 'silver')).toEqual({ inserted: true, granted_days: 2 });
    expect(days((await profile(member)).premium_expires_at!)).toBe(5);
  });

  it('gives both sides 30 days when a referred member logs a first egg', async () => {
    await reset();
    await as('authenticated', member);
    expect((await db.query<{ ok: boolean }>('select process_referral($1,$2) ok', ['refcode1', member])).rows[0].ok).toBe(true);
    await db.query('insert into egg_logs(user_id) values ($1)', [member]);
    for (const id of [member, referrer]) {
      const row = await profile(id);
      expect(row.subscription_status).toBe('premium');
      expect(new Date(row.premium_expires_at!).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
    }
    await as('authenticated', member);
    await db.query('insert into egg_logs(user_id) values ($1)', [member]);
    expect(new Date((await profile(member)).premium_expires_at!).getTime()).toBeLessThan(Date.now() + 31 * 86_400_000);
  });

  it('still reverts subscription changes a member writes directly', async () => {
    await reset();
    await as('authenticated', member);
    await db.query(`update profiles set subscription_status='premium', premium_expires_at=now()+interval '1 year', referral_code='MINE' where user_id=$1`, [member]);
    expect((await profile(member)).subscription_status).toBe('free');
    await as('authenticated', member);
    expect(await attempt('select grant_premium_days($1, 30)', [member])).toMatch(/permission denied/);
  });

  it('leaves the marker off after a grant, so later updates in the same transaction are checked', async () => {
    await reset();
    await as('service_role');
    await db.exec(`begin; select grant_premium_days('${member}', 1);`);
    await db.exec(`set local role authenticated; select set_config('request.jwt.claim.role','authenticated',true), set_config('request.jwt.claim.sub','${member}',true);
      update profiles set premium_expires_at=now()+interval '5 years' where user_id='${member}'; commit;`);
    expect(new Date((await profile(member)).premium_expires_at!).getTime()).toBeLessThan(Date.now() + 2 * 86_400_000);
  });

  it('rejects zero and negative grants', async () => {
    await as('service_role');
    expect(await attempt('select grant_premium_days($1, 0)', [member])).toMatch(/positive number/);
    expect(await attempt('select grant_premium_days($1, -5)', [member])).toMatch(/positive number/);
  });

  it('keeps the rate limit counter and farm member names to their owners', async () => {
    await reset();
    for (const [role, user] of [['anon', ''], ['authenticated', member]] as const) {
      await as(role, user);
      expect(await attempt(`select check_rate_limit($1,'agda-chat',1,1)`, [member])).toMatch(/permission denied/);
    }
    await as('service_role');
    expect(await attempt(`select check_rate_limit($1,'agda-chat',1,1)`, [member])).toBe('ok');

    await as('anon');
    expect(await attempt('select * from get_farm_member_display_names($1)', [farmOwner])).toMatch(/permission denied/);
    await as('authenticated', oldMember);
    expect((await db.query('select * from get_farm_member_display_names($1)', [farmOwner])).rows).toHaveLength(0);
    await as('authenticated', farmOwner);
    expect((await db.query('select * from get_farm_member_display_names($1)', [farmOwner])).rows)
      .toEqual([{ user_id: member, display_name: 'Gårdsmedlem' }]);
  });
});

describe('rollback scripts', () => {
  it('apply cleanly in reverse order', async () => {
    await as('postgres');
    const rollback = (name: string) => readFile(new URL(`../../supabase/rollback/${name}`, import.meta.url), 'utf8');
    await db.exec(await rollback('20261214230300_restore_rewards_and_internal_rpcs.rollback.sql'));
    await db.exec(await rollback('20261214230000_lock_premium_grants.rollback.sql'));
    const { rows } = await db.query<{ n: number }>(`select count(*)::int n from pg_proc where proname='admin_set_premium'`);
    expect(rows[0].n).toBe(0);
    await as('service_role');
    expect(await attempt('select grant_premium_days($1, 1)', [member])).toBe('ok');
  });
});
