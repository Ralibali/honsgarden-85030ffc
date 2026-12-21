-- Private coordination for existing editorial publishers. No article tables are changed.
-- Apply through the project's recorded database migration mechanism.
-- Writers call these functions only through a trusted server/admin connection.
-- A publication slot is intentionally NOT released by lease expiry: an uncertain
-- external write must be reconciled before another article can publish on that site.

create schema editorial_control;
revoke all on schema editorial_control from public, anon, authenticated;
alter default privileges in schema editorial_control revoke execute on functions from public;

create table editorial_control.sites (
  site_key text primary key check (site_key ~ '^[a-z][a-z0-9_-]{1,63}$'),
  base_url text not null unique check (base_url ~ '^https://[a-z0-9][a-z0-9.-]*[a-z0-9]$'),
  cadence_days smallint not null default 2 check (cadence_days in (1, 2)),
  first_due_date date,
  enabled boolean not null default true,
  active_publication_task uuid,
  active_publication_fence bigint,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((active_publication_task is null) = (active_publication_fence is null))
);

create table editorial_control.tasks (
  id uuid primary key default gen_random_uuid(),
  site_key text not null references editorial_control.sites(site_key),
  task_key text not null check (length(btrim(task_key)) between 1 and 200),
  operation text not null check (operation in ('create', 'update')),
  canonical_url text not null check (length(canonical_url) <= 2048),
  topic_key text not null check (length(btrim(topic_key)) between 1 and 200),
  content_id text check (content_id is null or length(btrim(content_id)) between 1 and 200),
  source_hash text check (source_hash is null or source_hash ~ '^[a-f0-9]{64}$'),
  target_hash text check (target_hash is null or target_hash ~ '^[a-f0-9]{64}$'),
  draft_ref text,
  publication_started_at timestamptz,
  state text not null default 'queued' check (state in (
    'queued', 'drafting', 'ready', 'publishing', 'database_written',
    'deployed', 'live_verified', 'failed', 'blocked', 'cancelled'
  )),
  is_baseline boolean not null default false,
  lease_owner text,
  lease_until timestamptz,
  fencing_token bigint not null default 0 check (fencing_token >= 0),
  attempts smallint not null default 0 check (attempts between 0 and 3),
  available_after timestamptz not null default clock_timestamp(),
  last_error text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (site_key, task_key),
  unique (site_key, id),
  check (operation <> 'update' or (content_id is not null and source_hash is not null)),
  check (lease_until is null or lease_owner is not null)
);

alter table editorial_control.sites add constraint editorial_active_publication_site_fk
  foreign key (site_key, active_publication_task)
  references editorial_control.tasks(site_key, id);

-- Failed/blocked work keeps its reservation until an operator resolves it.
create unique index editorial_one_active_url
  on editorial_control.tasks (site_key, canonical_url)
  where state not in ('live_verified', 'cancelled');
create unique index editorial_one_active_topic
  on editorial_control.tasks (site_key, topic_key)
  where state not in ('live_verified', 'cancelled');
create unique index editorial_one_active_content
  on editorial_control.tasks (site_key, content_id)
  where content_id is not null and state not in ('live_verified', 'cancelled');
create unique index editorial_no_second_create
  on editorial_control.tasks (site_key, canonical_url)
  where operation = 'create' and state <> 'cancelled';
create unique index editorial_one_created_topic
  on editorial_control.tasks (site_key, topic_key)
  where operation = 'create' and state <> 'cancelled';
create index editorial_claimable_tasks
  on editorial_control.tasks (site_key, available_after, created_at)
  where state in ('queued', 'drafting', 'ready', 'publishing', 'database_written', 'deployed');

create table editorial_control.receipts (
  id bigint generated always as identity primary key,
  site_key text not null,
  task_id uuid not null,
  phase text not null check (phase in ('database_written', 'deployed', 'live_verified')),
  idempotency_key text not null check (length(btrim(idempotency_key)) between 1 and 200),
  worker_id text not null,
  fencing_token bigint not null,
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object'),
  published_at timestamptz,
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (site_key, task_id) references editorial_control.tasks(site_key, id),
  unique (task_id, phase),
  unique (site_key, idempotency_key)
);
create index editorial_live_cadence on editorial_control.receipts (site_key, published_at desc)
  where phase = 'live_verified' and published_at is not null;

