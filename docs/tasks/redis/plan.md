# Redis implementation plan for Narrial

**31 December 2026. Coordination implemented behind switches. BullMQ sales dispatch remains proposed.**

Start with **worker notifications** when the API and sales worker run separately.
Then coordinate backup reads if multiple processes poll Instagram. Cache only
historical statistics if repeated requests justify it. Add BullMQ dispatch only
if measurements show that polling and the single sales loop limit throughput.
For one embedded runner with no repeated dashboard reads, take a baseline
first and leave Redis disabled unless it solves a measured problem.

[Decision](../adr-003-sales-redis.md) · [Implementation checklist](todo.md) ·
[Dispatch protocol](dispatch.md) · [Rollout and failure drills](operations.md)

## What runs where

```mermaid
flowchart LR
  M[Instagram] -->|Signed webhook| A[Node API]
  B[Browser] -->|Clerk session| A
  A -->|One transaction per event| P[(PostgreSQL)]
  A -.->|After commit| R[(Redis coordination)]
  R -.->|Wake hint| W[Sales worker]
  A <-->|Historical totals| R
  W <-->|Recovery leases| R
  W <-->|Claim and record outcome| P
  W -->|Eligible replies| M
  P -->|Due rows| D[Optional relay in sales worker]
  D --> Q[(Dedicated BullMQ Redis)]
  Q -->|Target IDs| W
```

The browser continues to use the current API. Only server processes connect
to Redis. The same SQL pipeline serves the embedded runners and the standalone
worker. No new public endpoint, session store or frontend Redis client is needed.

| Current behavior | Change | What stays authoritative |
| --- | --- | --- |
| [Webhook ingestion](../../../backend/api/src/sales/webhook.ts) verifies raw bytes, stores each event and runs published rules | Emit a hint after each successful transaction with new work | Receipt uniqueness, conversation state and matching in SQL |
| [Embedded runners](../../../backend/api/src/index.ts) use separate local wakes. The [sales worker](../../../backend/api/src/sales/worker.ts) waits up to 1 s when idle | Subscribe one standalone wake to both channels | SQL polling continues, including delayed retries |
| [Recovery](../../../backend/api/src/sales/recovery.ts) remembers cooldowns in each process | Coordinate backup reads per connection and channel | Webhooks and outbound sends proceed independently |
| [Dashboard summary](../../../backend/api/src/sales/routes.ts) runs totals alongside readiness and optional automations | Split reusable historical counts from live status | Authorization and current action state stay live |
| [BullMQ adapter](../../../backend/worker/src/redis-queue.ts) exists. Its [entry point](../../../backend/worker/src/index.ts) checks connectivity only | Add separate sales queues inside the existing sales service if justified | [Pipeline](../../../backend/api/src/sales/pipeline.ts) owns effects and retries |

## Module boundaries

Put the phase-one adapters in `backend/api/src/redis/`. Declare `ioredis`
directly in `@narrial/api` and update the lockfile. Instantiate once per process
in `runtime.ts` and `sales/worker.ts`. Inject narrow dependencies into the
existing routes and runners. Keep Redis imports out of the domain and browser.
Export no raw client to the request handlers. Use the disabled implementation
for existing tests and installations.

```ts
type Channel = 'DM' | 'COMMENT'
type Scope = Readonly<{ workspaceId: string; connectionId: string; channel: Channel }>
type PollDecision =
  | { kind: 'acquired'; owner: string }
  | { kind: 'busy' }
  | { kind: 'unavailable' }
type PollOutcome =
  | { kind: 'success'; peakUsage: number }
  | { kind: 'failure'; limited: boolean; retryAfterMs?: number }
type RangeKey = '24h' | '7d' | '30d' | 'all'
type Counts = Readonly<Record<
  'handled' | 'links' | 'commentReplies' | 'directMessages' | 'newContacts' |
  'aiCalls' | 'aiTokens' | 'trackedMessages' | 'clickedMessages' |
  'linkOpens' | 'timeSavedMinutes', number>>
interface Coordination {
  notify(channel: Channel): void
  subscribe(onWake: (channel: Channel) => void): () => void
  acquire(scope: Scope): Promise<PollDecision>
  finish(scope: Scope, owner: string, outcome: PollOutcome): Promise<void>
  counts(workspaceId: string, range: RangeKey, load: () => Promise<Counts>): Promise<Counts>
  close(): Promise<void>
}
```

`notify` is a bounded best-effort publish. Subscription returns an unsubscribe
function synchronously and reconnects in the background. A Redis failure never
rejects the business operation. `counts` must propagate a failed SQL load once.
Handle a failed cache write separately to avoid rerunning the query. Report
errors by operation and category. See [configuration](operations.md).

Use `narrial:<environment>:v1` as prefix `N`. Validate the environment once.
Use internal workspace and connection UUIDs from PostgreSQL. The runner queries
must add `c.workspace_id` beside `c.id`. Never accept a Redis key from a request.

