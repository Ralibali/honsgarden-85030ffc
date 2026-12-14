// Real multi-session PostgreSQL tests for the editorial queue (0006 + 0007).
// PGlite has one connection, so lock contention and killed sessions are tested here.
// Runs only against a disposable local database:
//   EDITORIAL_CONTROL_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/editorial_test node --test scripts/sql/editorial-control.pg.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';

const url = process.env.EDITORIAL_CONTROL_TEST_DATABASE_URL;
const target = url ? new URL(url) : null;
const disposable = target && ['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) && /test/.test(target.pathname);
const skip = disposable ? false : 'set EDITORIAL_CONTROL_TEST_DATABASE_URL to a local database whose name contains "test"';
if (skip && process.env.EDITORIAL_CONTROL_REQUIRE_PG === '1') throw new Error('Real PostgreSQL queue tests were required but cannot run: ' + skip);

const HASH = 'a'.repeat(64);
const COMMIT = 'c'.repeat(40);
const CHECKLIST = {
  facts: 'pass', sources: 'pass', search_intent: 'pass', language: 'pass',
  internal_links: 'pass', affiliate_links: 'not_applicable', metadata: 'pass',
};
let sql;

async function call(name, ...args) {
  assert.match(name, /^[a-z_]+$/);
  const placeholders = args.map((_, i) => `$${i + 1}`).join(',');
  const rows = await sql.unsafe(`select editorial_control.${name}(${placeholders}) as value`, args.map(a => (a && typeof a === 'object' ? sql.json(a) : a)));
  return rows[0].value;
}

async function enqueue(key, site = 'honsgarden') {
  const origin = site === 'honsgarden' ? 'https://honsgarden.se' : 'https://odlingsdagboken.com';
  return call('enqueue_task', site, key, 'create', `${origin}/blogg/${key}`, key, null, null);
}

async function approvedAndClaimed(key, publisher) {
  await enqueue(key);
  const w = await call('claim_task', 'honsgarden', `writer-${key}`, key, 300);
  const s = await call('submit_for_review', w.id, w.lease_owner, w.fencing_token, `git:${COMMIT}:content/editorial/articles/${key}.json`, HASH, `content-${key}`);
  const r = await call('claim_for_review', 'honsgarden', `reviewer-${key}`, key, 300);
  await call('record_review', w.id, r.lease_owner, r.fencing_token, s.review_id, 'approved', CHECKLIST, null);
  return call('claim_task', 'honsgarden', publisher, key, 300);
}

const settle = promises => Promise.allSettled(promises);

before(async () => {
  if (skip) return;
  const { default: postgres } = await import('postgres');
  sql = postgres(url, { max: 30, onnotice: () => {}, prepare: false });
  for (const role of ['anon', 'authenticated', 'service_role']) {
    await sql.unsafe(`do $$ begin create role ${role}; exception when duplicate_object then null; end $$`);
  }
});

beforeEach(async () => {
  if (skip) return;
  await sql.unsafe('drop schema if exists editorial_control cascade');
  await sql.unsafe(await readFile(new URL('./editorial-control.sql', import.meta.url), 'utf8'));
  await sql.unsafe(await readFile(new URL('./editorial-review-gate.sql', import.meta.url), 'utf8'));
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 2, '2026-01-01', true);
  await call('configure_site', 'odlingsdagboken', 'https://odlingsdagboken.com', 2, '2026-01-01', true);
});

after(async () => {
  if (skip) return;
  await sql.unsafe('drop schema if exists editorial_control cascade');
  await sql.end({ timeout: 5 });
});

test('20 simultaneous workers share 5 tasks without two holding the same one', { skip }, async () => {
  for (let i = 0; i < 5; i++) await enqueue(`task-${i}`);
  const results = await settle(Array.from({ length: 20 }, (_, i) => call('claim_task', 'honsgarden', `worker-${i}`, null, 300)));
  assert.ok(results.every(r => r.status === 'fulfilled'), JSON.stringify(results.filter(r => r.status === 'rejected').map(r => r.reason.message)));
  const won = results.map(r => r.value).filter(Boolean);
  assert.equal(won.length, 5);
  assert.equal(new Set(won.map(t => t.id)).size, 5);
  assert.ok(won.every(t => t.fencing_token === 1 && t.attempts === 1));
});

test('10 simultaneous reviewers: exactly one gets the open version', { skip }, async () => {
  await enqueue('article');
  const w = await call('claim_task', 'honsgarden', 'writer', null, 300);
  await call('submit_for_review', w.id, 'writer', w.fencing_token, `git:${COMMIT}:a.json`, HASH, 'content-article');
  const results = await settle(Array.from({ length: 10 }, (_, i) => call('claim_for_review', 'honsgarden', `reviewer-${i}`, null, 300)));
  assert.equal(results.filter(r => r.status === 'fulfilled' && r.value).length, 1);
});

