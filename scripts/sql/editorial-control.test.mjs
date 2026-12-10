import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const sql = await readFile(new URL('./editorial-control.sql', import.meta.url), 'utf8');
const reviewGate = await readFile(new URL('./editorial-review-gate.sql', import.meta.url), 'utf8');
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

export const CHECKLIST = {
  facts: 'pass', sources: 'pass', search_intent: 'pass', language: 'pass',
  internal_links: 'pass', affiliate_links: 'not_applicable', metadata: 'pass',
};
const draftRef = (key, commit = COMMIT) => `git:${commit}:editorial/queue/${key}.json`;

// Writer submits, a different worker approves the exact version, then the publisher claims it.
async function approve(t, worker, { hash = HASH, ref = draftRef(t.task_key), reviewer = `reviewer-of-${worker}` } = {}) {
  const submitted = await call('submit_for_review', t.id, worker, t.fencing_token, ref, hash, t.content_id ?? `content-${t.task_key}`);
  const review = await call('claim_for_review', t.site_key, reviewer, t.task_key, 300);
  await call('record_review', review.id, reviewer, review.fencing_token, submitted.review_id, 'approved', CHECKLIST, null);
  return call('claim_task', t.site_key, worker, t.task_key, 300);
}

async function ready(key = 'article-a', site = 'honsgarden', worker = 'worker-a', operation = 'create') {
  const t = await claimed(key, site, worker, operation);
  return approve(t, worker);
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
  await db.exec(reviewGate);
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
  assert.equal(tables.length, 6);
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
  assert.equal(b.fencing_token, a.fencing_token + 1);
  assert.equal(b.state, 'publishing');
  await assert.rejects(call('mark_ready', a.id, 'worker-a', a.fencing_token, 'draft', HASH, 'content-article-a'), /superseded/);
  await assert.rejects(call('begin_publication', a.id, 'worker-a', a.fencing_token, null), /superseded/);
  await assert.rejects(call('record_receipt', a.id, 'worker-a', a.fencing_token, 'database_written', 'old', evidence(a)), /Superseded/);
  await call('begin_publication', b.id, 'worker-b', b.fencing_token, null);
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
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'early', evidence(a, proof())), /skip or reverse/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'database_written', 'wrong', evidence(a, { canonical_url: 'https://honsgarden.se/wrong' })), /exact target/);
  await writeReceipt(a);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'deployed', 'deploy', evidence(a)), /deployment reference/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'live', evidence(a, proof({ content_hash: HASH2, published_at: new Date().toISOString() }))), /immutable reviewed artifact/);
  const deployed = await call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'deployed', 'deploy', evidence(a, { deployment_ref: 'deployment-1' }));
  assert.equal(deployed.state, 'deployed');
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'live', evidence(a, { http_status: 200, published_at: '2026-03-29T08:00:00Z' })), /database, HTML and browser/);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'live', evidence(a, proof({ published_at: '2026-03-29T08:00:00Z', checked_at: '2099-01-01T00:00:00Z' }))), /verification timestamp/);
});

