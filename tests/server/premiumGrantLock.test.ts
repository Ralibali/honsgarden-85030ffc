// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const member = '00000000-0000-4000-8000-000000000001';
const admin = '00000000-0000-4000-8000-000000000002';
const referrer = '00000000-0000-4000-8000-000000000003';
const oldMember = '00000000-0000-4000-8000-000000000004';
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
    alter table profiles enable trigger user; delete from referrals;`);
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
      created_at timestamptz not null default now());
    create table referrals(id uuid primary key default gen_random_uuid(), referrer_user_id uuid not null, referred_user_id uuid not null unique,
      rewarded boolean not null default false, rewarded_at timestamptz, redeemed_at timestamptz, created_at timestamptz default now());
    grant select on profiles, referrals to anon, authenticated;
    insert into user_roles values ('${admin}','admin');
    insert into profiles(user_id, referral_code, created_at) values
      ('${member}',null,now()), ('${admin}',null,now()), ('${referrer}','REFCODE1',now() - interval '1 year'),
      ('${oldMember}',null,now() - interval '30 days');
  `);
  for (const [file, name] of [
    ['20260305105124_c71fbbc3-36c3-42db-bf90-cafda357b41a.sql', 'grant_premium_days'],
    ['20260419173448_4a47006c-2291-4d64-869c-bcd55975338e.sql', 'guard_premium_expires_at'],
    ['20260419173448_4a47006c-2291-4d64-869c-bcd55975338e.sql', 'set_lifetime_premium'],
    ['20260823180000_fix_signup_trial_grant.sql', 'protect_subscription_fields'],
    ['20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql', 'process_referral'],
    ['20260702195946_7759a597-f6f0-4ba5-87f4-016af25911c9.sql', 'grant_referral_reward_for_referred'],
  ]) await db.exec(await fn(file, name));
  await db.exec(`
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
});

describe('after the lock migration', () => {
  beforeAll(async () => {
    await as('postgres');
    await db.exec(await migration('20261214120000_lock_premium_grants.sql'));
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
