# Private editorial coordination database

`editorial-control.sql` adds the private `editorial_control` schema to the existing
Hönsgården database. It coordinates Hönsgården and Odlingsdagboken while their
existing article publishers remain responsible for actual content writes.

Install the SQL through the project's **recorded Drizzle migration** process.
It is a first-install migration, not an idempotent ad-hoc deployment script.
Do not run schema DDL through a query connector that requires recorded migrations.
No additional database project, extension, credentials or paid service is needed.

## Access and boundaries

- The schema is not added to PostgREST's exposed schemas.
- All four tables have RLS enabled, with no public/user policies.
- `anon` and `authenticated` get neither schema access nor function execution.
- `service_role` gets schema usage and specific `SECURITY DEFINER` functions only;
  it receives no direct table/sequence privileges. Internal helpers stay private.
- Functions use an empty `search_path` and explicitly qualified application objects.
- The migration must be owned by the project's trusted migration role. Existing
  Supabase roles `anon`, `authenticated`, and `service_role` must already exist.
- The API is for trusted server/admin orchestration. It is not a browser API.

The SQL coordinates cooperating workers. It cannot revoke an HTTP request already
sent to another database or atomically enforce a compare-and-swap there. Each
destination publisher must enforce its own create idempotency or update version
check. Automatic scheduling should use **create only** until the destination
update adapter compares all relevant metadata atomically.

## Work and publication state

The normal progression is:

`queued → drafting → ready → publishing → database_written → deployed → live_verified`

`deployed` is optional when database-backed content needs no deployment. A receipt
may then move directly from `database_written` to `live_verified`. Search indexing
is a later observation and does not determine whether publication succeeded.

One active task reserves each canonical URL and normalized topic per site. A
completed create continues to own its URL and topic, so another create cannot
duplicate them. Updates can target the existing article. Topic keys represent
reviewed intent clusters; SQL does not infer semantic equivalence between phrases.

Workers have leases of 30–900 seconds (300 by default), with an incrementing
fencing token. Renew before expiry. Every mutation checks worker, token and expiry.
A replacement worker cannot inherit the old worker's authority. Three automatic
claims are allowed per attempt round; renewal does not consume another attempt.

The site has one publication slot. It remains occupied after timeout or a missing
response. A replacement worker may reconcile **the same task**, using the same
immutable artifact and mutation key. Another article cannot publish until the
first one is verified live. This deliberately prevents an uncertain write from
being mistaken for a failed write.

## Callable API

All functions live in `editorial_control` and return JSON except private helpers.

| Function | Arguments |
| --- | --- |
| `configure_site` | `site_key text, base_url text, cadence_days integer = 2, first_due_date date = null, enabled boolean = true` |
| `enqueue_task` | `site_key text, task_key text, operation text, canonical_url text, topic_key text, content_id text = null, source_hash text = null` |
| `claim_task` | `site_key text, worker_id text, task_key text = null, lease_seconds integer = 300` |
| `renew_task` | `task_id uuid, worker_id text, fence bigint, lease_seconds integer = 300` |
| `mark_ready` | `task_id uuid, worker_id text, fence bigint, draft_ref text, target_hash text, content_id text` |
| `begin_publication` | `task_id uuid, worker_id text, fence bigint, current_source_hash text = null` |
| `record_receipt` | `task_id uuid, worker_id text, fence bigint, phase text, idempotency_key text, evidence jsonb` |
| `fail_task` | `task_id uuid, worker_id text, fence bigint, error text, retryable boolean = true, retry_after_seconds integer = 60` |
| `adopt_existing_live` | `site_key text, task_key text, canonical_url text, topic_key text, content_id text, content_hash text, published_at timestamptz, evidence jsonb` |
| `site_status` | `site_key text, as_of timestamptz = clock_timestamp()` |
| `task_status` | `task_id uuid` |
| `operator_retry_stopped` | `task_id uuid, operator_id text, reason text` — explicit recovery only |
| `cancel_unpublished` | `task_id uuid, operator_id text, reason text` — explicit correction only |

`claim_task` returns JSON null when no eligible task is available. `task_status`
includes immutable receipts and ordered events. A reused task key must identify
the same work. Use stable IDs across repeated scheduler invocations.

## Ready artifacts and receipt evidence

