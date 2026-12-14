-- Editorial control, step 2 (requires editorial-control.sql / migration 0006).
-- Adds an independent review bound to the exact content version, planning fields
-- per task, an immutable publication manifest and a readable work queue.
-- Apply through the project's recorded Drizzle migration. No article tables change.
--
-- Roles: planner (enqueue_planned_task), writer (claim_task, submit_for_review),
-- reviewer (claim_for_review, record_review), publisher (claim_task,
-- begin_publication, database receipt) and verifier (live receipt).
-- Worker identities are supplied by trusted orchestration. The database enforces
-- that the reviewer is a different worker with its own claim; it cannot prove that
-- two identities are two independent agents.

alter table editorial_control.tasks
  add column goal text check (goal is null or length(btrim(goal)) between 1 and 1000),
  add column priority smallint not null default 3 check (priority between 1 and 5),
  add column sources jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(sources) = 'array'
      then jsonb_array_length(sources) <= 50 and octet_length(sources::text) <= 16384
      else false end);

create table editorial_control.reviews (
  id bigint generated always as identity primary key,
  site_key text not null,
  task_id uuid not null,
  round smallint not null check (round between 1 and 99),
  draft_ref text not null check (length(draft_ref) between 1 and 2048),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  content_id text not null check (length(btrim(content_id)) between 1 and 200),
  author_worker text not null,
  submitted_fence bigint not null,
  submitted_at timestamptz not null default clock_timestamp(),
  reviewer_worker text,
  review_fence bigint,
  verdict text check (verdict in ('approved', 'changes_requested')),
  checklist jsonb,
  findings text check (findings is null or length(findings) <= 8000),
  reviewed_at timestamptz,
  foreign key (site_key, task_id) references editorial_control.tasks(site_key, id),
  unique (task_id, round),
  check ((verdict is null) = (reviewer_worker is null)
    and (verdict is null) = (review_fence is null)
    and (verdict is null) = (checklist is null)
    and (verdict is null) = (reviewed_at is null)),
  check (reviewer_worker is null or reviewer_worker <> author_worker),
  check (review_fence is null or review_fence > submitted_fence)
);
-- One version at a time waits for review.
create unique index editorial_one_open_review on editorial_control.reviews (task_id) where verdict is null;
create index editorial_task_reviews on editorial_control.reviews (task_id, id);

-- The exact basis of a publication: site, target URL, version and approving review.
create table editorial_control.publication_manifests (
  task_id uuid primary key,
  site_key text not null,
  operation text not null,
  canonical_url text not null,
  content_id text not null,
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  draft_ref text not null,
  review_id bigint references editorial_control.reviews(id),
  publisher_worker text not null,
  fencing_token bigint not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (site_key, task_id) references editorial_control.tasks(site_key, id)
);

alter table editorial_control.reviews enable row level security;
alter table editorial_control.publication_manifests enable row level security;
revoke all on editorial_control.reviews, editorial_control.publication_manifests
  from public, anon, authenticated, service_role;
revoke all on all sequences in schema editorial_control from public, anon, authenticated, service_role;

create function editorial_control._immutable_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'editorial_control.% rows are immutable', tg_table_name using errcode = '55000';
end;
$$;

create function editorial_control._decided_review_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.verdict is not null then
    raise exception 'A recorded review is immutable' using errcode = '55000';
  end if;
  if new.task_id <> old.task_id or new.draft_ref <> old.draft_ref or new.content_hash <> old.content_hash
     or new.content_id <> old.content_id or new.author_worker <> old.author_worker
     or new.submitted_fence <> old.submitted_fence or new.round <> old.round then
    raise exception 'A submitted version cannot be changed; submit a new version instead' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger editorial_manifest_immutable before update or delete on editorial_control.publication_manifests
  for each row execute function editorial_control._immutable_row();
create trigger editorial_receipt_immutable before update or delete on editorial_control.receipts
  for each row execute function editorial_control._immutable_row();
create trigger editorial_review_guard before update or delete on editorial_control.reviews
  for each row execute function editorial_control._decided_review_guard();

create function editorial_control._valid_draft_ref(p_ref text) returns boolean
language sql immutable set search_path = '' as $$
  select p_ref is not null and length(btrim(p_ref)) between 1 and 2048
    and p_ref ~ '^(git:([a-f0-9]{40}|[a-f0-9]{64}):[^[:space:]]+|https://github\.com/[^/]+/[^/]+/blob/([a-f0-9]{40}|[a-f0-9]{64})/[^[:space:]]+)$';
$$;

