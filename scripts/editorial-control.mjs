#!/usr/bin/env node
/** Emit a single, typed call to the private editorial queue. No credentials or network. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sites = new Map([
  ['honsgarden', 'https://honsgarden.se'],
  ['odlingsdagboken', 'https://odlingsdagboken.com'],
]);

function string(value, name, maximum = 512) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum || value.includes('\0')) {
    throw new Error(`${name} must be a nonempty string of at most ${maximum} characters`);
  }
  return value;
}
function integer(value, name, minimum = 1, maximum = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error(`Invalid ${name}`);
  return value;
}
function literal(value) {
  if (value === null || value === undefined) return 'NULL';
  const text = String(value);
  let tag = 'editorial_' + createHash('sha256').update(text).digest('hex').slice(0, 16);
  while (text.includes(`$${tag}$`)) tag += '_';
  return `$${tag}$${text}$${tag}$`;
}
function hash(value, name, nullable = false) {
  if (nullable && (value === null || value === undefined)) return null;
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) throw new Error(`Invalid ${name}`);
  return value;
}
function site(value) {
  if (!sites.has(value)) throw new Error('Unsupported site');
  return value;
}
function taskId(value, name = 'task_id') {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)) throw new Error(`Invalid ${name}`);
  return `${literal(value)}::uuid`;
}
function artifactRef(value) {
  const ref = string(value, 'draft_ref', 2048);
  if (!/^https:\/\/github\.com\/Ralibali\/(?:honsgarden-85030ffc|garden-magic-bloom)\/blob\/[a-f0-9]{40}\/content\/editorial\/articles\/[a-z0-9-]+\.json$/.test(ref)) {
    throw new Error('draft_ref must pin a reviewed article to a full Git commit');
  }
  return ref;
}
function object(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Invalid ${name}`);
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded) > 16_384) throw new Error(`${name} is too large`);
  return `${literal(encoded)}::jsonb`;
}
function sources(value) {
  if (!Array.isArray(value) || value.length > 50) throw new Error('sources must be an array of at most 50 items');
  for (const source of value) {
    if (!source || typeof source !== 'object' || Array.isArray(source) || typeof source.type !== 'string' || !source.type.trim()
      || ![source.url, source.ref, source.period].some(v => typeof v === 'string' && v.trim())) {
      throw new Error('Each source needs a type and a url, ref or period');
    }
  }
  const encoded = JSON.stringify(value);
  if (Buffer.byteLength(encoded) > 16_384) throw new Error('sources is too large');
  return `${literal(encoded)}::jsonb`;
}
const checklistAreas = ['facts', 'sources', 'search_intent', 'language', 'internal_links', 'affiliate_links', 'metadata'];
function checklist(value, verdict) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('checklist must be an object');
  const status = item => (typeof item === 'string' ? item : item?.status);
  for (const area of checklistAreas) if (!(area in value)) throw new Error(`checklist is missing ${area}`);
  for (const [area, item] of Object.entries(value)) {
    if (!['pass', 'fail', 'not_applicable'].includes(status(item))) throw new Error(`checklist item ${area} needs pass, fail or not_applicable`);
    if (status(item) === 'not_applicable' && checklistAreas.includes(area) && area !== 'affiliate_links') throw new Error(`checklist item ${area} must be judged`);
  }
  const failures = Object.values(value).filter(item => status(item) === 'fail').length;
  if (verdict === 'approved' && failures) throw new Error('An approval cannot contain failed checklist items');
  if (verdict === 'changes_requested' && !failures) throw new Error('Requested changes need at least one failed item');
  return object(value, 'checklist');
}

export function buildControlSql(command, request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('Request must be an object');
  const text = (value, name, max) => `${literal(string(value, name, max))}::text`;
  const identity = () => [taskId(request.task_id), text(request.worker_id, 'worker_id', 128), `${integer(request.fence, 'fence')}::bigint`];
  const lease = () => `${integer(request.lease_seconds ?? 900, 'lease_seconds', 30, 900)}::integer`;
  let fn;
  let args;
  switch (command) {
    case 'status':
      fn = 'site_status'; args = [literal(site(request.site)) + '::text']; break;
    case 'enqueue':
    case 'plan': {
      const selectedSite = site(request.site);
      if (request.operation !== 'create') throw new Error('Automatic coordinator supports create only; updates require a complete row-version adapter');
      const url = new URL(string(request.canonical_url, 'canonical_url', 2048));
      if (url.origin !== sites.get(selectedSite) || url.username || url.password || !/^\/blogg\/[a-z0-9-]+$/.test(url.pathname) || url.search || url.hash) {
        throw new Error('canonical_url must be an article on the selected site');
      }
      const common = [literal(selectedSite), text(request.task_key, 'task_key', 160), literal(request.operation), literal(url.href),
        text(request.topic_key, 'topic_key', 200)];
      const tail = [request.content_id == null ? 'NULL' : taskId(request.content_id, 'content_id') + '::text',
        literal(hash(request.source_hash, 'source_hash', true))];
      if (command === 'enqueue') { fn = 'enqueue_task'; args = [...common, ...tail]; break; }
      fn = 'enqueue_planned_task';
      args = [...common, text(request.goal, 'goal', 1000), `${integer(request.priority, 'priority', 1, 5)}::integer`, sources(request.sources), ...tail];
      break;
    }
    case 'set_plan':
      fn = 'set_task_plan'; args = [...identity(), text(request.goal, 'goal', 1000), `${integer(request.priority, 'priority', 1, 5)}::integer`, sources(request.sources)]; break;
    case 'queue':
      fn = 'work_queue'; args = [literal(site(request.site)) + '::text', request.include_finished === true ? 'true' : 'false']; break;
    case 'task':
      fn = 'task_status'; args = [taskId(request.task_id)]; break;
    case 'submit':
      fn = 'submit_for_review'; args = [...identity(), literal(artifactRef(request.draft_ref)), literal(hash(request.content_hash, 'content_hash')), taskId(request.content_id, 'content_id') + '::text']; break;
    case 'claim_review':
      fn = 'claim_for_review'; args = [literal(site(request.site)), text(request.worker_id, 'worker_id', 128),
        request.task_key == null ? 'NULL' : text(request.task_key, 'task_key', 160), lease()]; break;
    case 'review': {
      if (!['approved', 'changes_requested'].includes(request.verdict)) throw new Error('verdict must be approved or changes_requested');
      if (request.verdict === 'changes_requested') string(request.findings, 'findings', 8000);
      fn = 'record_review';
      args = [...identity(), `${integer(request.review_id, 'review_id')}::bigint`, literal(request.verdict), checklist(request.checklist, request.verdict),
        request.findings == null ? 'NULL::text' : text(request.findings, 'findings', 8000)];
      break;
    }
    case 'claim':
      fn = 'claim_task'; args = [literal(site(request.site)), text(request.worker_id, 'worker_id', 128),
        request.task_key == null ? 'NULL' : text(request.task_key, 'task_key', 160), lease()]; break;
    case 'renew':
      fn = 'renew_task'; args = [...identity(), lease()]; break;
    case 'ready':
      fn = 'mark_ready'; args = [...identity(), literal(artifactRef(request.draft_ref)), literal(hash(request.target_hash, 'target_hash')), taskId(request.content_id, 'content_id') + '::text']; break;
    case 'begin':
      fn = 'begin_publication'; args = [...identity(), literal(hash(request.current_source_hash, 'current_source_hash', true))]; break;
    case 'receipt':
      if (!['database_written', 'deployed', 'live_verified'].includes(request.phase)) throw new Error('Invalid receipt phase');
      fn = 'record_receipt'; args = [...identity(), literal(request.phase), text(request.idempotency_key, 'idempotency_key', 200), object(request.evidence, 'evidence')]; break;
    case 'fail':
      if (request.retryable !== undefined && typeof request.retryable !== 'boolean') throw new Error('retryable must be boolean');
      fn = 'fail_task'; args = [...identity(), text(request.error, 'error', 4000), request.retryable === false ? 'false' : 'true']; break;
    default:
      throw new Error('Command must be status, queue, task, plan, enqueue, set_plan, claim, submit, claim_review, review, renew, ready, begin, receipt or fail');
  }
  return `-- Run only through the authenticated control database connection.\nSELECT editorial_control.${fn}(${args.join(', ')}) AS result;\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const command = process.argv[2];
    const requestPath = process.argv.slice(3).find(value => value.startsWith('--request='))?.slice(10);
    if (!requestPath) throw new Error('Usage: node scripts/editorial-control.mjs <command> --request=<json-file>');
    process.stdout.write(buildControlSql(command, JSON.parse(await readFile(requestPath, 'utf8'))));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
