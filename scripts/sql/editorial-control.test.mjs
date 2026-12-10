import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const sql = await readFile(new URL('./editorial-control.sql', import.meta.url), 'utf8');
const HASH = 'a'.repeat(64);
const HASH2 = 'b'.repeat(64);
const COMMIT = 'c'.repeat(40);
let db;

async function call(name, ...args) {
  assert.match(name, /^[a-z_]+$/);
  const placeholders = args.map((_, i) => `$${i + 1}`).join(',');
  return (await db.query(`select editorial_control.${name}(${placeholders}) as value`, args)).rows[0].value;
}

function proof(extra = {}) {
  return {
    http_status: 200,
    database_verified: true,
    html_verified: true,
    browser_verified: true,
    verification_status: 'live_verified',
    release_id: 'release-fixture',
    checked_at: new Date().toISOString(),
    ...extra,
  };
}

function evidence(task, extra = {}) {
  return {
    canonical_url: task.canonical_url,
    content_id: task.content_id ?? `content-${task.task_key}`,
    content_hash: HASH,
    ...extra,
  };
}

async function task(key = 'article-a', site = 'honsgarden', operation = 'create') {
  const origin = site === 'honsgarden' ? 'https://honsgarden.se' : 'https://odlingsdagboken.com';
  return call('enqueue_task', site, key, operation, `${origin}/blogg/${key}`, key,
    operation === 'update' ? `content-${key}` : null, operation === 'update' ? HASH : null);
}

async function claimed(key = 'article-a', site = 'honsgarden', worker = 'worker-a', operation = 'create') {
  await task(key, site, operation);
  return call('claim_task', site, worker, key, 300);
}

async function ready(key = 'article-a', site = 'honsgarden', worker = 'worker-a', operation = 'create') {
  const t = await claimed(key, site, worker, operation);
  return call('mark_ready', t.id, worker, t.fencing_token, `git:${COMMIT}:editorial/queue/${key}.json`, HASH, `content-${key}`);
}

async function beginTask(key = 'article-a', site = 'honsgarden', worker = 'worker-a', operation = 'create') {
  const t = await ready(key, site, worker, operation);
  return call('begin_publication', t.id, worker, t.fencing_token, operation === 'update' ? HASH : null);
}

async function writeReceipt(t) {
  return call('record_receipt', t.id, t.lease_owner, t.fencing_token, 'database_written', `${t.id}:db`, evidence(t));
}

async function complete(t, publishedAt = new Date().toISOString()) {
  await writeReceipt(t);
  const e = evidence(t, proof({ published_at: publishedAt }));
  return call('record_receipt', t.id, t.lease_owner, t.fencing_token, 'live_verified', `${t.id}:live`, e);
}

before(async () => {
  db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role;');
});

beforeEach(async () => {
  await db.exec('drop schema if exists editorial_control cascade;');
  await db.exec(sql);
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 2, '2026-01-01', true);
  await call('configure_site', 'odlingsdagboken', 'https://odlingsdagboken.com', 2, '2026-01-01', true);
});

after(async () => { await db?.close(); });

test('anonymous/authenticated cannot reach the schema; service can call only the public coordination functions', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(call('site_status', 'honsgarden'), /permission denied/);
      await assert.rejects(db.query('select * from editorial_control.tasks'), /permission denied/);
    } finally { await db.exec('reset role'); }
  }
  await db.exec('set role service_role');
  try {
    assert.equal((await call('site_status', 'honsgarden')).site_key, 'honsgarden');
    await assert.rejects(db.query('select * from editorial_control.tasks'), /permission denied/);
    await assert.rejects(call('_validate_live_evidence', proof()), /permission denied/);
  } finally { await db.exec('reset role'); }
  const tables = (await db.query("select relname, relrowsecurity from pg_class where relnamespace = 'editorial_control'::regnamespace and relkind = 'r'")).rows;
  assert.equal(tables.length, 4);
  assert.ok(tables.every(t => t.relrowsecurity));
});

test('stable enqueue is idempotent and URL/topic reservations isolate sites', async () => {
  const a = await task();
  assert.equal((await task()).id, a.id);
  await assert.rejects(call('enqueue_task', 'honsgarden', 'article-a', 'create', a.canonical_url, 'changed-topic'), /different work/);
  await assert.rejects(call('enqueue_task', 'honsgarden', 'article-b', 'create', a.canonical_url, 'different-topic'), /unique constraint/);
  await assert.rejects(call('enqueue_task', 'honsgarden', 'article-c', 'create', 'https://honsgarden.se/blogg/article-c', 'ARTICLE-A'), /unique constraint/);
  const other = await task('article-a', 'odlingsdagboken');
  assert.notEqual(other.id, a.id);
  await assert.rejects(call('enqueue_task', 'honsgarden', 'wrong-origin', 'create', 'https://honsgarden.se.evil.example/a', 'else'), /registered HTTPS origin/);
});

