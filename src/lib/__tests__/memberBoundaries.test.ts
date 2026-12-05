import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'vitest';

test('member access stays within its invitation and export privileges', async () => {
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
create table public.coop_settings(id uuid primary key,coop_name text);
create table public.farm_members(farm_id uuid,user_id uuid,role text,unique(farm_id,user_id));
create table public.farm_invitations(id uuid primary key,token text,invited_by uuid,farm_id uuid,email text,status text,expires_at timestamptz);
create table public.backup_exports(id uuid); create table public.generated_reports(id uuid);
grant all on all tables in schema public to authenticated,service_role;`);
await db.exec(readFileSync('supabase/migrations/20261205114500_bind_member_actions_and_exports.sql','utf8'));
const [farm,owner,guest,inv]=[1,2,3,4].map(v=>'00000000-0000-4000-8000-'+String(v).padStart(12,'0'));
await db.query('insert into auth.users values ($1,$2,now())',[guest,'guest@example.test']);
await db.query('insert into public.coop_settings values ($1,$2)',[farm,'test']);
await db.query('insert into public.farm_members values ($1,$2,$3)',[farm,owner,'owner']);
await db.query("insert into public.farm_invitations(id,token,invited_by,farm_id,email,status,expires_at) values($1,'fixture',$2,$3,'guest@example.test','pending',now()+interval '1 day')",[inv,owner,farm]);
const take=()=>db.query<{membership_role:string}>("select membership_role from public.accept_member_invitation('fixture',$1)",[guest]);
await db.query("update public.farm_members set role='editor' where user_id=$1",[owner]);
await assert.rejects(take);
await db.query("update public.farm_members set role='owner' where user_id=$1",[owner]);
assert.equal((await take()).rows[0].membership_role,'viewer');
await assert.rejects(take);
assert.equal((await db.query<{a:boolean;b:boolean;c:boolean}>("select has_table_privilege('authenticated','public.backup_exports','INSERT') as a, has_table_privilege('authenticated','public.farm_members','DELETE') as b, has_function_privilege('authenticated','public.accept_member_invitation(text,uuid)','EXECUTE') as c")).rows.every(r=>!r.a&&!r.b&&!r.c),true);
await db.close();
}, 30000);
