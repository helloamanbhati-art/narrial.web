# Optional BullMQ dispatch protocol

[Architecture](plan.md) · [Operations](operations.md) · [Tasks](todo.md)

**Activation condition** — enable only if the SQL-only load test shows
queue pickup is a bottleneck and the dispatch test improves it. Keep
`npm run start:sales-worker` as the only standalone sales entry point.
This design treats BullMQ delivery as at least once.

## Packaging and contracts

Extract reusable BullMQ connection and queue construction from
[redis-queue.ts](../../../backend/worker/src/redis-queue.ts) into
`backend/packages/redis-queue` with an exported `@narrial/redis-queue`
entry point. Keep the original worker adapter and its tests as a compatibility
wrapper. The API Dockerfile currently copies the worker manifest only.
Add the new manifest before `npm ci`, build the shared package after contracts
and before API and worker compilation, and verify the pruned runtime imports it.
Avoid importing source files across workspace roots.

Keep [JobEnvelopeSchema](../../../backend/packages/contracts/src/jobs.ts)
and `narrial-jobs` unchanged. Add a separate strict `SalesDispatchSchema`
in contracts and export it from the package index. Use BullMQ's `prefix`
option with `narrial:<environment>:v1`. Bind each queue to exactly one type.

```ts
type SalesDispatch = Readonly<{
  version: 1
  jobId: string
  correlationId: string
  workspaceId: string
  dispatchId: string
} & (
  | { type: 'PROCESS_INQUIRY'; inquiryId: string }
  | { type: 'DELIVER_REPLY'; actionId: string }
)>
```

| Queue | Job | Example ID pattern | Initial concurrency per process |
| --- | --- | --- | --- |
| `sales-inquiry` | `PROCESS_INQUIRY` | `inq-<inquiryId>-<dispatchId>` | 1 |
| `sales-delivery` | `DELIVER_REPLY` | `send-<actionId>-<dispatchId>` | 2 |