test('receipt retries are immutable/idempotent and terminal retry does not duplicate cadence or events', async () => {
  const a = await beginTask();
  const dbEvidence = evidence(a);
  await writeReceipt(a);
  assert.equal((await call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'database_written', `${a.id}:db`, dbEvidence)).already_recorded, true);
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'database_written', `${a.id}:db`, { ...dbEvidence, unexpected: 'different' }), /conflicts/);
  const liveEvidence = evidence(a, proof({ published_at: new Date().toISOString() }));
  const finished = await call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', `${a.id}:live`, liveEvidence);
  assert.equal(finished.state, 'live_verified');
  assert.equal((await call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', `${a.id}:live`, liveEvidence)).already_recorded, true);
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

test('ready freezes only an approved commit-pinned version, and the first database receipt cannot substitute another hash', async () => {
  const a = await claimed();
  const pinned = `https://github.com/owner/repo/blob/${COMMIT}/editorial/queue/article-a.json`;
  await assert.rejects(call('submit_for_review', a.id, a.lease_owner, a.fencing_token, 'https://github.com/owner/repo/blob/main/article.json', HASH, 'content-article-a'), /commit-pinned/);
  await assert.rejects(call('mark_ready', a.id, a.lease_owner, a.fencing_token, pinned, HASH, 'content-article-a'), /independent approval/);
  const r = await approve(a, a.lease_owner, { ref: pinned });
  assert.equal(r.state, 'ready');
  assert.equal(r.target_hash, HASH);
  await assert.rejects(call('mark_ready', r.id, r.lease_owner, r.fencing_token, pinned, HASH2, 'content-article-a'), /artifact is immutable/);
  assert.equal((await call('mark_ready', r.id, r.lease_owner, r.fencing_token, pinned, HASH, 'content-article-a')).state, 'ready');
  const started = await call('begin_publication', r.id, r.lease_owner, r.fencing_token, null);
  await assert.rejects(call('record_receipt', r.id, r.lease_owner, r.fencing_token, 'database_written', 'substituted', evidence(started, { content_hash: HASH2 })), /immutable reviewed artifact/);
  await assert.rejects(call('cancel_unpublished', r.id, 'operator', 'Correcting a previously reviewed artifact'), /never-attempted/);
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
  await assert.rejects(call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'backdated', evidence(a, proof({ published_at: backdated }))), /backdated publication day/);
  await call('record_receipt', a.id, a.lease_owner, a.fencing_token, 'live_verified', 'current', evidence(a, proof({ published_at: new Date().toISOString() })));
  await assert.rejects(call('enqueue_task', 'honsgarden', 'duplicate-intent', 'create', 'https://honsgarden.se/blogg/second-target', a.topic_key), /unique constraint/);
});

// --- Review gate, plan, manifest and work queue (editorial-review-gate.sql) ---

const SOURCES = [{ type: 'search_console', property: 'https://honsgarden.se/', period: '2026-11-10/2026-12-07' }, { type: 'web', url: 'https://www.jordbruksverket.se/' }];

async function submitted(key = 'article-a', site = 'honsgarden', writer = 'writer-a', hash = HASH) {
  const t = await claimed(key, site, writer);
  const s = await call('submit_for_review', t.id, writer, t.fencing_token, draftRef(key), hash, `content-${key}`);
  return { task: t, review_id: s.review_id };
}

test('a version waits for a different worker with its own claim, and the checklist must cover every area', async () => {
  const { task: t, review_id } = await submitted();
  const queue = await call('work_queue', 'honsgarden', false);
  assert.equal(queue[0].stage, 'awaiting_review');
  assert.equal(queue[0].responsible_role, 'reviewer');
  assert.equal(await call('claim_task', 'honsgarden', 'writer-a', null, 300), null, 'writers cannot take a version waiting for review');
  assert.equal(await call('claim_task', 'honsgarden', 'someone-else', null, 300), null);
  assert.equal(await call('claim_for_review', 'honsgarden', 'writer-a', null, 300), null, 'the author cannot claim the review');
  const r = await call('claim_for_review', 'honsgarden', 'reviewer-1', null, 300);
  assert.equal(r.review.content_hash, HASH);
  assert.equal(r.attempts, 1, 'a clean handoff returns the writer attempt');
  const { metadata, ...missing } = CHECKLIST;
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'approved', missing, null), /missing metadata/);
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'approved', { ...CHECKLIST, facts: 'not_applicable' }, null), /facts must be judged/);
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'approved', { ...CHECKLIST, sources: { status: 'fail', note: 'dead link' } }, null), /failed checklist/);
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'changes_requested', CHECKLIST, 'nothing failed'), /failed item/);
  await assert.rejects(call('record_review', t.id, 'writer-a', t.fencing_token, review_id, 'approved', CHECKLIST, null), /superseded/);
  const approved = await call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'approved', CHECKLIST, null);
  assert.equal(approved.state, 'ready');
  assert.equal(approved.target_hash, HASH);
  assert.equal(approved.responsible_role, 'publisher');
  assert.equal(approved.lease_owner, null);
  const status = await call('task_status', t.id);
  assert.equal(status.reviews.length, 1);
  assert.equal(status.reviews[0].reviewer_worker, 'reviewer-1');
  assert.ok(status.events.some(e => e.event_type === 'review_approved' && e.worker_id === 'reviewer-1'));
});