| Resource after `N:` | Data | Lifetime |
| --- | --- | --- |
| `wake` channel | Exactly `DM` or `COMMENT` | No retention |
| `poll:{workspaceId.connectionId.channel}:lease` | Random owner UUID | 30 s maximum per acquisition |
| `poll:{workspaceId.connectionId.channel}:next` | Admission or cooldown marker | 3 s DM, 5 s comment, extended on pressure |
| `poll:{workspaceId.connectionId.channel}:failures` | Consecutive failures | Cooldown plus 10 minutes |
| `summary:workspaceId:range` | Validated `Counts` only | 12–15 s, no sliding expiry |

Braces in poll keys are literal and enclose the same scope for all three keys.
All other placeholders are substituted. No message bodies, prompts, tokens,
names, customer identifiers, provider errors or raw webhook payloads in Redis.

## 1. Wake a worker after commit

1. Preserve `QueueWake.notify()` locally. Compose it with the publisher using
   the existing `QueueSignals` interface. The remote subscriber calls only
   the local wake, never the publisher. The API publishes even with both
   embedded runners disabled.
2. In `storeInstagramEvents` return an internal work channel from the
   transaction for a newly queued inquiry or action. The current boolean also
   counts matched comments. Keep those counts unchanged and separately wake
   for unmatched webhook comments that create catalog work. Ignore echoes,
   duplicate receipts, ignored Graph events and rollbacks. Signal per commit
   even when a later batch item fails. Graph recovery uses the same hook.
3. In `sales/routes.ts` signal after the review command's transaction resolves
   on approval only. Get the channel from the locked inquiry. Do not change
   the HTTP response. The active worker already loops after creating a reply
   or follow-up. Scheduled work remains discoverable by time.
4. Use one publisher and a separate subscriber connection per subscribing
   process. Collapse repeated hints per channel over 25 ms, keep at most
   two pending flags and drop hints when disconnected. No await on the webhook
   response path. On reconnect subscribe again and wake once to rescan.
5. The standalone worker maps both values to its one `QueueWake`. Embedded
   runners keep local wakes and the 1.5 s fallback. Standalone retains its
   1 s fallback. Broadcast only to standalone workers initially. Unknown
   channels and invalid values are ignored and counted.

[Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) can lose
notifications. Only committed SQL work is recoverable. This also preserves
the existing [fast embedded pickup](../../workspace-performance.md).

## 2. Share recovery pacing

Apply to `recoverRecentDms` and `recoverRecentComments` only. Check local
eligibility first, then run two small, bounded [atomic Redis scripts](https://redis.io/docs/latest/develop/programmability/eval-intro/).

- **Acquire.** If either lease or next marker exists, return busy. Otherwise
  set both with their TTLs in one script. One lease covers one account cycle,
  including at most two comment pages. Respect local usage before the next
  page. Stop starting pages if ownership has expired. A slow process can
  overlap after expiry, so SQL receipt deduplication remains necessary.
- **Finish.** Only the current owner may update markers and delete its lease.
  Collect peak usage synchronously in the Meta callbacks and await finish
  after the cycle. On success clear failures. At usage ≥75% extend next by
  30 s, at ≥90% by 120 s. On failure increment failures and use
  `max(retryAfterMs, min(300000, baseMs * 2^(failures - 1)))` with 60 s for
  rate limits and 10 s otherwise. Bound the exponent before computing. Keep
  the longer of the existing remaining time, usage and failure delays.
  A late owner cannot clear a newer cooldown.
- **Outage.** Maintain the existing local `Recovery` and five-minute seen map.
  If Redis is disabled use local pacing. If enabled but unavailable, skip
  this backup read and retry next cycle with jitter. Alert on prolonged gaps
  because recovery only considers recent events. For sustained outages switch
  one recovery process back to local mode. Continue signed ingestion and sends.

This bounds backup traffic. It does not set a Meta send quota. Retain the
existing SQL check of 100 claimed, sent or unknown actions per workspace over
the previous hour and its current failure behavior. A different quota or a
policy to defer over-limit messages needs a separate product decision.

## 3. Cache dashboard history

For `GET /api/workspaces/{workspaceId}/sales/summary` run `METRICS_READ`
authorization on every request before consulting Redis. Normalize range with
`metricCutoff`. Cache only the eleven fields in `Counts`. Split the existing
SQL so that `queueColumns`, `attention` and `missingKnowledge` stay live.
Run those queries, readiness, optional automations and the counts lookup in
parallel. Keep `/queue` uncached. Recompute click rate, formula, range and
the live queue timestamp at assembly. Preserve existing field names and types.

Require exactly the listed finite, nonnegative integer fields on cache read.
Treat malformed, oversized (>2 KiB) or expired data as a miss. Coalesce concurrent
loads per key within a process, clear in-flight entries in `finally` and bound
the map to 256 keys. Set a randomized TTL on successful fill. No global flush.
The cache may lag by one TTL plus query time. Bump the key version if metric
semantics change. Disable on poor hit rate or a slower cold path.

## 4. Dispatch and future features

Use the [dispatch protocol](dispatch.md) only after the [load gate](operations.md).
Keep current runner flags and SQL-only behavior usable throughout migration.

For a future live inbox, send a workspace-scoped invalidation after commit,
recheck membership on the server, and let authenticated clients refetch via
the existing API on reconnect. Keep periodic refresh until loss is tested.
Defer caching AI responses, conversation history, automation eligibility and
webhook deduplication. A stale price, paused rule or skipped receipt can change
a customer-facing decision.