Check UUIDs, exact fields, version, queue, BullMQ name and recomputed job ID
at producer and consumer. Use the dispatch UUID as correlation ID so repeated
enqueue attempts serialize identically. Reject mismatches with a sanitized
nonretryable error. [BullMQ job IDs](https://docs.bullmq.io/guide/jobs/job-ids)
are scoped to one queue. Never infer exclusive processing from a successful
`add` or a `getJob` check. A duplicate ID may already exist. On ambiguous
enqueue retry the same envelope within the lease. SQL decides ownership.

## Transactional outbox using existing work rows

Work is already recorded in the same transaction as the business change.
Use those rows directly. A separate outbox insert at each producer would
require keeping four different paths in sync.

| Source | Eligible when | Producer coverage |
| --- | --- | --- |
| `sales_inquiries` | `state = 'QUEUED'`, no older queued row in that conversation by `(occurred_at,id)` | Webhook and recovered events that still require a decision |
| `reply_actions` | `inquiry_id IS NOT NULL`, `state IN ('PENDING','RETRYABLE_FAILURE')`, `next_attempt_at IS NULL OR next_attempt_at <= now()` | Published chats, comment rules, catalog decisions, merchant approvals, follow-ups and retries |

For both tables add nullable `dispatch_id uuid` and `dispatch_until timestamptz`
with no default, plus a check that both are null or both populated. Keep
business timestamps, attempts and version untouched when reserving. Add partial
indexes on `(workspace_id, created_at, id)` for queued inquiries and
`(workspace_id, coalesce(next_attempt_at, created_at), id)` for eligible action
states with non-null inquiry. Verify plans on realistic data before release.
No current-time expression in a partial index predicate. Follow
[ADR-001](../adr-001-postgresql-drizzle.md), inspect the generated migration
and journal, test both a clean DB and upgrade from `0008`. No backfill.
Purging a row also removes its scheduling metadata.

## Relay and claim protocol

```mermaid
sequenceDiagram
  participant API
  participant DB as PostgreSQL
  participant R as Relay
  participant Q as BullMQ
  participant W as Consumer
  participant M as Meta
  API->>DB: Commit receipt and work
  API-->>R: Optional wake
  R->>DB: Reserve due rows and commit dispatch IDs
  R->>Q: Add ID-only jobs
  Q->>W: Deliver invitation
  W->>DB: Claim specific workspace, target and dispatch
  alt Claim lost, stale, early or cancelled
    W-->>Q: Complete without effects
  else Eligible reply
    DB-->>W: Durable CLAIMED
    W->>DB: Lock and recheck eligibility
    W->>M: Send once if allowed
    W->>DB: Store outcome and any follow-up
    W-->>Q: Complete after commit
  end
```

1. **Route.** Use a shared workspace allowlist in the standalone worker.
   Both recovery modes must be `worker` on API and worker for dispatch.
   Keep ordinary polling for other workspaces. Split the standalone loop into
   independently scheduled relay, SQL fallback and maintenance tasks so a
   long model call cannot block the relay. Give each waiting loop its own
   `QueueWake` and fan out incoming hints. Keep stale-claim recovery every
   minute and retention hourly.
2. **Reserve.** On wake or every 1 s, alternate queues. For each queue select
   up to 16 eligible workspaces in UUID order after a rotating cursor, wrapping
   once. Reserve at most two oldest due rows per workspace per pass. Use a
   short transaction per workspace with `FOR UPDATE SKIP LOCKED`, reapply
   eligibility and `dispatch_until IS NULL OR dispatch_until <= now()`,
   assign a fresh UUID per row and `dispatch_until = now() + interval '30 seconds'`.
   Return the IDs and commit. Never wait on Redis while holding SQL locks.
   Stop filling a queue above 100 waiting plus active jobs per replica as a
   starting budget. Resume below 50. Use one relay replica initially.
3. **Publish.** Enqueue only after reservation commits. Retry transient producer
   errors once with the same ID. On connection failure, stop reserving, open
   the SQL fallback immediately and probe every 5 s with jitter. A crash or
   a successful enqueue followed by Redis loss leaves the SQL row eligible.
4. **Claim.** Add an optional discriminated selector to the two functions in
   [pipeline.ts](../../../backend/api/src/sales/pipeline.ts). Share the SQL
   implementation between targeted and polling paths. Parameterize workspace,
   target and dispatch UUIDs inside the locking query. Targeted calls require
   a live matching lease and recheck all ordinary predicates. Never fall
   through to another row. Missing, locked, stale, terminal or early jobs
   complete with no effect. A future scan covers skipped rows.
5. **Process inquiry.** Keep the existing transaction, conversation ordering,
   supersession, approvals and AI budget checks. Clear the lease pair when
   recording the decision. A rollback leaves the inquiry queued. A model
   request interrupted before commit may incur another model call. Track
   that cost separately from delivery attempts.
6. **Deliver.** The atomic update to `CLAIMED` increments attempts and clears
   both lease columns before the provider call. Keep the second transaction's
   active-claim check, locks, account allowlist, workspace quota, pause,
   automation version, trusted facts, recipient, link and time-window checks.
   Only the existing pipeline can call Meta. A public follow-up becomes due
   only after the private action commits as `SENT` when both are configured.
7. **Reconcile.** Every second run the normal SQL path for unselected
   workspaces and for selected work due for at least 5 s, even with a live
   dispatch lease. Use creation time for inquiries and
   `coalesce(next_attempt_at,created_at)` for actions. Clear lease fields on
   a winning SQL claim or decision. During Redis failure or rollback remove
   the 5 s grace. Alternate fallback workspaces with the same rotation to
   avoid starvation. All paths compete on the same business row. A late
   ticket can never reopen a completed action.

The numeric settings above are starting values for staging. Concurrency is
bounded by available PostgreSQL connections, workspace locks and provider
latency. A single hot workspace may still serialize. Measure lock wait before
increasing concurrency.

## One owner for each retry

| Situation | Required behavior |
| --- | --- |
| Malformed or wrong-queue envelope | Fail without invoking SQL business logic. Count and investigate |
| Transient infrastructure error before claim | At most 3 BullMQ attempts with exponential backoff from 1 s, then record a failed ticket. SQL fallback remains active |
| Claim is lost or a prior attempt committed | Acknowledge the ticket. No additional business attempt |
| Confirmed retryable provider rejection | Persist `RETRYABLE_FAILURE` and SQL `next_attempt_at`. Current delays are 30 and 60 s. Third rejection becomes permanent. Complete this ticket |
| Ambiguous response or crash after claiming | Persist `UNKNOWN` or let existing recovery mark stale claims unknown after 2 minutes. No automatic resend |
| Paused, cancelled, purged or changed rule | Reuse current SQL eligibility and cancellation behavior. Never reconstruct a deleted action |
| Repeated SQL or model exceptions on the same queued inquiry | Back off that target in the fallback scheduler, alert after three failures, quarantine the workspace from dispatch and investigate. Do not tight-loop a failing row |

Use sanitized error codes in BullMQ. For the **new queues only**, start with
`removeOnComplete: { age: 3600, count: 10000 }` and
`removeOnFail: { age: 86400, count: 5000 }`. Export failure counts and reasons
outside Redis. Schedule bounded cleanup during quiet periods because
[automatic removal](https://docs.bullmq.io/guide/queues/auto-removal-of-jobs)
runs as jobs finish. A removed job ID can be reused. The dispatch UUID check
and durable SQL action state remain necessary after cleanup. For recovery,
inspect SQL and allow the relay to issue fresh tickets for eligible work.
Never bulk retry failed sends or reset `UNKNOWN` to pending.
