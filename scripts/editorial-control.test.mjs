import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildControlSql } from './editorial-control.mjs';

const identity = { task_id: '00000000-0000-4000-8000-000000000001', worker_id: 'vega/run-1', fence: 7 };

test('only known control operations and sites can be emitted', () => {
  assert.throws(() => buildControlSql('drop_schema', {}), /Command must/);
  assert.throws(() => buildControlSql('status', { site: 'stayboost' }), /Unsupported site/);
  assert.match(buildControlSql('status', { site: 'honsgarden' }), /SELECT editorial_control.site_status/);
});

test('new tasks are scoped to the real article origin and canonical path', () => {
  const request = { site: 'honsgarden', operation: 'create', task_key: 'create:new-guide', topic_key: 'new-intent', canonical_url: 'https://honsgarden.se/blogg/new-guide' };
  assert.match(buildControlSql('enqueue', request), /enqueue_task/);
  for (const canonical_url of ['https://odlingsdagboken.com/blogg/new-guide', 'https://honsgarden.se/blogg/new-guide?x=1', 'https://honsgarden.se/blogg/new-guide#x', 'https://honsgarden.se/priser', 'https://user:password@honsgarden.se/blogg/new-guide']) {
    assert.throws(() => buildControlSql('enqueue', { ...request, canonical_url }), /canonical_url/);
  }
  assert.throws(() => buildControlSql('enqueue', { ...request, operation: 'update' }), /create only/);
});

test('resumed workers must supply a valid fence and bounded lease', () => {
  assert.match(buildControlSql('renew', identity), /7::bigint, 900::integer/);
  for (const fence of [0, -1, 1.5, '7', Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => buildControlSql('renew', { ...identity, fence }), /fence/);
  for (const lease_seconds of [0, 29, 901, '300']) assert.throws(() => buildControlSql('renew', { ...identity, lease_seconds }), /lease_seconds/);
});

test('evidence remains a single quoted JSON value even with SQL-looking text', () => {
  const evidence = { url: "https://honsgarden.se/blogg/test", reason: "'); DROP SCHEMA public; --\n\\literal $tag$" };
  const sql = buildControlSql('receipt', { ...identity, phase: 'database_written', idempotency_key: 'release:db', evidence });
  const match = sql.match(/(\$editorial_[a-f0-9_]+\$)(\{.*\})\1::jsonb/s);
  assert.ok(match);
  assert.deepEqual(JSON.parse(match[2]), evidence);
  assert.throws(() => buildControlSql('receipt', { ...identity, phase: 'ready', idempotency_key: 'release:ready', evidence }), /phase/);
});

test('updates require valid hashes and errors remain bounded', () => {
  assert.match(buildControlSql('begin', { ...identity, current_source_hash: 'a'.repeat(64) }), /begin_publication/);
  assert.throws(() => buildControlSql('begin', { ...identity, current_source_hash: 'old' }), /source_hash/);
  assert.throws(() => buildControlSql('fail', { ...identity, error: 'x'.repeat(4001) }), /4000/);
});

test('ready pins the exact reviewed commit, target HTML hash and destination UUID', () => {
  const request = { ...identity, draft_ref: 'https://github.com/Ralibali/honsgarden-85030ffc/blob/' + 'a'.repeat(40) + '/content/editorial/articles/new-guide.json', target_hash: 'b'.repeat(64), content_id: '00000000-0000-4000-8000-000000000002' };
  assert.match(buildControlSql('ready', request), /mark_ready/);
  assert.throws(() => buildControlSql('ready', { ...request, draft_ref: request.draft_ref.replace('a'.repeat(40), 'main') }), /full Git commit/);
  assert.throws(() => buildControlSql('ready', { ...request, target_hash: 'unknown' }), /target_hash/);
  assert.throws(() => buildControlSql('ready', { ...request, content_id: 'logical-article-key' }), /content_id/);
});

const checklist = { facts: 'pass', sources: 'pass', search_intent: 'pass', language: 'pass', internal_links: 'pass', affiliate_links: 'not_applicable', metadata: 'pass' };

test('planned work carries goal, priority and typed sources', () => {
  const request = { site: 'odlingsdagboken', operation: 'create', task_key: 'create:grobarhet', topic_key: 'grobarhet', canonical_url: 'https://odlingsdagboken.com/blogg/grobarhet',
    goal: 'Hjälp odlare att testa gamla fröer före sådd', priority: 2, sources: [{ type: 'search_console', period: '2026-11-10/2026-12-07' }] };
  assert.match(buildControlSql('plan', request), /enqueue_planned_task\(.*2::integer, \$editorial_[a-f0-9_]+\$\[/s);
  for (const priority of [0, 6, '2']) assert.throws(() => buildControlSql('plan', { ...request, priority }), /priority/);
  assert.throws(() => buildControlSql('plan', { ...request, sources: [{ url: 'https://example.com' }] }), /type/);
  assert.throws(() => buildControlSql('plan', { ...request, goal: '' }), /goal/);
  assert.match(buildControlSql('queue', { site: 'honsgarden' }), /work_queue\(.*false\)/);
  assert.match(buildControlSql('set_plan', { ...identity, goal: 'Nytt mål', priority: 1, sources: [] }), /set_task_plan/);
});

test('submit pins a commit; review needs every area judged and findings for changes', () => {
  const draft_ref = 'https://github.com/Ralibali/garden-magic-bloom/blob/' + 'a'.repeat(40) + '/content/editorial/articles/grobarhet.json';
  assert.match(buildControlSql('submit', { ...identity, draft_ref, content_hash: 'b'.repeat(64), content_id: '00000000-0000-4000-8000-000000000002' }), /submit_for_review/);
  assert.throws(() => buildControlSql('submit', { ...identity, draft_ref: draft_ref.replace('a'.repeat(40), 'main'), content_hash: 'b'.repeat(64), content_id: '00000000-0000-4000-8000-000000000002' }), /full Git commit/);
  assert.match(buildControlSql('claim_review', { site: 'honsgarden', worker_id: 'vega/run-1/reviewer' }), /claim_for_review/);
  const review = { ...identity, review_id: 3, verdict: 'approved', checklist };
  assert.match(buildControlSql('review', review), /record_review\(.*3::bigint, \$editorial_[a-f0-9_]+\$approved/s);
  const { metadata, ...missing } = checklist;
  assert.throws(() => buildControlSql('review', { ...review, checklist: missing }), /missing metadata/);
  assert.throws(() => buildControlSql('review', { ...review, checklist: { ...checklist, facts: 'not_applicable' } }), /must be judged/);
  assert.throws(() => buildControlSql('review', { ...review, checklist: { ...checklist, facts: 'fail' } }), /approval cannot/);
  assert.throws(() => buildControlSql('review', { ...review, verdict: 'changes_requested', checklist: { ...checklist, facts: 'fail' } }), /findings/);
  assert.match(buildControlSql('review', { ...review, verdict: 'changes_requested', checklist: { ...checklist, facts: { status: 'fail', note: 'källa saknas' } }, findings: 'Ange källa för antalet frön.' }), /changes_requested/);
});