test('claims are exclusive, lease ranges bounded, renewals do not spend extra attempts', async () => {
  const a = await claimed();
  assert.equal(a.fencing_token, 1);
  assert.equal(a.attempts, 1);
  assert.equal(await call('claim_task', 'honsgarden', 'worker-b', 'article-a', 300), null);
  await assert.rejects(call('claim_task', 'honsgarden', 'worker-b', null, 901), /30 to 900/);
  const renewed = await call('renew_task', a.id, 'worker-a', 1, 600);
  assert.equal(renewed.attempts, 1);
  await assert.rejects(call('renew_task', a.id, 'worker-b', 1, 300), /superseded/);
});

test('expired owners cannot renew, approve, start publication or finalize after a newer claim', async () => {
  const a = await beginTask();
  await db.query("update editorial_control.tasks set lease_until = clock_timestamp() - interval '1 second' where id = $1", [a.id]);
  await assert.rejects(call('renew_task', a.id, 'worker-a', a.fencing_token, 300), /expired/);
  const b = await call('claim_task', 'honsgarden', 'worker-b', 'article-a', 300);
  assert.equal(b.fencing_token, 2);
  assert.equal(b.state, 'publishing');
  await assert.rejects(call('mark_ready', a.id, 'worker-a', 1, 'draft', HASH, 'content-article-a'), /superseded/);
  await assert.rejects(call('begin_publication', a.id, 'worker-a', 1, null), /superseded/);
  await assert.rejects(call('record_receipt', a.id, 'worker-a', 1, 'database_written', 'old', evidence(a)), /Superseded/);
  await call('begin_publication', b.id, 'worker-b', 2, null);
  assert.equal((await writeReceipt(b)).state, 'database_written');
});

test('publication slot remains reserved through uncertain writes and is independent per site', async () => {
  const a = await beginTask();
  const b = await ready('article-b', 'honsgarden', 'worker-b');
  await assert.rejects(call('begin_publication', b.id, 'worker-b', b.fencing_token, null), /Another publication/);
  await call('fail_task', a.id, 'worker-a', a.fencing_token, 'publisher response timed out', true, 0);
  await assert.rejects(call('begin_publication', b.id, 'worker-b', b.fencing_token, null), /Another publication/);
  assert.equal((await beginTask('article-c', 'odlingsdagboken', 'worker-c')).state, 'publishing');
  const retry = await call('claim_task', 'honsgarden', 'worker-recovery', 'article-a', 300);
  await call('begin_publication', retry.id, retry.lease_owner, retry.fencing_token, null);
  await complete(retry);
  assert.equal((await call('site_status', 'honsgarden')).publication_blocked, false);
  await assert.rejects(call('begin_publication', b.id, 'worker-b', b.fencing_token, null), /not due/);
});

test('receipt progression rejects shortcuts, inconsistent targets and changed content', async () => {
  const a = await beginTask();
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'early', evidence(a, proof())), /skip or reverse/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'database_written', 'wrong', evidence(a, { canonical_url: 'https://honsgarden.se/wrong' })), /exact target/);
  await writeReceipt(a);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'deployed', 'deploy', evidence(a)), /deployment reference/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'live', evidence(a, proof({ content_hash: HASH2, published_at: new Date().toISOString() }))), /immutable reviewed artifact/);
  const deployed = await call('record_receipt', a.id, a.lease_owner, 1, 'deployed', 'deploy', evidence(a, { deployment_ref: 'deployment-1' }));
  assert.equal(deployed.state, 'deployed');
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'live', evidence(a, { http_status: 200, published_at: '2026-03-29T08:00:00Z' })), /database, HTML and browser/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'live', evidence(a, proof({ published_at: '2026-03-29T08:00:00Z', checked_at: '2099-01-01T00:00:00Z' }))), /verification timestamp/);
});