Run all source, editorial and factual checks before calling `mark_ready`.
It freezes the exact expected destination content ID, lowercase SHA-256 target
hash and an immutable artifact reference. Accepted reference formats are:

```text
https://github.com/OWNER/REPOSITORY/blob/FULL_40_OR_64_HEX_COMMIT/editorial/queue/article.json
git:FULL_40_OR_64_HEX_COMMIT:editorial/queue/article.json
```

Resolve the pinned commit when publishing or reconciling; do not read a later
branch tip. The target hash must use the same canonical article-content bytes as
the destination verifier. It is not a hash of the full rendered website HTML.
For the current publishers, use the canonical `content_html` bytes and their
deterministically generated destination article ID.

Every receipt requires:

```json
{
  "canonical_url": "https://honsgarden.se/blogg/example",
  "content_id": "THE_EXPECTED_DESTINATION_ARTICLE_ID",
  "content_hash": "64_LOWERCASE_HEX_CHARACTERS"
}
```

The first database receipt must match the frozen target hash and content ID.
Subsequent receipts must refer to the same content. `deployed` also requires the
real `deployment_ref`. A `live_verified` receipt additionally requires:

```json
{
  "http_status": 200,
  "database_verified": true,
  "html_verified": true,
  "browser_verified": true,
  "verification_status": "live_verified",
  "release_id": "ACTUAL_RELEASE_IDENTIFIER",
  "checked_at": "ACTUAL_NON_FUTURE_ISO_TIMESTAMP",
  "published_at": "ACTUAL_ORIGINAL_ARTICLE_PUBLICATION_TIMESTAMP"
}
```

`published_at` is mandatory for creates. A new coordinated create cannot use a
publication day before its first publication attempt in `Europe/Stockholm`.
Historical publications belong in `adopt_existing_live`, which requires the same
completed live-verification flags. These fields are evidence supplied by a trusted
orchestrator, **not an independent cryptographic attestation**. HTTP 200 without
matching database, server HTML and browser checks is insufficient. A bounded full
QA report may be included as `verification_report`.

Receipts are immutable. Retry the same phase with the same idempotency key and
exact evidence object after a lost response. The database acknowledges the
existing receipt without adding another event. Changed evidence fails instead
of overwriting the record. Superseded workers cannot acknowledge or finalize it.

## Cadence and bootstrap

Register the actual origins, keeping the site paused until the baseline is known:

```sql
select editorial_control.configure_site('honsgarden', 'https://honsgarden.se', 2, null, false);
select editorial_control.configure_site('odlingsdagboken', 'https://odlingsdagboken.com', 2, null, false);
```

Verify the latest genuinely new article on each site and adopt its live evidence.
This creates an explicitly marked baseline; it does not claim that the coordinator
published that article. Reuse the saved evidence for an idempotent baseline retry.
For a genuinely new site without an article history, set an explicit first due
date instead. A site with neither baseline nor first due date fails closed.

After verification, enable the site. `site_status` computes the next due calendar
date from the most recent **live-verified create's original `published_at`**, plus
one or two Stockholm calendar days. Updating an old article never resets cadence.
The calculation handles UTC date boundaries and daylight-saving transitions.
`begin_publication` rechecks cadence under the site row lock before a new create
starts; reading a stale `site_status` cannot bypass the check. Resuming the same
already-started publication is allowed so a timeout can be reconciled.

A scheduler should inspect site status first, prioritize an uncertain publication,
and only claim new create work when due. It must not repeatedly spend attempts on
work that is not due. Existing create publishers must preserve historical rows.

## Stop and recovery

Use `fail_task` for a known failure. Errors must be bounded and redact secrets.
A retryable failure keeps its phase and schedules another claim. After the third
claim, work becomes `failed` before publication or `blocked` after publication
began. A crashed third worker is detected when another claim is attempted.

`blocked` retains the publication slot. Investigate the existing destination
record and saved receipts. Then an operator may call `operator_retry_stopped`
with a concrete reason. This invalidates previous fences and opens a new bounded
round, resuming from the last recorded database/deployment phase. It does not
assert success or clear an ambiguous slot. **Never invoke it automatically.**