test('text changed after review needs a new review, and only the approved version can be published', async () => {
  const { task: t, review_id } = await submitted();
  let r = await call('claim_for_review', 'honsgarden', 'reviewer-1', null, 300);
  const fail = { ...CHECKLIST, facts: { status: 'fail', note: 'Seed count unsupported by the source' } };
  const back = await call('record_review', t.id, 'reviewer-1', r.fencing_token, review_id, 'changes_requested', fail, 'Rätta antalet frön och ange källan.');
  assert.equal(back.state, 'drafting');
  assert.equal(back.stage, 'revision');
  assert.equal(back.last_review.findings, 'Rätta antalet frön och ange källan.');
  const w = await call('claim_task', 'honsgarden', 'writer-a', null, 300);
  await assert.rejects(call('mark_ready', w.id, w.lease_owner, w.fencing_token, draftRef('article-a'), HASH, 'content-article-a'), /independent approval/, 'a rejected version cannot become ready');
  const second = await call('submit_for_review', w.id, w.lease_owner, w.fencing_token, draftRef('article-a', 'd'.repeat(40)), HASH2, 'content-article-a');
  r = await call('claim_for_review', 'honsgarden', 'reviewer-2', null, 300);
  assert.equal(r.review.round, 2);
  assert.equal(r.review.content_hash, HASH2);
  const ok = await call('record_review', t.id, 'reviewer-2', r.fencing_token, second.review_id, 'approved', CHECKLIST, null);
  assert.equal(ok.target_hash, HASH2);
  const p = await call('claim_task', 'honsgarden', 'publisher-1', null, 300);
  const started = await call('begin_publication', p.id, p.lease_owner, p.fencing_token, null);
  assert.equal(started.manifest.content_hash, HASH2);
  assert.equal(started.manifest.review_id, second.review_id);
  assert.equal(started.manifest.canonical_url, 'https://honsgarden.se/blogg/article-a');
  assert.equal(started.manifest.site_key, 'honsgarden');
  await assert.rejects(call('record_receipt', p.id, p.lease_owner, p.fencing_token, 'database_written', 'old-version', evidence(p, { content_hash: HASH })), /immutable reviewed artifact/);
  assert.equal((await call('record_receipt', p.id, p.lease_owner, p.fencing_token, 'database_written', 'new-version', evidence(p, { content_hash: HASH2 }))).state, 'database_written');
});

test('three rejected rounds stop the task before publication', async () => {
  const fail = { ...CHECKLIST, search_intent: 'fail' };
  let { task: t, review_id } = await submitted();
  for (let round = 1; round <= 3; round++) {
    const r = await call('claim_for_review', 'honsgarden', `reviewer-${round}`, null, 300);
    const result = await call('record_review', t.id, r.lease_owner, r.fencing_token, review_id, 'changes_requested', fail, 'Överlappar en befintlig guide.');
    if (round < 3) {
      const w = await call('claim_task', 'honsgarden', 'writer-a', null, 300);
      review_id = (await call('submit_for_review', w.id, 'writer-a', w.fencing_token, draftRef('article-a', String(round).repeat(40)), String(round).repeat(64).replace(/[^a-f0-9]/g, 'e'), 'content-article-a')).review_id;
    } else {
      assert.equal(result.state, 'failed');
      assert.match(result.last_error, /Three review rounds/);
    }
  }
  assert.equal((await call('site_status', 'honsgarden')).publication_blocked, false, 'an unpublished stop holds no site slot');
});