test('receipt retries are immutable/idempotent and terminal retry does not duplicate cadence or events', async () => {
  const a = await beginTask();
  const dbEvidence = evidence(a);
  await writeReceipt(a);
  assert.equal((await call('record_receipt', a.id, a.lease_owner, 1, 'database_written', `${a.id}:db`, dbEvidence)).already_recorded, true);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'database_written', `${a.id}:db`, { ...dbEvidence, unexpected: 'different' }), /conflicts/);
  const liveEvidence = evidence(a, proof({ published_at: new Date().toISOString() }));
  const finished = await call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', `${a.id}:live`, liveEvidence);
  assert.equal(finished.state, 'live_verified');
  assert.equal((await call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', `${a.id}:live`, liveEvidence)).already_recorded, true);
  const status = await call('task_status', a.id);
  assert.equal(status.receipts.length, 2);
  assert.equal(status.events.filter(e => e.event_type === 'live_verified').length, 1);
  assert.equal((await task()).id, a.id, 'repeating the original enqueue remains idempotent after generated content_id was filled');
  assert.equal((await call('site_status', 'honsgarden')).publication_blocked, false);
});

test('retry budget stops at three claims and ambiguous publication keeps blocking the site', async () => {
  let a = await beginTask();
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(a.attempts, attempt);
    const stopped = await call('fail_task', a.id, a.lease_owner, a.fencing_token, 'temporary failure', true, 0);
    if (attempt < 3) {
      a = await call('claim_task', 'honsgarden', `worker-${attempt + 1}`, 'article-a', 300);
      await call('begin_publication', a.id, a.lease_owner, a.fencing_token, null);
    } else assert.equal(stopped.state, 'blocked');
  }
  assert.equal(await call('claim_task', 'honsgarden', 'worker-four', 'article-a', 300), null);
  assert.equal((await call('site_status', 'honsgarden')).publication_blocked, true);
});

test('an expired third claim is marked stopped without requiring the failed worker to report', async () => {
  const a = await claimed();
  await db.query("update editorial_control.tasks set attempts = 3, lease_until = clock_timestamp() - interval '1 second' where id = $1", [a.id]);
  assert.equal(await call('claim_task', 'honsgarden', 'worker-four', 'article-a', 300), null);
  const stopped = await call('task_status', a.id);
  assert.equal(stopped.state, 'failed');
  assert.ok(stopped.events.some(e => e.event_type === 'attempts_exhausted'));
});

test('update preflight rejects stale live versions and updates never reset new-article cadence', async () => {
  await call('adopt_existing_live', 'honsgarden', 'baseline', 'https://honsgarden.se/blogg/original', 'original', 'content-original', HASH, '2026-03-29T08:00:00Z', proof());
  const upd = await ready('refresh', 'honsgarden', 'updater', 'update');
  await assert.rejects(call('begin_publication', upd.id, 'updater', upd.fencing_token, HASH2), /Live source changed/);
  const started = await call('begin_publication', upd.id, 'updater', upd.fencing_token, HASH);
  await complete(started, '2026-12-10T08:00:00Z');
  const status = await call('site_status', 'honsgarden', '2026-04-01T00:00:00Z');
  assert.equal(new Date(status.last_new_published_at).toISOString(), '2026-03-29T08:00:00.000Z');
  assert.equal(status.next_due_date, '2026-03-31');
});

test('Stockholm cadence follows local calendar days across DST and a UTC date boundary', async () => {
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 2, null, true);
  assert.equal((await call('site_status', 'honsgarden')).needs_baseline_or_first_due_date, true);
  const baselineProof = proof();
  await assert.rejects(call('adopt_existing_live', 'honsgarden', 'baseline', 'https://honsgarden.se/blogg/existing', 'existing', 'existing-id', HASH, '2026-03-28T23:30:00Z', { http_status: 200 }), /database, HTML and browser/);
  await call('adopt_existing_live', 'honsgarden', 'baseline', 'https://honsgarden.se/blogg/existing', 'existing', 'existing-id', HASH, '2026-03-28T23:30:00Z', baselineProof);
  const before = await call('site_status', 'honsgarden', '2026-03-30T21:59:59Z');
  const due = await call('site_status', 'honsgarden', '2026-03-30T22:00:00Z');
  assert.equal(before.today, '2026-03-30');
  assert.equal(before.next_due_date, '2026-03-31');
  assert.equal(before.is_due, false);
  assert.equal(due.today, '2026-03-31');
  assert.equal(due.is_due, true);
  assert.deepEqual(due.task_counts, {}, 'baseline is not represented as a new completed run');
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 1, null, true);
  assert.equal((await call('site_status', 'honsgarden', '2026-03-29T22:00:00Z')).is_due, true);
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 1, null, false);
  assert.equal((await call('site_status', 'honsgarden', '2026-04-01T00:00:00Z')).is_due, false);
});