For a corrected artifact that has never been submitted for publication, use
`cancel_unpublished` with a reason, then enqueue a new stable task key and run
review again. Cancellation is rejected once any publication has begun. No receipt,
published article or audit event is deleted by either recovery function.

## Step 2: review gate, plans and manifests (migration 0007)

`editorial-review-gate.sql` (recorded as `0007_editorial_review_gate`) builds on 0006.
It replaces `claim_task`, `enqueue_task`, `mark_ready`, `begin_publication` and
`task_status` with the same signatures and adds:

| Function | Arguments |
| --- | --- |
| `enqueue_planned_task` | as `enqueue_task`, plus `goal text, priority integer (1 highest – 5), sources jsonb` |
| `set_task_plan` | `task_id, worker_id, fence, goal, priority, sources` — writer only, before submission; old and new values go to events |
| `submit_for_review` | `task_id, worker_id, fence, draft_ref, content_hash, content_id` — releases the claim |
| `claim_for_review` | `site_key, worker_id, task_key = null, lease_seconds = 300` — never returns the author's own version |
| `record_review` | `task_id, worker_id, fence, review_id, verdict, checklist jsonb, findings = null` |
| `work_queue` | `site_key, include_finished = false` — owner, plan, version, stage and next action per task |

Flow: `queued → drafting → (submit) → awaiting review → (approved) ready → publishing → …`.
An approval freezes exactly the reviewed commit, content hash and destination ID as
`ready`. `mark_ready` and a new `begin_publication` both refuse a version without a
matching approval, so text changed after review needs a new review. A writer cannot
take a version waiting for review, and the reviewer must use a different worker ID
and its own claim. The checklist must judge `facts`, `sources`, `search_intent`,
`language`, `internal_links`, `affiliate_links` and `metadata` as `pass`, `fail` or
(affiliate links only) `not_applicable`. An approval has no `fail`; requested changes
need at least one `fail` and written findings. Three review rounds per task (counted
from the latest operator recovery), then the task stops as `failed`.

A clean handoff (submission or recorded review) returns the claim's attempt, so the
three-claim budget still measures failures, not the number of roles.

`begin_publication` stores an immutable `publication_manifests` row: site, operation,
target URL, destination ID, content hash, commit-pinned reference, approving review,
publisher and fence. Triggers stop updates and deletes of manifests, receipts and
recorded reviews.

`claim_task` now takes unfinished publications first (`deployed`, `database_written`,
`publishing`, `ready`), then drafts, then queued work, each by priority and age.

0007 also fixes a race in `enqueue_task`: two identical enqueues at the same moment
could fail on the URL or topic index, because `ON CONFLICT` only covers the task-key
index. A per-key transaction lock now makes the second call return the first task.

The database enforces distinct worker identities, not independent minds. The
orchestrator must run the reviewer as a separate agent without the writer's context.

## Verification

```sh
node --test scripts/sql/editorial-control.test.mjs
```

The PGlite suite applies 0006 and 0007 together and checks that the recorded Drizzle
migrations are byte-identical to the tested SQL.

The tests execute the SQL on the repository's existing `@electric-sql/pglite`
dependency (PostgreSQL WASM), with standard Supabase roles created in the isolated
test database. They cover role access, RLS, reservations, stale leases, fencing,
bounded retries, preserved publication slots, receipt ordering and idempotency,
immutable reviewed artifacts, Stockholm cadence and explicit recovery.

PGlite uses a single connection, so these tests do not claim to demonstrate real
multi-session lock scheduling. `editorial-control.pg.test.mjs` covers that on a real
PostgreSQL server: 20 workers on 5 tasks, 10 reviewers on one version, two articles
racing for one site slot, 25 identical enqueues, repeated receipts, a worker that
disappears mid-claim and a lost publisher whose slot stays held. It runs only against
a local database whose name contains `test`:

```sh
EDITORIAL_CONTROL_TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/editorial_test \
  node --test scripts/sql/editorial-control.pg.test.mjs
```

The `queue-concurrency` job in `editorial-live.yml` runs it on PostgreSQL 16. `FOR UPDATE`, `SKIP LOCKED`, unique constraints and
the site row lock provide the PostgreSQL concurrency rules. After the recorded
migration is applied, verify the installed function signatures and an isolated
claim/renew/rollback smoke test before enabling the recurring writer.