test('lost responses: repeated submit and review calls are acknowledged without a second record', async () => {
  const t = await claimed();
  const args = [t.id, t.lease_owner, t.fencing_token, draftRef('article-a'), HASH, 'content-article-a'];
  const first = await call('submit_for_review', ...args);
  const again = await call('submit_for_review', ...args);
  assert.equal(again.already_recorded, true);
  assert.equal(again.review_id, first.review_id);
  await assert.rejects(call('submit_for_review', t.id, t.lease_owner, t.fencing_token, draftRef('article-a'), HASH2, 'content-article-a'), /different version/);
  const r = await call('claim_for_review', 'honsgarden', 'reviewer-1', null, 300);
  const reviewArgs = [t.id, 'reviewer-1', r.fencing_token, first.review_id, 'approved', CHECKLIST, null];
  await call('record_review', ...reviewArgs);
  assert.equal((await call('record_review', ...reviewArgs)).already_recorded, true);
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r.fencing_token, first.review_id, 'changes_requested', { ...CHECKLIST, facts: 'fail' }, 'x'), /already has a recorded review/);
  const status = await call('task_status', t.id);
  assert.equal(status.reviews.length, 1);
  assert.equal(status.events.filter(e => e.event_type === 'submitted_for_review').length, 1);
  assert.equal(status.events.filter(e => e.event_type === 'review_approved').length, 1);
});

test('interrupted writers and reviewers are resumed by a new claim without losing the version', async () => {
  const t = await claimed();
  await db.query("update editorial_control.tasks set lease_until = clock_timestamp() - interval '1 second' where id = $1", [t.id]);
  const resumed = await call('claim_task', 'honsgarden', 'writer-b', null, 300);
  assert.equal(resumed.id, t.id);
  assert.equal(resumed.state, 'drafting');
  await assert.rejects(call('submit_for_review', t.id, 'writer-a', t.fencing_token, draftRef('article-a'), HASH, 'content-article-a'), /superseded/);
  const s = await call('submit_for_review', t.id, 'writer-b', resumed.fencing_token, draftRef('article-a'), HASH, 'content-article-a');
  const r1 = await call('claim_for_review', 'honsgarden', 'reviewer-1', null, 300);
  await db.query("update editorial_control.tasks set lease_until = clock_timestamp() - interval '1 second' where id = $1", [t.id]);
  const r2 = await call('claim_for_review', 'honsgarden', 'reviewer-2', null, 300);
  assert.equal(r2.review.id, s.review_id, 'the same version stays open for the next reviewer');
  await assert.rejects(call('record_review', t.id, 'reviewer-1', r1.fencing_token, s.review_id, 'approved', CHECKLIST, null), /superseded/);
  assert.equal((await call('record_review', t.id, 'reviewer-2', r2.fencing_token, s.review_id, 'approved', CHECKLIST, null)).state, 'ready');
});

test('publication manifests, recorded reviews and receipts cannot be rewritten', async () => {
  const a = await beginTask();
  await writeReceipt(a);
  await assert.rejects(db.query("update editorial_control.publication_manifests set content_hash = $1", [HASH2]), /immutable/);
  await assert.rejects(db.query('delete from editorial_control.publication_manifests'), /immutable/);
  await assert.rejects(db.query("update editorial_control.reviews set findings = 'rewritten'"), /immutable/);
  await assert.rejects(db.query("update editorial_control.receipts set evidence = '{}'::jsonb"), /immutable/);
  await assert.rejects(db.query('delete from editorial_control.receipts'), /immutable/);
  const manifest = (await call('task_status', a.id)).manifest;
  assert.deepEqual([manifest.site_key, manifest.canonical_url, manifest.content_hash, manifest.content_id],
    ['honsgarden', a.canonical_url, HASH, 'content-article-a']);
  assert.ok(manifest.review_id);
});