test('new creates obey cadence inside the publication transaction and do not infer a missing baseline', async () => {
  const a = await beginTask();
  await complete(a, new Date().toISOString());
  const b = await ready('article-b', 'honsgarden', 'worker-b');
  await assert.rejects(call('begin_publication', b.id, b.lease_owner, b.fencing_token, null), /not due on the Stockholm calendar/);
  assert.equal((await call('task_status', b.id)).state, 'ready');
  await call('configure_site', 'odlingsdagboken', 'https://odlingsdagboken.com', 2, null, true);
  const c = await ready('article-c', 'odlingsdagboken', 'worker-c');
  await assert.rejects(call('begin_publication', c.id, c.lease_owner, c.fencing_token, null), /verified baseline/);
});

test('explicit operator recovery keeps ambiguous slot, preserves written state and rejects older workers', async () => {
  const a = await beginTask();
  await writeReceipt(a);
  await call('fail_task', a.id, a.lease_owner, a.fencing_token, 'needs operator investigation', false, 0);
  await assert.rejects(call('operator_retry_stopped', a.id, 'operator', 'short'), /concrete recovery reason/);
  const recovered = await call('operator_retry_stopped', a.id, 'operator-reviewer', 'Confirmed database receipt; repeat live QA after network recovered');
  assert.equal(recovered.state, 'database_written');
  assert.equal(recovered.attempts, 0);
  assert.equal((await call('site_status', 'honsgarden')).active_publication_task, a.id);
  const next = await call('claim_task', 'honsgarden', 'recovery-worker', a.task_key, 300);
  assert.ok(next.fencing_token > a.fencing_token);
  await call('begin_publication', next.id, next.lease_owner, next.fencing_token, null);
  const liveEvidence = evidence(next, proof({ published_at: new Date().toISOString() }));
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'old-live', liveEvidence), /Superseded/);
  const finished = await call('record_receipt', next.id, next.lease_owner, next.fencing_token, 'live_verified', `${next.id}:live`, liveEvidence);
  assert.equal(finished.state, 'live_verified');
  assert.equal((await call('site_status', 'honsgarden')).publication_blocked, false);
});

test('paused sites cannot start new publication, and source origin cannot be changed silently', async () => {
  const a = await ready();
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 2, null, false);
  assert.equal(await call('claim_task', 'honsgarden', 'someone', null, 300), null);
  await assert.rejects(call('begin_publication', a.id, a.lease_owner, a.fencing_token, null), /paused/);
  await assert.rejects(call('configure_site', 'honsgarden', 'https://evil.example', 2, null, true), /explicit migration/);
});

test('ready freezes a commit-pinned payload, and the first database receipt cannot substitute another hash', async () => {
  const a = await claimed();
  await assert.rejects(call('mark_ready', a.id, a.lease_owner, 1, 'https://github.com/owner/repo/blob/main/article.json', HASH, 'content-article-a'), /commit-pinned/);
  const pinned = `https://github.com/owner/repo/blob/${COMMIT}/editorial/queue/article-a.json`;
  await call('mark_ready', a.id, a.lease_owner, 1, pinned, HASH, 'content-article-a');
  await assert.rejects(call('mark_ready', a.id, a.lease_owner, 1, pinned, HASH2, 'content-article-a'), /artifact is immutable/);
  const started = await call('begin_publication', a.id, a.lease_owner, 1, null);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'database_written', 'substituted', evidence(started, { content_hash: HASH2 })), /immutable reviewed artifact/);
  await assert.rejects(call('cancel_unpublished', a.id, 'operator', 'Correcting a previously reviewed artifact'), /never-attempted/);
});

test('explicit cancellation allows corrected unpublished work while fencing the discarded worker', async () => {
  const a = await ready();
  const cancelled = await call('cancel_unpublished', a.id, 'operator', 'Source correction requires a newly reviewed immutable artifact');
  assert.equal(cancelled.state, 'cancelled');
  await assert.rejects(call('renew_task', a.id, a.lease_owner, a.fencing_token, 300), /superseded/);
  const replacement = await call('enqueue_task', 'honsgarden', 'replacement-key', 'create', a.canonical_url, a.topic_key);
  assert.notEqual(replacement.id, a.id);
  assert.equal(replacement.state, 'queued');
});

test('backdated newly created articles cannot bypass cadence and a completed topic cannot be created twice', async () => {
  const a = await beginTask();
  await writeReceipt(a);
  const backdated = new Date(Date.now() - 3 * 86400_000).toISOString();
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'backdated', evidence(a, proof({ published_at: backdated }))), /backdated publication day/);
  await call('record_receipt', a.id, a.lease_owner, 1, 'live_verified', 'current', evidence(a, proof({ published_at: new Date().toISOString() })));
  await assert.rejects(call('enqueue_task', 'honsgarden', 'duplicate-intent', 'create', 'https://honsgarden.se/blogg/second-target', a.topic_key), /unique constraint/);
});
