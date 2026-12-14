// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const owner = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const formerMember = '00000000-0000-4000-8000-000000000003';
const post = '10000000-0000-4000-8000-000000000001';
const otherPost = '10000000-0000-4000-8000-000000000002';
const hiddenPost = '10000000-0000-4000-8000-000000000003';
const reply = '20000000-0000-4000-8000-000000000001';
const otherReply = '20000000-0000-4000-8000-000000000002';
const anotherReply = '20000000-0000-4000-8000-000000000003';
const migrationPath = 'supabase/migrations/20261214200000_community_replies_and_helpful_answers.sql';
let db: PGlite;

async function asUser(userId: string) {
  await db.exec('reset role');
  await db.query("select set_config('claim.uid', $1, false)", [userId]);
  await db.exec('set role authenticated');
}
const choose = (postId = post, replyId = reply, userId = owner) => db.query(
  'insert into community_helpful_answers(post_id,comment_id,user_id) values($1,$2,$3) returning comment_id',
  [postId, replyId, userId],
);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('claim.uid',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create type app_role as enum('admin','user');
    create function public.has_role(uuid,app_role) returns boolean language sql stable as $$select false$$;
    create table profiles(user_id uuid primary key references auth.users(id) on delete cascade);
    create table notifications(author_id uuid);
    create table community_posts(
      id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
      content text not null, created_at timestamptz not null default now(), is_pinned boolean not null default false
    );
    create table community_comments(
      id uuid primary key default gen_random_uuid(), post_id uuid not null references community_posts(id) on delete cascade,
      user_id uuid not null references auth.users(id) on delete cascade, content text not null default '',
      image_url text, created_at timestamptz not null default now()
    );
    create table community_reactions(id uuid primary key,post_id uuid,comment_id uuid,user_id uuid);
    alter table community_posts enable row level security;
    alter table community_comments enable row level security;
    alter table community_reactions enable row level security;
    grant select on profiles to authenticated;
    grant select,insert,update,delete on community_posts,community_comments,community_reactions to authenticated;
    -- Simulate a legacy permissive write policy; the new restrictive policy must
    -- still reject forged authors and inaccessible parents.
    create policy legacy_comment_insert on community_comments for insert to authenticated with check(true);
    create policy own_comment_update on community_comments for update to authenticated
      using(user_id=auth.uid()) with check(user_id=auth.uid());
    create policy own_comment_delete on community_comments for delete to authenticated using(user_id=auth.uid());
  `);
  // Exercise the actual pre-existing read rules, not a more permissive substitute.
  await db.exec(await readFile('drizzle/migrations/0002_tighten_community_and_notice_reads.sql', 'utf8'));
  await db.exec(await readFile('supabase/migrations/20261111181952_community_post_authors.sql', 'utf8'));
  await db.exec(await readFile(migrationPath, 'utf8'));
}, 30000);

beforeEach(async () => {
  await db.exec('reset role; truncate auth.users cascade');
  await db.query('insert into auth.users(id) values($1),($2),($3)', [owner, member, formerMember]);
  await db.query('insert into profiles(user_id) values($1),($2)', [owner, member]);
  await db.query(`insert into community_posts(id,user_id,content) values
    ($1,$4,'Fråga'),($2,$4,'Annan fråga'),($3,$5,'Dolt inlägg')`, [post, otherPost, hiddenPost, owner, formerMember]);
  await db.query(`insert into community_comments(id,post_id,user_id,content) values
    ($1,$4,$6,'Första svaret'),($2,$5,$6,'Annan tråd'),($3,$4,$6,'Ett till svar')`,
  [reply, otherReply, anotherReply, post, otherPost, member]);
});
afterAll(async () => { await db.close(); });

describe('community reply and helpful-answer permissions', () => {
  it('lets a signed-in member reply to a visible post without changing existing read access', async () => {
    await asUser(member);
    expect((await db.query('select id from community_posts order by id')).rows).toEqual([{ id: post }, { id: otherPost }]);
    expect((await db.query('insert into community_comments(post_id,user_id,content) values($1,$2,$3) returning content',
      [post, member, 'Mitt svar'])).rows).toEqual([{ content: 'Mitt svar' }]);
    await expect(db.query('insert into community_comments(post_id,user_id,content) values($1,$2,$3)',
      [post, owner, 'Förfalskad avsändare'])).rejects.toThrow();
    await expect(db.query('insert into community_comments(post_id,user_id,content) values($1,$2,$3)',
      [hiddenPost, member, 'Svar på dolt inlägg'])).rejects.toThrow();
  });

  it('preserves comment identity even when a member can edit their own text', async () => {
    await asUser(member);
    expect((await db.query('update community_comments set content=$1 where id=$2 returning content', ['Rättad text', reply])).rows)
      .toEqual([{ content: 'Rättad text' }]);
    await expect(db.query('update community_comments set post_id=$1 where id=$2', [otherPost, reply])).rejects.toThrow();
    await expect(db.query('update community_comments set user_id=$1 where id=$2', [owner, reply])).rejects.toThrow();
    await expect(db.query('update community_comments set id=gen_random_uuid() where id=$1', [reply])).rejects.toThrow();
    await expect(db.query("update community_comments set created_at=now()+interval '1 day' where id=$1", [reply])).rejects.toThrow();
  });

  it('allows only the post author to choose, replace and remove one helpful answer', async () => {
    await asUser(member);
    await expect(choose(post, reply, member)).rejects.toThrow();
    await expect(choose(post, reply, owner)).rejects.toThrow();
    await asUser(owner);
    expect((await choose()).rows).toEqual([{ comment_id: reply }]);
    await expect(choose(post, anotherReply)).rejects.toThrow();
    expect((await db.query('update community_helpful_answers set comment_id=$1 where post_id=$2 returning comment_id',
      [anotherReply, post])).rows).toEqual([{ comment_id: anotherReply }]);
    await asUser(member);
    expect((await db.query('select comment_id from community_helpful_answers')).rows).toEqual([{ comment_id: anotherReply }]);
    expect((await db.query('update community_helpful_answers set comment_id=$1 where post_id=$2 returning post_id', [reply, post])).rows).toEqual([]);
    expect((await db.query('delete from community_helpful_answers returning post_id')).rows).toEqual([]);
    await asUser(owner);
    expect((await db.query('delete from community_helpful_answers returning post_id')).rows).toEqual([{ post_id: post }]);
  });

  it('rejects a reply from a different thread even when the chooser owns both posts', async () => {
    await asUser(owner);
    await expect(choose(post, otherReply)).rejects.toThrow();
    await choose();
    await expect(db.query('update community_helpful_answers set comment_id=$1 where post_id=$2', [otherReply, post])).rejects.toThrow();
    await expect(db.query('update community_helpful_answers set user_id=$1 where post_id=$2', [member, post])).rejects.toThrow();
    expect((await db.query('select post_id,comment_id from community_helpful_answers')).rows).toEqual([{ post_id: post, comment_id: reply }]);
  });

  it('removes a selection when its reply is deleted and removes account-owned selections by cascade', async () => {
    await asUser(owner);
    await choose();
    await asUser(member);
    await db.query('delete from community_comments where id=$1', [reply]);
    expect((await db.query('select * from community_helpful_answers')).rows).toEqual([]);
    await asUser(owner);
    await choose(post, anotherReply);
    await db.exec('reset role');
    await db.query('delete from auth.users where id=$1', [owner]);
    expect((await db.query('select * from community_helpful_answers')).rows).toEqual([]);
  });

  it('hides helpful answers when the parent becomes inaccessible and grants nothing to anonymous users', async () => {
    await asUser(owner);
    await choose();
    await db.exec('reset role');
    await db.query('delete from profiles where user_id=$1', [owner]);
    await asUser(member);
    expect((await db.query('select * from community_helpful_answers')).rows).toEqual([]);
    await db.exec('reset role; set role anon');
    await expect(db.query('select * from community_helpful_answers')).rejects.toThrow();
    await expect(choose()).rejects.toThrow();
  });

  it('can roll back the added feature without deleting posts or replies', async () => {
    await asUser(owner);
    await choose();
    await db.exec('reset role');
    await db.exec(await readFile('supabase/rollback/20261214200000_community_replies_and_helpful_answers.rollback.sql', 'utf8'));
    expect((await db.query('select count(*)::int as count from community_posts')).rows).toEqual([{ count: 3 }]);
    expect((await db.query('select count(*)::int as count from community_comments')).rows).toEqual([{ count: 3 }]);
    await db.exec(await readFile(migrationPath, 'utf8'));
  });
});