test('projects stay isolated: same slug, separate claims, separate pauses and separate queues', async () => {
  const hg = await submitted('shared-slug', 'honsgarden', 'writer-hg');
  const od = await claimed('shared-slug', 'odlingsdagboken', 'writer-od');
  assert.notEqual(hg.task.id, od.id);
  await assert.rejects(call('submit_for_review', hg.task.id, 'writer-od', od.fencing_token, draftRef('shared-slug'), HASH, 'x'), /superseded/);
  assert.equal(await call('claim_for_review', 'odlingsdagboken', 'reviewer-1', null, 300), null, 'a review on one site is invisible to another');
  await call('configure_site', 'honsgarden', 'https://honsgarden.se', 2, '2026-01-01', false);
  assert.equal(await call('claim_for_review', 'honsgarden', 'reviewer-1', null, 300), null, 'a paused site hands out no work');
  await call('submit_for_review', od.id, 'writer-od', od.fencing_token, draftRef('shared-slug'), HASH, 'content-shared-slug');
  assert.equal((await call('claim_for_review', 'odlingsdagboken', 'reviewer-1', null, 300)).site_key, 'odlingsdagboken');
  const queue = await call('work_queue', 'honsgarden', true);
  assert.deepEqual(queue.map(q => q.site), ['honsgarden']);
  await db.exec('set role service_role');
  try {
    await assert.rejects(db.query('select * from editorial_control.reviews'), /permission denied/);
    await assert.rejects(call('_describe', null), /permission denied/);
    assert.ok(Array.isArray(await call('work_queue', 'odlingsdagboken', false)));
  } finally { await db.exec('reset role'); }
});

test('planned tasks carry goal, priority and sources; priority and unfinished publications decide the order', async () => {
  const plan = (key, priority) => call('enqueue_planned_task', 'honsgarden', key, 'create', `https://honsgarden.se/blogg/${key}`, key,
    `Svara på frågan i ${key}`, priority, SOURCES, null, null);
  const low = await plan('low-priority', 4);
  assert.equal(low.goal, 'Svara på frågan i low-priority');
  assert.equal(low.next_action.startsWith('Writer'), true);
  assert.equal((await plan('low-priority', 4)).id, low.id, 'same plan is idempotent');
  await assert.rejects(plan('low-priority', 1), /different plan/);
  await assert.rejects(call('enqueue_planned_task', 'honsgarden', 'bad', 'create', 'https://honsgarden.se/blogg/bad', 'bad', 'mål', 3, [{ url: 'x' }], null, null), /type/);
  await plan('high-priority', 1);
  const first = await call('claim_task', 'honsgarden', 'writer-a', null, 300);
  assert.equal(first.task_key, 'high-priority');
  const changed = await call('set_task_plan', first.id, 'writer-a', first.fencing_token, 'Nytt mål efter research', 2, [...SOURCES, { type: 'primary', url: 'https://www.sva.se/' }]);
  assert.equal(changed.sources.length, 3);
  const events = (await call('task_status', first.id)).events;
  const change = events.find(e => e.event_type === 'plan_changed');
  assert.equal(change.details.before.goal, 'Svara på frågan i high-priority');
  assert.equal(change.details.after.priority, 2);
  const queue = await call('work_queue', 'honsgarden', false);
  assert.equal(queue.length, 2);
  assert.equal(queue.find(q => q.task_key === 'high-priority').claimed_by, 'writer-a');
});

test('the recorded Drizzle migrations are byte-identical to the tested SQL', async () => {
  const migration = async name => readFile(new URL(`../../drizzle/migrations/${name}`, import.meta.url), 'utf8');
  assert.equal(await migration('0006_editorial_control.sql'), sql);
  assert.equal(await migration('0007_editorial_review_gate.sql'), reviewGate);
  const journal = JSON.parse(await migration('meta/_journal.json'));
  assert.deepEqual(journal.entries.slice(-2).map(e => e.tag), ['0006_editorial_control', '0007_editorial_review_gate']);
});