test('two approved articles race for one site: one publication slot, the other is refused', { skip }, async () => {
  const a = await approvedAndClaimed('first', 'publisher-a');
  const b = await approvedAndClaimed('second', 'publisher-b');
  const results = await settle([
    call('begin_publication', a.id, a.lease_owner, a.fencing_token, null),
    call('begin_publication', b.id, b.lease_owner, b.fencing_token, null),
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /Another publication/);
  const status = await call('site_status', 'honsgarden');
  assert.equal(status.publication_blocked, true);
});

test('simultaneous identical enqueues and receipts converge on one task and one receipt', { skip }, async () => {
  const enqueues = await settle(Array.from({ length: 25 }, () => enqueue('same-key')));
  assert.ok(enqueues.every(r => r.status === 'fulfilled'), JSON.stringify(enqueues.filter(r => r.status === 'rejected').map(r => r.reason.message)));
  assert.equal(new Set(enqueues.map(r => r.value.id)).size, 1);
  const a = await approvedAndClaimed('receipt-race', 'publisher');
  await call('begin_publication', a.id, a.lease_owner, a.fencing_token, null);
  const evidence = { canonical_url: a.canonical_url, content_id: 'content-receipt-race', content_hash: HASH };
  const receipts = await settle(Array.from({ length: 8 }, () => call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'database_written', 'db:receipt-race', evidence)));
  assert.ok(receipts.every(r => r.status === 'fulfilled'), JSON.stringify(receipts.filter(r => r.status === 'rejected').map(r => r.reason.message)));
  assert.equal(receipts.filter(r => r.value.already_recorded === false).length, 1);
  const [{ count }] = await sql`select count(*)::int as count from editorial_control.receipts`;
  assert.equal(count, 1);
});

test('a worker that dies mid-claim leaves nothing behind and the task can be claimed again', { skip }, async () => {
  await enqueue('crash');
  const { default: postgres } = await import('postgres');
  const doomed = postgres(url, { max: 1, onnotice: () => {}, prepare: false });
  let held;
  const crashed = doomed.begin(async tx => {
    await tx`set client_connection_check_interval = '100ms'`;
    [{ value: held }] = await tx`select editorial_control.claim_task('honsgarden', 'doomed-worker', null, 300) as value`;
    await tx`select pg_sleep(30)`;
  }).then(() => null, error => error);
  while (!held) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(held.task_key, 'crash');
  assert.equal(await call('claim_task', 'honsgarden', 'other-worker', null, 300), null, 'the row is locked while the first worker runs');
  await doomed.end({ timeout: 0 }); // the worker process disappears mid-transaction
  assert.ok(await crashed instanceof Error, 'the dead worker did not commit');
  let reclaimed = null;
  for (let i = 0; i < 50 && !reclaimed; i++) {
    reclaimed = await call('claim_task', 'honsgarden', 'other-worker', null, 300);
    if (!reclaimed) await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(reclaimed?.task_key, 'crash');
  assert.equal(reclaimed.fencing_token, 1, 'the dead claim was rolled back completely');
  const [{ count }] = await sql`select count(*)::int as count from editorial_control.events where worker_id = 'doomed-worker'`;
  assert.equal(count, 0);
});

test('a committed publisher that disappears keeps the slot until the same task is reconciled', { skip }, async () => {
  const a = await approvedAndClaimed('uncertain', 'publisher-a');
  await call('begin_publication', a.id, a.lease_owner, a.fencing_token, null);
  await sql`update editorial_control.tasks set lease_until = clock_timestamp() - interval '1 second' where id = ${a.id}`;
  const b = await approvedAndClaimed('waiting', 'publisher-b');
  await assert.rejects(call('begin_publication', b.id, b.lease_owner, b.fencing_token, null), /Another publication/);
  const results = await settle(Array.from({ length: 6 }, (_, i) => call('claim_task', 'honsgarden', `recovery-${i}`, 'uncertain', 300)));
  const winners = results.filter(r => r.status === 'fulfilled' && r.value);
  assert.equal(winners.length, 1);
  assert.equal(winners[0].value.state, 'publishing');
  const resumed = await call('begin_publication', a.id, winners[0].value.lease_owner, winners[0].value.fencing_token, null);
  assert.equal(resumed.manifest.content_hash, HASH, 'the retry uses the same frozen version');
});