create function editorial_control._validate_plan(p_goal text, p_priority integer, p_sources jsonb)
returns void language plpgsql set search_path = '' as $$
declare v_source jsonb;
begin
  if p_goal is null or length(btrim(p_goal)) not between 1 and 1000
     or p_priority is null or p_priority not between 1 and 5
     or p_sources is null or jsonb_typeof(p_sources) <> 'array'
     or jsonb_array_length(p_sources) > 50 or octet_length(p_sources::text) > 16384 then
    raise exception 'Plan needs a goal, priority 1 (highest) to 5 and at most 50 sources' using errcode = '22023';
  end if;
  for v_source in select value from jsonb_array_elements(p_sources) loop
    if jsonb_typeof(v_source) <> 'object'
       or coalesce(length(btrim(v_source ->> 'type')), 0) not between 1 and 40
       or coalesce(btrim(v_source ->> 'url'), btrim(v_source ->> 'ref'), btrim(v_source ->> 'period'), '') = '' then
      raise exception 'Each source needs a type and a url, ref or period' using errcode = '22023';
    end if;
  end loop;
end;
$$;

-- Review checklist: every area must be judged. Only affiliate links may be not applicable.
create function editorial_control._validate_review(p_verdict text, p_checklist jsonb, p_findings text)
returns void language plpgsql set search_path = '' as $$
declare
  v_required text[] := array['facts', 'sources', 'search_intent', 'language', 'internal_links', 'affiliate_links', 'metadata'];
  v_key text; v_value jsonb; v_status text; v_failures integer := 0;
begin
  if p_verdict is null or p_verdict not in ('approved', 'changes_requested')
     or p_checklist is null or jsonb_typeof(p_checklist) <> 'object'
     or octet_length(p_checklist::text) > 8192
     or (p_findings is not null and length(p_findings) > 8000) then
    raise exception 'Review needs a verdict and a bounded checklist object' using errcode = '22023';
  end if;
  foreach v_key in array v_required loop
    if not p_checklist ? v_key then
      raise exception 'Review checklist is missing %', v_key using errcode = '22023';
    end if;
  end loop;
  for v_key, v_value in select key, value from jsonb_each(p_checklist) loop
    v_status := case jsonb_typeof(v_value) when 'string' then v_value #>> '{}'
      when 'object' then v_value ->> 'status' end;
    if v_status is null or v_status not in ('pass', 'fail', 'not_applicable') then
      raise exception 'Checklist item % needs status pass, fail or not_applicable', v_key using errcode = '22023';
    end if;
    if v_status = 'not_applicable' and v_key = any(v_required) and v_key <> 'affiliate_links' then
      raise exception 'Checklist item % must be judged', v_key using errcode = '22023';
    end if;
    if v_status = 'fail' then v_failures := v_failures + 1; end if;
  end loop;
  if p_verdict = 'approved' and v_failures > 0 then
    raise exception 'An approval cannot contain failed checklist items' using errcode = '22023';
  end if;
  if p_verdict = 'changes_requested' and (v_failures = 0 or coalesce(btrim(p_findings), '') = '') then
    raise exception 'Requested changes need at least one failed item and written findings' using errcode = '22023';
  end if;
end;
$$;

-- Review rounds count from the latest explicit operator recovery.
create function editorial_control._review_rounds(p_task_id uuid, p_verdict text default null)
returns integer language sql stable set search_path = '' as $$
  select count(*)::integer from editorial_control.reviews r
  where r.task_id = p_task_id and (p_verdict is null or r.verdict = p_verdict)
    and r.submitted_at > coalesce((select max(e.recorded_at) from editorial_control.events e
      where e.task_id = p_task_id and e.event_type = 'operator_recovery'), '-infinity'::timestamptz);
$$;

create function editorial_control._approved_review(p_task editorial_control.tasks)
returns bigint language sql stable set search_path = '' as $$
  select r.id from editorial_control.reviews r
  where r.task_id = p_task.id and r.verdict = 'approved'
    and r.draft_ref = p_task.draft_ref and r.content_hash = p_task.target_hash
    and r.content_id = p_task.content_id
  order by r.id desc limit 1;
$$;

-- Who acts next and what they should do. Derived from state, never stored.
create function editorial_control._describe(p_task editorial_control.tasks)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_open editorial_control.reviews; v_last editorial_control.reviews;
  v_stage text; v_role text; v_next text;