create table editorial_control.events (
  id bigint generated always as identity primary key,
  site_key text not null references editorial_control.sites(site_key),
  task_id uuid,
  event_type text not null,
  worker_id text,
  fencing_token bigint,
  details jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (site_key, task_id) references editorial_control.tasks(site_key, id)
);
create index editorial_task_events on editorial_control.events (task_id, id);

alter table editorial_control.sites enable row level security;
alter table editorial_control.tasks enable row level security;
alter table editorial_control.receipts enable row level security;
alter table editorial_control.events enable row level security;
revoke all on all tables in schema editorial_control from public, anon, authenticated, service_role;
revoke all on all sequences in schema editorial_control from public, anon, authenticated, service_role;

create function editorial_control._event(
  p_task editorial_control.tasks, p_event text, p_details jsonb default '{}'::jsonb
) returns void language sql set search_path = '' as $$
  insert into editorial_control.events
    (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (p_task.site_key, p_task.id, p_event, p_task.lease_owner,
    p_task.fencing_token, p_details);
$$;

create function editorial_control._claimed_task(
  p_task_id uuid, p_worker_id text, p_fence bigint
) returns editorial_control.tasks language plpgsql set search_path = '' as $$
declare v_task editorial_control.tasks;
begin
  select * into v_task from editorial_control.tasks where id = p_task_id for update;
  if not found then raise exception 'Unknown editorial task' using errcode = 'P0002'; end if;
  if v_task.lease_owner is distinct from p_worker_id
     or v_task.fencing_token is distinct from p_fence
     or v_task.lease_until is null or v_task.lease_until <= clock_timestamp()
     or v_task.state in ('live_verified', 'failed', 'blocked', 'cancelled') then
    raise exception 'Editorial lease expired, superseded or terminal' using errcode = '55000';
  end if;
  return v_task;
end;
$$;

create function editorial_control._validate_live_evidence(p_evidence jsonb)
returns void language plpgsql set search_path = '' as $$
declare v_checked_at timestamptz;
begin
  if p_evidence ->> 'http_status' is distinct from '200'
     or p_evidence -> 'database_verified' is distinct from 'true'::jsonb
     or p_evidence -> 'html_verified' is distinct from 'true'::jsonb
     or p_evidence -> 'browser_verified' is distinct from 'true'::jsonb
     or p_evidence ->> 'verification_status' is distinct from 'live_verified'
     or coalesce(btrim(p_evidence ->> 'release_id'), '') = '' then
    raise exception 'Live receipt needs completed database, HTML and browser verification for a release' using errcode = '22023';
  end if;
  v_checked_at := (p_evidence ->> 'checked_at')::timestamptz;
  if v_checked_at is null or not isfinite(v_checked_at)
     or v_checked_at > clock_timestamp() + interval '1 minute' then
    raise exception 'Live receipt needs a valid, non-future verification timestamp' using errcode = '22023';
  end if;
end;
$$;

create function editorial_control.configure_site(
  p_site_key text, p_base_url text, p_cadence_days integer default 2,
  p_first_due_date date default null, p_enabled boolean default true
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_site editorial_control.sites;
begin
  insert into editorial_control.sites (site_key, base_url, cadence_days, first_due_date, enabled)
  values (p_site_key, p_base_url, p_cadence_days, p_first_due_date, p_enabled)
  on conflict (site_key) do update set
    cadence_days = excluded.cadence_days, first_due_date = excluded.first_due_date,
    enabled = excluded.enabled, updated_at = clock_timestamp()
  returning * into v_site;
  if v_site.base_url <> p_base_url then
    raise exception 'Changing a registered site origin requires an explicit migration' using errcode = '22023';
  end if;
  insert into editorial_control.events (site_key, event_type, details)
  values (p_site_key, 'site_configured', jsonb_build_object('cadence_days', p_cadence_days, 'enabled', p_enabled));
  return to_jsonb(v_site);
end;
$$;

create function editorial_control.enqueue_task(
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
  on conflict (site_key, task_key) do nothing returning * into v_task;
  if not found then
    -- Concurrent identical enqueues converge on the first stable task.
    return editorial_control.enqueue_task(p_site_key, p_task_key, p_operation,
      p_canonical_url, p_topic_key, p_content_id, p_source_hash);
  end if;
  perform editorial_control._event(v_task, 'queued');
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.claim_task(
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
  select * into v_task from editorial_control.tasks
  where site_key = p_site_key and (p_task_key is null or task_key = p_task_key)
    and state in ('queued', 'drafting', 'ready', 'publishing', 'database_written', 'deployed')
    and attempts < 3 and available_after <= clock_timestamp()
    and (lease_until is null or lease_until <= clock_timestamp())
  order by (id = v_active) desc nulls last, created_at, id
  limit 1 for update skip locked;
  if not found then return null; end if;
  update editorial_control.tasks set
    state = case when state = 'queued' then 'drafting' else state end,
    lease_owner = p_worker_id, lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
    fencing_token = fencing_token + 1, attempts = attempts + 1, updated_at = clock_timestamp()
  where id = v_task.id returning * into v_task;
  perform editorial_control._event(v_task, 'claimed', jsonb_build_object('attempt', v_task.attempts));
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.renew_task(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_lease_seconds integer default 300
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks;
begin
  if p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception 'Lease must be 30 to 900 seconds' using errcode = '22023';
  end if;
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  update editorial_control.tasks set lease_until = clock_timestamp() + make_interval(secs => p_lease_seconds),
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  perform editorial_control._event(v_task, 'lease_renewed');
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.mark_ready(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_draft_ref text,
  p_target_hash text, p_content_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  if v_task.state not in ('drafting', 'ready') or p_draft_ref is null
     or length(btrim(p_draft_ref)) not between 1 and 2048
     or p_draft_ref !~ '^(git:([a-f0-9]{40}|[a-f0-9]{64}):[^[:space:]]+|https://github\.com/[^/]+/[^/]+/blob/([a-f0-9]{40}|[a-f0-9]{64})/[^[:space:]]+)$'
     or p_target_hash is null or p_target_hash !~ '^[a-f0-9]{64}$'
     or p_content_id is null or length(btrim(p_content_id)) not between 1 and 200 then
    raise exception 'Ready needs a reviewed commit-pinned draft, target content hash and destination content ID' using errcode = '22023';
  end if;
  if (v_task.content_id is not null and v_task.content_id is distinct from p_content_id)
     or (v_task.target_hash is not null and (v_task.target_hash is distinct from p_target_hash
       or v_task.draft_ref is distinct from p_draft_ref)) then
    raise exception 'Reviewed editorial artifact is immutable; cancel an unpublished task before replacing it' using errcode = '40001';
  end if;
  update editorial_control.tasks set state = 'ready', draft_ref = p_draft_ref,
    target_hash = p_target_hash, content_id = p_content_id,
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  perform editorial_control._event(v_task, 'ready', jsonb_build_object('draft_ref', p_draft_ref,
    'target_hash', p_target_hash, 'content_id', p_content_id));
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.begin_publication(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_current_source_hash text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_site editorial_control.sites; v_cadence jsonb;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  select * into v_site from editorial_control.sites where site_key = v_task.site_key for update;
  if not v_site.enabled then raise exception 'Editorial site is paused' using errcode = '55000'; end if;
  if v_task.state not in ('ready', 'publishing', 'database_written', 'deployed') then
    raise exception 'Editorial task is not ready to publish or reconcile' using errcode = '55000';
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
  perform editorial_control._event(v_task, 'publication_claimed', jsonb_build_object('mutation_key', v_task.id));
  return to_jsonb(v_task) || jsonb_build_object('mutation_key', v_task.id);
end;
$$;

create function editorial_control.record_receipt(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_phase text,
  p_idempotency_key text, p_evidence jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_task editorial_control.tasks; v_site editorial_control.sites;
  v_receipt editorial_control.receipts; v_previous_hash text; v_published_at timestamptz;
begin
  if p_phase is null or p_phase not in ('database_written', 'deployed', 'live_verified')
     or p_evidence is null or jsonb_typeof(p_evidence) <> 'object'
     or octet_length(p_evidence::text) > 16384 then
    raise exception 'Valid phase and bounded object evidence are required' using errcode = '22023';
  end if;
  select * into v_task from editorial_control.tasks where id = p_task_id for update;
  if not found then raise exception 'Unknown editorial task' using errcode = 'P0002'; end if;
  if v_task.lease_owner is distinct from p_worker_id or v_task.fencing_token is distinct from p_fence then
    raise exception 'Superseded worker cannot record a receipt' using errcode = '55000';
  end if;
  select * into v_receipt from editorial_control.receipts where task_id = p_task_id and phase = p_phase;
  if found then
    if v_receipt.idempotency_key is distinct from p_idempotency_key or v_receipt.evidence is distinct from p_evidence then
      raise exception 'Receipt retry conflicts with previously confirmed evidence' using errcode = '23505';
    end if;
    -- Harmless acknowledgement after a lost response, including a terminal live receipt.
    return to_jsonb(v_task) || jsonb_build_object('receipt_id', v_receipt.id, 'already_recorded', true);
  end if;
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  select * into v_site from editorial_control.sites where site_key = v_task.site_key for update;
  if v_site.active_publication_task is distinct from p_task_id or v_site.active_publication_fence is distinct from p_fence then
    raise exception 'Worker does not hold this site publication slot' using errcode = '55000';
  end if;
  if (p_phase = 'database_written' and v_task.state <> 'publishing')
     or (p_phase = 'deployed' and v_task.state <> 'database_written')
     or (p_phase = 'live_verified' and v_task.state not in ('database_written', 'deployed')) then
    raise exception 'Editorial receipt would skip or reverse a required state' using errcode = '55000';
  end if;
  if p_evidence ->> 'canonical_url' is distinct from v_task.canonical_url
     or coalesce(p_evidence ->> 'content_id', '') = ''
     or coalesce(p_evidence ->> 'content_hash', '') !~ '^[a-f0-9]{64}$'
     or (v_task.content_id is not null and p_evidence ->> 'content_id' is distinct from v_task.content_id) then
    raise exception 'Evidence must identify the exact target and its content hash' using errcode = '22023';
  end if;
  if p_evidence ->> 'content_hash' is distinct from v_task.target_hash then
    raise exception 'Receipt does not match the immutable reviewed artifact hash' using errcode = '40001';
  end if;
  select evidence ->> 'content_hash' into v_previous_hash from editorial_control.receipts
  where task_id = p_task_id and phase = 'database_written';
  if v_previous_hash is not null and p_evidence ->> 'content_hash' is distinct from v_previous_hash then
    raise exception 'Observed content differs from the written version' using errcode = '40001';
  end if;
  if p_phase = 'deployed' and coalesce(p_evidence ->> 'deployment_ref', '') = '' then
    raise exception 'Deployment receipt needs the actual deployment reference' using errcode = '22023';
  end if;
  if p_phase = 'live_verified' then
    perform editorial_control._validate_live_evidence(p_evidence);
    if v_task.operation = 'create' then
      v_published_at := (p_evidence ->> 'published_at')::timestamptz;
      if v_published_at is null or not isfinite(v_published_at) or v_published_at > clock_timestamp() + interval '1 minute' then
        raise exception 'A new live article needs its real, non-future publication timestamp' using errcode = '22023';
      end if;
      if v_task.publication_started_at is null
         or (v_published_at at time zone 'Europe/Stockholm')::date
           < (v_task.publication_started_at at time zone 'Europe/Stockholm')::date then
        raise exception 'A newly created article cannot use a backdated publication day; adopt verified historical baseline separately' using errcode = '22023';
      end if;
    end if;
  end if;
  insert into editorial_control.receipts
    (site_key, task_id, phase, idempotency_key, worker_id, fencing_token, evidence, published_at)
  values (v_task.site_key, p_task_id, p_phase, p_idempotency_key, p_worker_id, p_fence, p_evidence, v_published_at)
  returning * into v_receipt;
  update editorial_control.tasks set state = p_phase,
    content_id = coalesce(content_id, p_evidence ->> 'content_id'),
    lease_until = case when p_phase = 'live_verified' then null else lease_until end,
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  if p_phase = 'live_verified' then
    update editorial_control.sites set active_publication_task = null,
      active_publication_fence = null, updated_at = clock_timestamp() where site_key = v_task.site_key;
  end if;
  perform editorial_control._event(v_task, p_phase, jsonb_build_object('receipt_id', v_receipt.id));
  return to_jsonb(v_task) || jsonb_build_object('receipt_id', v_receipt.id, 'already_recorded', false);
end;
$$;

create function editorial_control.fail_task(
  p_task_id uuid, p_worker_id text, p_fence bigint, p_error text,
  p_retryable boolean default true, p_retry_after_seconds integer default 60
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_active uuid; v_retry boolean;
begin
  v_task := editorial_control._claimed_task(p_task_id, p_worker_id, p_fence);
  if p_error is null or length(btrim(p_error)) not between 1 and 4000
     or p_retry_after_seconds is null or p_retry_after_seconds not between 0 and 86400 then
    raise exception 'Bounded error and retry delay are required' using errcode = '22023';
  end if;
  select active_publication_task into v_active from editorial_control.sites where site_key = v_task.site_key for update;
  v_retry := coalesce(p_retryable, false) and v_task.attempts < 3;
  update editorial_control.tasks set
    state = case when v_retry then state when id = v_active then 'blocked' else 'failed' end,
    lease_until = null, lease_owner = null, last_error = p_error,
    available_after = clock_timestamp() + make_interval(secs => p_retry_after_seconds),
    updated_at = clock_timestamp() where id = p_task_id returning * into v_task;
  insert into editorial_control.events (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (v_task.site_key, v_task.id, case when v_retry then 'retry_scheduled' else 'stopped' end,
    p_worker_id, p_fence, jsonb_build_object('error', p_error, 'publication_slot_retained', v_active = p_task_id));
  return to_jsonb(v_task);
end;
$$;

-- Explicit operator recovery only. Never call this automatically from a schedule.
-- It reopens a bounded attempt round and invalidates every older worker. It does
-- NOT clear an uncertain publication slot or claim that an external write succeeded.
create function editorial_control.operator_retry_stopped(
  p_task_id uuid, p_operator_id text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_site editorial_control.sites; v_resume text; v_previous_attempts integer;
begin
  if p_operator_id is null or length(btrim(p_operator_id)) not between 1 and 200
     or p_reason is null or length(btrim(p_reason)) not between 10 and 4000 then
    raise exception 'Operator identity and a concrete recovery reason are required' using errcode = '22023';
  end if;
  select * into v_task from editorial_control.tasks where id = p_task_id for update;
  if not found then raise exception 'Unknown editorial task' using errcode = 'P0002'; end if;
  if v_task.state not in ('failed', 'blocked') then
    raise exception 'Only a stopped task can enter explicit operator recovery' using errcode = '55000';
  end if;
  select * into v_site from editorial_control.sites where site_key = v_task.site_key for update;
  if v_task.state = 'blocked' then
    if v_site.active_publication_task is distinct from p_task_id then
      raise exception 'Blocked task has no matching site reservation; inspect before recovery' using errcode = '55000';
    end if;
    if exists (select 1 from editorial_control.receipts where task_id = p_task_id and phase = 'deployed') then
      v_resume := 'deployed';
    elsif exists (select 1 from editorial_control.receipts where task_id = p_task_id and phase = 'database_written') then
      v_resume := 'database_written';
    else v_resume := 'publishing'; end if;
  else
    v_resume := case when v_task.draft_ref is null then 'queued' else 'ready' end;
  end if;
  v_previous_attempts := v_task.attempts;
  update editorial_control.tasks set state = v_resume, attempts = 0,
    fencing_token = fencing_token + 1, lease_owner = null, lease_until = null,
    available_after = clock_timestamp(), updated_at = clock_timestamp()
  where id = p_task_id returning * into v_task;
  if v_site.active_publication_task = p_task_id then
    update editorial_control.sites set active_publication_fence = v_task.fencing_token,
      updated_at = clock_timestamp() where site_key = v_task.site_key;
  end if;
  insert into editorial_control.events (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (v_task.site_key, v_task.id, 'operator_recovery', p_operator_id, v_task.fencing_token,
    jsonb_build_object('reason', p_reason, 'previous_attempts', v_previous_attempts, 'resume_state', v_resume));
  return to_jsonb(v_task);
end;
$$;

-- Safely discard a reviewed artifact only while no publication has ever begun.
-- The replacement must use a new stable task key and pass review again.
create function editorial_control.cancel_unpublished(
  p_task_id uuid, p_operator_id text, p_reason text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks;
begin
  if p_operator_id is null or length(btrim(p_operator_id)) not between 1 and 200
     or p_reason is null or length(btrim(p_reason)) not between 10 and 4000 then
    raise exception 'Operator identity and a concrete cancellation reason are required' using errcode = '22023';
  end if;
  select * into v_task from editorial_control.tasks where id = p_task_id for update;
  if not found then raise exception 'Unknown editorial task' using errcode = 'P0002'; end if;
  if v_task.state not in ('queued', 'drafting', 'ready', 'failed')
     or v_task.publication_started_at is not null
     or exists (select 1 from editorial_control.receipts where task_id = p_task_id)
     or exists (select 1 from editorial_control.sites where active_publication_task = p_task_id) then
    raise exception 'Only a never-published, never-attempted task can be cancelled' using errcode = '55000';
  end if;
  update editorial_control.tasks set state = 'cancelled', fencing_token = fencing_token + 1,
    lease_owner = null, lease_until = null, updated_at = clock_timestamp()
  where id = p_task_id returning * into v_task;
  insert into editorial_control.events (site_key, task_id, event_type, worker_id, fencing_token, details)
  values (v_task.site_key, v_task.id, 'cancelled_before_publication', p_operator_id,
    v_task.fencing_token, jsonb_build_object('reason', p_reason));
  return to_jsonb(v_task);
end;
$$;

-- Import read-only evidence of an already-existing new article before enabling a schedule.
-- This does not claim that the coordinator published it; is_baseline and the event say so.
create function editorial_control.adopt_existing_live(
  p_site_key text, p_task_key text, p_canonical_url text, p_topic_key text,
  p_content_id text, p_content_hash text, p_published_at timestamptz, p_evidence jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_task editorial_control.tasks; v_origin text; v_receipt editorial_control.receipts; v_evidence jsonb;
begin
  select base_url into v_origin from editorial_control.sites where site_key = p_site_key;
  if not found then raise exception 'Unknown editorial site' using errcode = 'P0002'; end if;
  if p_canonical_url is null or left(p_canonical_url, length(v_origin) + 1) <> v_origin || '/'
     or p_canonical_url ~ '[?#[:space:]]'
     or p_content_id is null or length(btrim(p_content_id)) not between 1 and 200
     or p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$'
     or p_published_at is null or not isfinite(p_published_at) or p_published_at > clock_timestamp() + interval '1 minute'
     or p_evidence is null or jsonb_typeof(p_evidence) <> 'object'
     or octet_length(p_evidence::text) > 12000
     or p_evidence ->> 'http_status' is distinct from '200' then
    raise exception 'Baseline needs verified existing article evidence and a real publication date' using errcode = '22023';
  end if;
  perform editorial_control._validate_live_evidence(p_evidence);
  v_evidence := p_evidence || jsonb_build_object('canonical_url', p_canonical_url,
    'content_id', p_content_id, 'content_hash', p_content_hash, 'published_at', p_published_at, 'baseline', true);
  select * into v_task from editorial_control.tasks where site_key = p_site_key and task_key = p_task_key for update;
  if found then
    select * into v_receipt from editorial_control.receipts where task_id = v_task.id and phase = 'live_verified';
    if not v_task.is_baseline or v_task.canonical_url is distinct from p_canonical_url
       or v_task.topic_key is distinct from lower(btrim(p_topic_key)) or v_task.content_id is distinct from p_content_id
       or v_receipt.evidence is distinct from v_evidence then
      raise exception 'Baseline key already identifies different evidence' using errcode = '23505';
    end if;
    return to_jsonb(v_task);
  end if;
  insert into editorial_control.tasks
    (site_key, task_key, operation, canonical_url, topic_key, content_id, target_hash, state, is_baseline)
  values (p_site_key, p_task_key, 'create', p_canonical_url, lower(btrim(p_topic_key)), p_content_id, p_content_hash, 'live_verified', true)
  returning * into v_task;
  insert into editorial_control.receipts
    (site_key, task_id, phase, idempotency_key, worker_id, fencing_token, evidence, published_at)
  values (p_site_key, v_task.id, 'live_verified', 'baseline:' || v_task.id,
    'baseline-import', 0, v_evidence, p_published_at);
  perform editorial_control._event(v_task, 'existing_live_adopted');
  return to_jsonb(v_task);
end;
$$;

create function editorial_control.site_status(
  p_site_key text, p_as_of timestamptz default clock_timestamp()
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_site editorial_control.sites; v_last timestamptz; v_due date; v_counts jsonb;
  v_today date := (p_as_of at time zone 'Europe/Stockholm')::date;
begin
  select * into v_site from editorial_control.sites where site_key = p_site_key;
  if not found then raise exception 'Unknown editorial site' using errcode = 'P0002'; end if;
  select max(r.published_at) into v_last from editorial_control.receipts r
  join editorial_control.tasks t on t.id = r.task_id
  where r.site_key = p_site_key and r.phase = 'live_verified' and t.operation = 'create';
  v_due := coalesce((v_last at time zone 'Europe/Stockholm')::date + v_site.cadence_days, v_site.first_due_date);
  select coalesce(jsonb_object_agg(state, n), '{}'::jsonb) into v_counts
  from (select state, count(*) as n from editorial_control.tasks
    where site_key = p_site_key and not is_baseline group by state) counts;
  return to_jsonb(v_site) || jsonb_build_object(
    'timezone', 'Europe/Stockholm', 'today', v_today,
    'last_new_published_at', v_last, 'next_due_date', v_due,
    'is_due', v_site.enabled and v_due is not null and v_today >= v_due,
    'needs_baseline_or_first_due_date', v_due is null,
    'publication_blocked', v_site.active_publication_task is not null,
    'task_counts', v_counts,
    'expired_leases', (select count(*) from editorial_control.tasks
      where site_key = p_site_key and lease_until <= p_as_of
        and state not in ('live_verified', 'failed', 'blocked', 'cancelled'))
  );
end;
$$;

-- An operator can inspect through a function without receiving direct table write privileges.
create function editorial_control.task_status(p_task_id uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select to_jsonb(t) || jsonb_build_object(
    'receipts', coalesce((select jsonb_agg(to_jsonb(r) order by r.id)
      from editorial_control.receipts r where r.task_id = t.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.id)
      from editorial_control.events e where e.task_id = t.id), '[]'::jsonb)
  ) from editorial_control.tasks t where t.id = p_task_id;
$$;

revoke all on all functions in schema editorial_control from public, anon, authenticated, service_role;
grant usage on schema editorial_control to service_role;
grant execute on function editorial_control.configure_site(text,text,integer,date,boolean) to service_role;
grant execute on function editorial_control.enqueue_task(text,text,text,text,text,text,text) to service_role;
grant execute on function editorial_control.claim_task(text,text,text,integer) to service_role;
grant execute on function editorial_control.renew_task(uuid,text,bigint,integer) to service_role;
grant execute on function editorial_control.mark_ready(uuid,text,bigint,text,text,text) to service_role;
grant execute on function editorial_control.begin_publication(uuid,text,bigint,text) to service_role;
grant execute on function editorial_control.record_receipt(uuid,text,bigint,text,text,jsonb) to service_role;
grant execute on function editorial_control.fail_task(uuid,text,bigint,text,boolean,integer) to service_role;
grant execute on function editorial_control.operator_retry_stopped(uuid,text,text) to service_role;
grant execute on function editorial_control.cancel_unpublished(uuid,text,text) to service_role;
grant execute on function editorial_control.adopt_existing_live(text,text,text,text,text,text,timestamptz,jsonb) to service_role;
grant execute on function editorial_control.site_status(text,timestamptz) to service_role;
grant execute on function editorial_control.task_status(uuid) to service_role;