begin
  select * into v_open from editorial_control.reviews where task_id = p_task.id and verdict is null;
  select * into v_last from editorial_control.reviews where task_id = p_task.id and verdict is not null
  order by id desc limit 1;
  case p_task.state
    when 'queued' then
      v_stage := 'planned'; v_role := 'writer';
      v_next := 'Writer: claim_task, research and draft; then submit_for_review with a commit-pinned version';
    when 'drafting' then
      if v_open.id is not null then
        v_stage := 'awaiting_review'; v_role := 'reviewer';
        v_next := 'Independent reviewer: claim_for_review and judge version ' || left(v_open.content_hash, 12);
      elsif v_last.verdict = 'changes_requested' then
        v_stage := 'revision'; v_role := 'writer';
        v_next := 'Writer: fix the review findings and submit_for_review a new version';
      else
        v_stage := 'drafting'; v_role := 'writer';
        v_next := 'Writer: finish and commit the draft, then submit_for_review';
      end if;
    when 'ready' then
      if editorial_control._approved_review(p_task) is null then
        v_stage := 'unreviewed_ready'; v_role := 'operator';
        v_next := 'No recorded approval of this version: cancel_unpublished and enqueue a new reviewed task';
      else
        v_stage := 'approved'; v_role := 'publisher';
        v_next := 'Publisher: begin_publication when the site is due, then run the create-only publisher from the frozen commit';
      end if;
    when 'publishing' then
      v_stage := 'publishing'; v_role := 'publisher';
      v_next := 'Publisher: read the destination; record database_written for the frozen hash or investigate. Never start another article first';
    when 'database_written' then
      v_stage := 'awaiting_deploy_or_verification'; v_role := 'verifier';
      v_next := 'Verifier: confirm the deployment and run verify-editorial-live on the real domain';
    when 'deployed' then
      v_stage := 'awaiting_live_verification'; v_role := 'verifier';
      v_next := 'Verifier: run verify-editorial-live on the real domain and record live_verified';
    when 'live_verified' then
      v_stage := 'done'; v_role := null; v_next := 'None: verified live';
    when 'failed' then
      v_stage := 'stopped'; v_role := 'operator';
      v_next := 'Operator: investigate last_error, then cancel_unpublished or operator_retry_stopped';
    when 'blocked' then
      v_stage := 'stopped_with_publication_slot'; v_role := 'operator';
      v_next := 'Operator: inspect the destination and receipts before operator_retry_stopped; the site slot stays held';
    else
      v_stage := p_task.state; v_role := null; v_next := 'None';
  end case;
  return jsonb_build_object(
    'stage', v_stage, 'responsible_role', v_role, 'next_action', v_next,
    'claimed_by', case when p_task.lease_until > clock_timestamp() then p_task.lease_owner end,
    'open_review_id', v_open.id,
    'last_review', case when v_last.id is null then null else jsonb_build_object(
      'id', v_last.id, 'round', v_last.round, 'verdict', v_last.verdict, 'reviewer', v_last.reviewer_worker,
      'content_hash', v_last.content_hash, 'reviewed_at', v_last.reviewed_at, 'findings', v_last.findings) end);
end;
$$;

create function editorial_control._expire_exhausted(p_site_key text)
returns void language plpgsql set search_path = '' as $$
declare v_task editorial_control.tasks; v_active uuid;
begin
  select active_publication_task into v_active from editorial_control.sites where site_key = p_site_key;
  for v_task in
    select * from editorial_control.tasks
    where site_key = p_site_key and attempts >= 3
      and state in ('queued', 'drafting', 'ready', 'publishing', 'database_written', 'deployed')
      and (lease_until is null or lease_until <= clock_timestamp())
    for update skip locked
  loop
    update editorial_control.tasks set
      state = case when id = v_active then 'blocked' else 'failed' end,
      lease_until = null, last_error = coalesce(last_error, 'Three claims exhausted without completion'),
      updated_at = clock_timestamp()
    where id = v_task.id returning * into v_task;
    perform editorial_control._event(v_task, 'attempts_exhausted');
  end loop;
end;
$$;

-- Same signature as 0006. Changes: in-flight work and priority come first, and a
-- version waiting for review can only be taken through claim_for_review.
create or replace function editorial_control.claim_task(
  p_site_key text, p_worker_id text, p_task_key text default null, p_lease_seconds integer default 300
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_active uuid;
begin
  if p_worker_id is null or length(btrim(p_worker_id)) not between 1 and 200
     or p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Worker required; lease must be 30 to 900 seconds' using errcode = '22023';
  end if;
  if not exists (select 1 from editorial_control.sites where site_key = p_site_key and enabled) then
    return null;
  end if;
  perform editorial_control._expire_exhausted(p_site_key);
  select active_publication_task into v_active from editorial_control.sites where site_key = p_site_key;
  select * into v_task from editorial_control.tasks t
  where t.site_key = p_site_key and (p_task_key is null or t.task_key = p_task_key)
    and t.state in ('queued', 'drafting', 'ready', 'publishing', 'database_written', 'deployed')
    and t.attempts < 3 and t.available_after <= clock_timestamp()
    and (t.lease_until is null or t.lease_until <= clock_timestamp())
    and not exists (select 1 from editorial_control.reviews r where r.task_id = t.id and r.verdict is null)
  order by (t.id = v_active) desc nulls last,
    case t.state when 'deployed' then 0 when 'database_written' then 1 when 'publishing' then 2
      when 'ready' then 3 when 'drafting' then 4 else 5 end,
    t.priority, t.created_at, t.id
  limit 1 for update skip locked;
  if not found then return null; end if;
  update editorial_control.tasks set
    state = case when state = 'queued' then 'drafting' else state end,
    lease_owner = p_worker_id, lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
    fencing_token = fencing_token + 1, attempts = attempts + 1, updated_at = clock_timestamp()
  where id = v_task.id returning * into v_task;
  perform editorial_control._event(v_task, 'claimed', jsonb_build_object('attempt', v_task.attempts));
  return to_jsonb(v_task) || editorial_control._describe(v_task);
end;
$$;

create function editorial_control.claim_for_review(
  p_site_key text, p_worker_id text, p_task_key text default null, p_lease_seconds integer default 300
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_review editorial_control.reviews;
begin
  if p_worker_id is null or length(btrim(p_worker_id)) not between 1 and 200
     or p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Worker required; lease must be 30 to 900 seconds' using errcode = '22023';
  end if;
  if not exists (select 1 from editorial_control.sites where site_key = p_site_key and enabled) then
    return null;
  end if;
  perform editorial_control._expire_exhausted(p_site_key);
  select t.* into v_task from editorial_control.tasks t
  join editorial_control.reviews r on r.task_id = t.id and r.verdict is null
  where t.site_key = p_site_key and (p_task_key is null or t.task_key = p_task_key)
    and t.state = 'drafting' and t.attempts < 3 and t.available_after <= clock_timestamp()
    and (t.lease_until is null or t.lease_until <= clock_timestamp())
    and r.author_worker <> p_worker_id
  order by t.priority, r.submitted_at, t.id
  limit 1 for update of t skip locked;
  if not found then return null; end if;
  update editorial_control.tasks set
    lease_owner = p_worker_id, lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
    fencing_token = fencing_token + 1, attempts = attempts + 1, updated_at = clock_timestamp()
  where id = v_task.id returning * into v_task;
  select * into v_review from editorial_control.reviews where task_id = v_task.id and verdict is null;
  perform editorial_control._event(v_task, 'review_claimed',
    jsonb_build_object('review_id', v_review.id, 'attempt', v_task.attempts));
  return to_jsonb(v_task) || editorial_control._describe(v_task) || jsonb_build_object('review', jsonb_build_object(
    'id', v_review.id, 'round', v_review.round, 'draft_ref', v_review.draft_ref,
    'content_hash', v_review.content_hash, 'content_id', v_review.content_id, 'author', v_review.author_worker));
end;
$$;

-- Same signature as 0006. Fix: identical enqueues running at the same moment could
-- fail on the URL/topic indexes, because ON CONFLICT only covers the task-key index.
-- A per-key transaction lock makes the second call wait and then return the first task.
create or replace function editorial_control.enqueue_task(
  p_site_key text, p_task_key text, p_operation text, p_canonical_url text,
  p_topic_key text, p_content_id text default null, p_source_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_origin text; v_topic text := lower(btrim(p_topic_key));
begin
  select base_url into v_origin from editorial_control.sites where site_key = p_site_key;
  if not found then raise exception 'Unknown editorial site' using errcode = 'P0002'; end if;
  if p_canonical_url is null or left(p_canonical_url, length(v_origin) + 1) <> v_origin || '/'
     or p_canonical_url ~ '[?#[:space:]]' then
    raise exception 'Canonical URL must belong to the registered HTTPS origin and have no query or fragment' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('editorial_control.enqueue:' || p_site_key || ':' || coalesce(p_task_key, ''), 0));
  -- The stable key is the idempotency boundary; a reused key cannot silently change its job.
  select * into v_task from editorial_control.tasks
  where site_key = p_site_key and task_key = p_task_key for update;
  if found then
    if v_task.operation is distinct from p_operation or v_task.canonical_url is distinct from p_canonical_url
       or v_task.topic_key is distinct from v_topic
       or ((p_content_id is not null or p_operation = 'update') and v_task.content_id is distinct from p_content_id)
       or v_task.source_hash is distinct from p_source_hash then
      raise exception 'Editorial task key already identifies different work' using errcode = '23505';
    end if;
    return to_jsonb(v_task);
  end if;
  insert into editorial_control.tasks
    (site_key, task_key, operation, canonical_url, topic_key, content_id, source_hash)
  values (p_site_key, p_task_key, p_operation, p_canonical_url, v_topic, p_content_id, p_source_hash)
  returning * into v_task;
  perform editorial_control._event(v_task, 'queued');
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.enqueue_planned_task(
  p_site_key text, p_task_key text, p_operation text, p_canonical_url text, p_topic_key text,
  p_goal text, p_priority integer, p_sources jsonb, p_content_id text default null, p_source_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb; v_task editorial_control.tasks;
begin
  perform editorial_control._validate_plan(p_goal, p_priority, p_sources);
  v_result := editorial_control.enqueue_task(p_site_key, p_task_key, p_operation, p_canonical_url,
    p_topic_key, p_content_id, p_source_hash);
  select * into v_task from editorial_control.tasks where id = (v_result ->> 'id')::uuid for update;
  if v_task.goal is null then
    update editorial_control.tasks set goal = btrim(p_goal), priority = p_priority, sources = p_sources,
      updated_at = clock_timestamp() where id = v_task.id returning * into v_task;
    perform editorial_control._event(v_task, 'planned', jsonb_build_object(
      'goal', v_task.goal, 'priority', v_task.priority, 'sources', v_task.sources));
  elsif v_task.goal is distinct from btrim(p_goal) or v_task.priority is distinct from p_priority::smallint
     or v_task.sources is distinct from p_sources then
    raise exception 'Editorial task key already has a different plan; change it with set_task_plan' using errcode = '23505';
  end if;
  return to_jsonb(v_task) || editorial_control._describe(v_task);
end;
$$;

-- Research may refine the plan while drafting. Every change keeps the old values in events.
create function editorial_control.set_task_plan(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_goal text, p_priority integer, p_sources jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_before jsonb;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  perform editorial_control._validate_plan(p_goal, p_priority, p_sources);
  if v_task.state <> 'drafting'
     or exists (select 1 from editorial_control.reviews where task_id = p_task_id and verdict is null) then
    raise exception 'The plan can change only while the writer holds an unsubmitted draft' using errcode = '55000';
  end if;
  v_before := jsonb_build_object('goal', v_task.goal, 'priority', v_task.priority, 'sources', v_task.sources);
  update editorial_control.tasks set goal = btrim(p_goal), priority = p_priority, sources = p_sources,
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  perform editorial_control._event(v_task, 'plan_changed', jsonb_build_object('before', v_before,
    'after', jsonb_build_object('goal', v_task.goal, 'priority', v_task.priority, 'sources', v_task.sources)));
  return to_jsonb(v_task) || editorial_control._describe(v_task);
end;
$$;

-- The writer hands a commit-pinned version to review and releases the claim.
-- A clean handoff returns the claim's attempt; review rounds are bounded instead.
create function editorial_control.submit_for_review(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_draft_ref text, p_content_hash text, p_content_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_review editorial_control.reviews; v_rounds integer;
begin
  select * into v_review from editorial_control.reviews
  where task_id = p_task_id and author_worker = p_worker_id and submitted_fence = p_fence;
  if found then
    if v_review.draft_ref is distinct from p_draft_ref or v_review.content_hash is distinct from p_content_hash
       or v_review.content_id is distinct from p_content_id then
      raise exception 'This claim already submitted a different version' using errcode = '23505';
    end if;
    select * into v_task from editorial_control.tasks where id = p_task_id;
    return to_jsonb(v_task) || editorial_control._describe(v_task)
      || jsonb_build_object('review_id', v_review.id, 'already_recorded', true);
  end if;
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  if v_task.state <> 'drafting' then
    raise exception 'Only a draft can be submitted for review' using errcode = '55000';
  end if;
  if not editorial_control._valid_draft_ref(p_draft_ref)
     or p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$'
     or p_content_id is null or length(btrim(p_content_id)) not between 1 and 200 then
    raise exception 'Review needs a commit-pinned draft, its content hash and the destination content ID' using errcode = '22023';
  end if;
  if v_task.content_id is not null and v_task.content_id is distinct from p_content_id then
    raise exception 'The destination content ID is fixed for this task' using errcode = '40001';
  end if;
  if exists (select 1 from editorial_control.reviews where task_id = p_task_id and verdict is null) then
    raise exception 'A version is already waiting for review' using errcode = '55000';
  end if;
  v_rounds := editorial_control._review_rounds(p_task_id);
  if v_rounds >= 3 then
    raise exception 'Three review rounds used; an operator must cancel or recover the task' using errcode = '55000';
  end if;
  insert into editorial_control.reviews
    (site_key, task_id, round, draft_ref, content_hash, content_id, author_worker, submitted_fence)
  values (v_task.site_key, p_task_id,
    (select coalesce(max(round), 0) + 1 from editorial_control.reviews where task_id = p_task_id),
    p_draft_ref, p_content_hash, p_content_id, p_worker_id, p_fence)
  returning * into v_review;
  update editorial_control.tasks set lease_owner = null, lease_until = null,
    attempts = greatest(attempts - 1, 0), available_after = clock_timestamp(), updated_at = clock_timestamp()
  where id = p_task_id returning * into v_task;
  insert into editorial_control.events (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (v_task.site_key, v_task.id, 'submitted_for_review', p_worker_id, p_fence, jsonb_build_object(
    'review_id', v_review.id, 'round', v_review.round, 'draft_ref', p_draft_ref, 'content_hash', p_content_hash));
  return to_jsonb(v_task) || editorial_control._describe(v_task)
    || jsonb_build_object('review_id', v_review.id, 'already_recorded', false);
end;
$$;

-- An approval freezes exactly the reviewed version as the ready artifact.
create function editorial_control.record_review(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_review_id bigint,
  p_verdict text, p_checklist jsonb, p_findings text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_review editorial_control.reviews; v_rejections integer;
begin
  select * into v_review from editorial_control.reviews where id = p_review_id and task_id = p_task_id;
  if not found then raise exception 'Unknown review for this task' using errcode = 'P0002'; end if;
  if v_review.verdict is not null then
    if v_review.reviewer_worker = p_worker_id and v_review.review_fence = p_fence
       and v_review.verdict = p_verdict and v_review.checklist = p_checklist
       and v_review.findings is not distinct from nullif(btrim(p_findings), '') then
      select * into v_task from editorial_control.tasks where id = p_task_id;
      return to_jsonb(v_task) || editorial_control._describe(v_task)
        || jsonb_build_object('review_id', v_review.id, 'already_recorded', true);
    end if;
    raise exception 'This version already has a recorded review' using errcode = '23505';
  end if;
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  select * into v_review from editorial_control.reviews where id = p_review_id for update;
  if v_review.verdict is not null or v_task.state <> 'drafting' then
    raise exception 'The version is no longer waiting for review' using errcode = '55000';
  end if;
  if v_review.author_worker = p_worker_id then
    raise exception 'The author cannot review their own version' using errcode = '42501';
  end if;
  if p_fence <= v_review.submitted_fence then
    raise exception 'A review needs its own claim after submission' using errcode = '55000';
  end if;
  perform editorial_control._validate_review(p_verdict, p_checklist, p_findings);
  update editorial_control.reviews set reviewer_worker = p_worker_id, review_fence = p_fence,
    verdict = p_verdict, checklist = p_checklist, findings = nullif(btrim(p_findings), ''),
    reviewed_at = clock_timestamp()
  where id = p_review_id returning * into v_review;
  if p_verdict = 'approved' then
    if (v_task.content_id is not null and v_task.content_id is distinct from v_review.content_id)
       or (v_task.target_hash is not null and (v_task.target_hash is distinct from v_review.content_hash
         or v_task.draft_ref is distinct from v_review.draft_ref)) then
      raise exception 'Reviewed editorial artifact is immutable; cancel an unpublished task before replacing it' using errcode = '40001';
    end if;
    update editorial_control.tasks set state = 'ready', draft_ref = v_review.draft_ref,
      target_hash = v_review.content_hash, content_id = v_review.content_id,
      lease_owner = null, lease_until = null, attempts = greatest(attempts - 1, 0),
      available_after = clock_timestamp(), updated_at = clock_timestamp()
    where id = p_task_id returning * into v_task;
  else
    v_rejections := editorial_control._review_rounds(p_task_id, 'changes_requested');
    update editorial_control.tasks set
      state = case when v_rejections >= 3 then 'failed' else state end,
      last_error = case when v_rejections >= 3 then 'Three review rounds without approval' else last_error end,
      lease_owner = null, lease_until = null, attempts = greatest(attempts - 1, 0),
      available_after = clock_timestamp(), updated_at = clock_timestamp()
    where id = p_task_id returning * into v_task;
  end if;
  insert into editorial_control.events (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (v_task.site_key, v_task.id, 'review_' || p_verdict, p_worker_id, p_fence, jsonb_build_object(
    'review_id', v_review.id, 'round', v_review.round, 'content_hash', v_review.content_hash));
  return to_jsonb(v_task) || editorial_control._describe(v_task)
    || jsonb_build_object('review_id', v_review.id, 'already_recorded', false);
end;
$$;

-- Same signature as 0006. Ready now also needs an approval of exactly this version.
create or replace function editorial_control.mark_ready(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_draft_ref text,
  p_target_hash text, p_content_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  if v_task.state not in ('drafting', 'ready') or not editorial_control._valid_draft_ref(p_draft_ref)
     or p_target_hash is null or p_target_hash !~ '^[a-f0-9]{64}$'
     or p_content_id is null or length(btrim(p_content_id)) not between 1 and 200 then
    raise exception 'Ready needs a reviewed commit-pinned draft, target content hash and destination content ID' using errcode = '22023';
  end if;
  if (v_task.content_id is not null and v_task.content_id is distinct from p_content_id)
     or (v_task.target_hash is not null and (v_task.target_hash is distinct from p_target_hash
       or v_task.draft_ref is distinct from p_draft_ref)) then
    raise exception 'Reviewed editorial artifact is immutable; cancel an unpublished task before replacing it' using errcode = '40001';
  end if;
  if not exists (select 1 from editorial_control.reviews where task_id = p_task_id and verdict = 'approved'
      and draft_ref = p_draft_ref and content_hash = p_target_hash and content_id = p_content_id) then
    raise exception 'Ready needs an independent approval of exactly this version' using errcode = '42501';
  end if;
  update editorial_control.tasks set state = 'ready', draft_ref = p_draft_ref,
    target_hash = p_target_hash, content_id = p_content_id,
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  perform editorial_control._event(v_task, 'ready', jsonb_build_object('draft_ref', p_draft_ref,
    'target_hash', p_target_hash, 'content_id', p_content_id));
  return to_jsonb(v_task);
end;
$$;

-- Same signature as 0006. A new publication needs the approval and leaves a manifest.
create or replace function editorial_control.begin_publication(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_current_source_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_task editorial_control.tasks; v_site editorial_control.sites; v_cadence jsonb;
  v_review_id bigint; v_manifest editorial_control.publication_manifests;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  select * into v_site from editorial_control.sites where site_key = v_task.site_key for update;
  if not v_site.enabled then raise exception 'Editorial site is paused' using errcode = '55000'; end if;
  if v_task.state not in ('ready', 'publishing', 'database_written', 'deployed') then
    raise exception 'Editorial task is not ready to publish or reconcile' using errcode = '55000';
  end if;
  v_review_id := editorial_control._approved_review(v_task);
  if v_task.state = 'ready' and v_review_id is null then
    raise exception 'Publication needs an independent approval of exactly the frozen version' using errcode = '42501';
  end if;
  if v_site.active_publication_task is not null and v_site.active_publication_task <> p_task_id then
    raise exception 'Another publication must finish or be reconciled first' using errcode = '55P03';
  end if;
  if v_task.operation = 'create' and v_task.state = 'ready' then
    v_cadence := editorial_control.site_status(v_task.site_key);
    if v_cadence -> 'is_due' is distinct from 'true'::jsonb then
      raise exception 'New article is not due on the Stockholm calendar (next due: %)',
        coalesce(v_cadence ->> 'next_due_date', 'verified baseline or explicit first_due_date required')
        using errcode = '55000';
    end if;
  end if;
  -- For updates this is a compare-and-swap preflight. The destination publisher
  -- must ALSO enforce this hash atomically with its write; this SQL cannot do so across services.
  if v_task.operation = 'update' and v_task.state = 'ready'
     and v_task.source_hash is distinct from p_current_source_hash then
    raise exception 'Live source changed after the task was prepared' using errcode = '40001';
  end if;
  update editorial_control.sites set active_publication_task = p_task_id,
    active_publication_fence = p_fence, updated_at = clock_timestamp() where site_key = v_task.site_key;
  update editorial_control.tasks set state = case when state = 'ready' then 'publishing' else state end,
    publication_started_at = coalesce(publication_started_at, clock_timestamp()),
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  insert into editorial_control.publication_manifests (task_id, site_key, operation, canonical_url,
    content_id, content_hash, draft_ref, review_id, publisher_worker, fencing_token)
  values (v_task.id, v_task.site_key, v_task.operation, v_task.canonical_url, v_task.content_id,
    v_task.target_hash, v_task.draft_ref, v_review_id, p_worker_id, p_fence)
  on conflict (task_id) do nothing;
  select * into v_manifest from editorial_control.publication_manifests where task_id = p_task_id;
  if v_manifest.content_hash is distinct from v_task.target_hash or v_manifest.draft_ref is distinct from v_task.draft_ref
     or v_manifest.content_id is distinct from v_task.content_id or v_manifest.canonical_url is distinct from v_task.canonical_url then
    raise exception 'Publication manifest does not match the frozen task' using errcode = '40001';
  end if;
  perform editorial_control._event(v_task, 'publication_claimed',
    jsonb_build_object('mutation_key', v_task.id, 'review_id', v_manifest.review_id));
  return to_jsonb(v_task) || jsonb_build_object('mutation_key', v_task.id, 'manifest', to_jsonb(v_manifest));
end;
$$;

create or replace function editorial_control.task_status(p_task_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(t) || editorial_control._describe(t) || jsonb_build_object(
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) order by r.id)
      from editorial_control.reviews r where r.task_id = t.id), '[]'::jsonb),
    'manifest', (select to_jsonb(m) from editorial_control.publication_manifests m where m.task_id = t.id),
    'receipts', coalesce((select jsonb_agg(to_jsonb(r) order by r.id)
      from editorial_control.receipts r where r.task_id = t.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.id)
      from editorial_control.events e where e.task_id = t.id), '[]'::jsonb)
  ) from editorial_control.tasks t where t.id = p_task_id;
$$;

-- One readable list per site: who holds what, which version, and the next step.
create function editorial_control.work_queue(p_site_key text, p_include_finished boolean default false)
returns jsonb language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'task_id', t.id, 'task_key', t.task_key, 'site', t.site_key, 'operation', t.operation,
      'canonical_url', t.canonical_url, 'topic_key', t.topic_key, 'goal', t.goal,
      'priority', t.priority, 'state', t.state, 'sources', t.sources, 'attempts', t.attempts,
      'lease_until', t.lease_until, 'last_error', t.last_error,
      'content_version', jsonb_build_object('draft_ref', t.draft_ref, 'content_hash', t.target_hash,
        'content_id', t.content_id),
      'created_at', t.created_at, 'updated_at', t.updated_at)
    || editorial_control._describe(t)
    order by case t.state when 'blocked' then 0 when 'deployed' then 1 when 'database_written' then 2
      when 'publishing' then 3 when 'ready' then 4 when 'drafting' then 5 when 'queued' then 6 else 7 end,
      t.priority, t.created_at), '[]'::jsonb)
  from editorial_control.tasks t
  where t.site_key = p_site_key and not t.is_baseline
    and (p_include_finished or t.state not in ('live_verified', 'cancelled'));
$$;

revoke all on all functions in schema editorial_control from public, anon, authenticated, service_role;
grant usage on schema editorial_control to service_role;
grant execute on function editorial_control.configure_site(text,text,integer,date,boolean) to service_role;
grant execute on function editorial_control.enqueue_task(text,text,text,text,text,text,text) to service_role;
grant execute on function editorial_control.enqueue_planned_task(text,text,text,text,text,text,integer,jsonb,text,text) to service_role;
grant execute on function editorial_control.set_task_plan(uuid,text,bigint,text,integer,jsonb) to service_role;
grant execute on function editorial_control.claim_task(text,text,text,integer) to service_role;
grant execute on function editorial_control.claim_for_review(text,text,text,integer) to service_role;
grant execute on function editorial_control.renew_task(uuid,text,bigint,integer) to service_role;
grant execute on function editorial_control.submit_for_review(uuid,text,bigint,text,text,text) to service_role;
grant execute on function editorial_control.record_review(uuid,text,bigint,bigint,text,jsonb,text) to service_role;
grant execute on function editorial_control.mark_ready(uuid,text,bigint,text,text,text) to service_role;
grant execute on function editorial_control.begin_publication(uuid,text,bigint,text) to service_role;
grant execute on function editorial_control.record_receipt(uuid,text,bigint,text,text,jsonb) to service_role;
grant execute on function editorial_control.fail_task(uuid,text,bigint,text,boolean,integer) to service_role;
grant execute on function editorial_control.operator_retry_stopped(uuid,text,text) to service_role;
grant execute on function editorial_control.cancel_unpublished(uuid,text,text) to service_role;
grant execute on function editorial_control.adopt_existing_live(text,text,text,text,text,text,timestamptz,jsonb) to service_role;
grant execute on function editorial_control.site_status(text,timestamptz) to service_role;
grant execute on function editorial_control.task_status(uuid) to service_role;
grant execute on function editorial_control.work_queue(text,boolean) to service_role;
