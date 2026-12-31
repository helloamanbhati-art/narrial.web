# Redis rollout and failure drills

[Architecture](plan.md) · [Dispatch protocol](dispatch.md) · [Tasks](todo.md)

The coordination switches are implemented. Dispatch settings, load targets and deployment drills are proposed. See [deployment instructions](../../../DEPLOYMENT.md) for active configuration.

## Configuration contract

| Variable | Proposed default | Consumer and validation |
| --- | --- | --- |
| `NARRIAL_REDIS_ENV` | Unset | Required for enabled features. Lowercase letters, digits or hyphens, 1–32 characters, unique per environment |
| `REDIS_URL` | Existing server secret | Coordination endpoint required for any enabled wake, recovery or summary feature. Preserve the existing worker probe behavior |
| `NARRIAL_REDIS_WAKE` | `off` | `on` on API and sales worker for remote notifications |
| `NARRIAL_REDIS_RECOVERY` | `off` | `on` on every process doing backup reads for the same accounts |
| `NARRIAL_REDIS_SUMMARY` | `off` | `on` on API only |
| `NARRIAL_SALES_DISPATCH` | `sql` | Standalone worker. `shadow` measures eligible rows without reserving, enqueueing or sending extra requests. `bullmq` activates the allowlist |
| `NARRIAL_DISPATCH_WORKSPACES` | Empty | Comma-separated UUIDs, no wildcard. Empty selects none. Require a nonempty list for `bullmq` |
| `REDIS_QUEUE_URL` | Unset | Dedicated endpoint for `bullmq` only. Must differ from the coordination instance |
| `NARRIAL_DISPATCH_RELAY` | `off` | `on` on one standalone worker in BullMQ mode. Other workers consume and reconcile |

Reject invalid enums and missing required configuration at startup. With all
features disabled, the API and sales worker do not initialize Redis. An
unreachable configured endpoint enters degraded mode. Never print secrets,
raw URLs or exceptions containing connection details. Validate `rediss://`
and certificates in production. Permit `redis://` for isolated local tests.
Keep secrets in backend runtime settings only. Use private networking, separate
environment credentials, and restricted key and Pub/Sub channel permissions.
Test the actual script and queue commands against the deployment ACLs.

## Provisioning and lifecycle

- Place coordination Redis near the API and worker. Use `noeviction` so a
  cache fill cannot evict a lease. All coordination keys expire. Treat memory
  rejection as degraded and disable summary fills first. Size by peak active
  connections × two channels × three keys, plus up to four aggregate entries
  per active workspace. Measure actual bytes and client buffers in staging.
- For dispatch use a separate instance supporting persistent TCP, blocking
  commands and scripts. Require `noeviction`, AOF every second or equivalent
  managed persistence, and tested restart recovery per
  [BullMQ production guidance](https://docs.bullmq.io/guide/going-to-production).
  Size from measured bytes per waiting, completed and failed ticket at the
  configured caps. Include replication, persistence and connection overhead.
  Start below 60% of provisioned memory at test peak.
- For API commands start with a 100 ms command deadline, 1 s connection
  timeout, disabled offline queue and zero per-request retries. Reconnect
  in the background with jitter up to 30 s. After five consecutive errors
  skip commands for 10 s, then allow one probe. Use a separate subscriber.
  Limit the relay producer to 1 s per operation. Give blocking consumers
  `maxRetriesPerRequest: null` and separate connections. Include BullMQ's
  blocking connections in the connection budget. See
  [BullMQ connections](https://docs.bullmq.io/guide/connections).
- Maintain the current public `/health` response. Record internal component
  state as disabled, ready or degraded. On termination stop admission,
  unsubscribe, stop reservations and new claims, drain active handlers and
  close workers, queues, Redis and finally the SQL pool. Configure a shutdown
  grace period above the slowest measured operation. If killed mid-send,
  use stale-claim recovery. Never release a claim by resetting it on shutdown.

## Measure before switching

Run on isolated PostgreSQL and Redis with synthetic workspaces, a fake model
and a recording Meta stub. Never point burst or failure tests at live accounts.
Record the commit, process counts, service sizes, network placement, request
mix and p50/p95/p99 for three runs per mode. Keep data and stub latency fixed.

1. Baseline the existing embedded runner separately from API plus standalone
   SQL worker. Send 100 isolated events with randomized idle arrival times.
   Measure commit-to-first-claim apart from model and provider time.
2. Inject 10,000 comments over 10 minutes for one hot workspace plus one
   event every 5 seconds for each of five quiet workspaces. Replay 10% of
   event IDs. Include private then public replies, review, pause, later
   approval and delayed actions. Record accepted receipts, distinct actions,
   quota failures, queue age, SQL lock waits and duplicate provider calls.
   The current hourly workspace limit prevents 10,000 successful replies.
3. Test summary reads with authorized, unauthorized, repeated and unique
   workspace/range pairs. Compare warm, cold and Redis-down SQL calls and
   latency. Test recovery with two competing processes.
4. Repeat with each feature independently, then combined. Compare SQL-only
   against BullMQ at equal concurrency and connection budgets. Capture peak
   Redis memory, CPU and connections. Include the drills below.

| Proposed release gate | Pass condition |
| --- | --- |
| Correctness, every run | Zero cross-tenant results, lost committed eligible work or duplicate sends per action. Reconcile every fixture against SQL and the provider stub, including terminal and review outcomes |
| Wake | Healthy idle standalone p95 commit-to-claim below 250 ms. With Redis down, an idle worker resumes within two poll periods plus measured SQL time |
| Recovery | One healthy owner per connection/channel cycle, no early read during cooldown, other channels progress |
| Summary | At least 30% fewer historical aggregate queries on representative repeated traffic. Cold p95 regression below 10%. Authorization and current state always fresh |
| Dispatch | At least 20% improvement in quiet-workspace p95 due-to-claim under burst versus baseline, no sustained backlog growth at target steady load, no increase in ambiguous sends |

These thresholds are proposed engineering budgets. Keep any feature that misses
its gate off. Investigate slow SQL, transaction locks and upstream latency before
adding capacity. Do not infer a reply-time guarantee from queue timing.

## Failure drills and monitoring

| Inject | Expected observation |
| --- | --- |
| SQL rollback, invalid signature, duplicate receipt, later batch failure | No wake for rolled-back work. Earlier committed work drains once |
| Kill subscriber or drop a publish | Fallback polling drains work. Reconnection triggers a scan without a publish loop |
| Race two recovery owners, expire A, let B acquire, finish A late | B retains ownership and its longer cooldown. Recovery errors leave webhook processing available |
| Corrupt aggregate JSON, revoke membership, change range or pause a rule | Invalid cache misses, revoked user denied, other keys isolated, live status accurate |
| Kill relay before or after enqueue, restart queue Redis empty, exhaust memory | SQL fallback drains committed rows. Late jobs are harmless |
| Stop consumer after claim, after provider acceptance, or after SQL commit before ACK | Stale claim becomes `UNKNOWN` or committed outcome survives. No second provider call |
| Replay stale ticket after republish, disconnect, expiry or retention purge | No stale send and no deleted data restored |
| Return confirmed rate limits, then timeouts | SQL retry schedule is respected. Ambiguous outcomes are never auto-retried |

Extend `instagram_reply_timing` with due-to-claim measurements for all sales
actions. Count wake publishes, receives and drops, Redis latency and errors,
recovery grants, skips and last successful cycle, cache hits and misses, oldest
due SQL work, SQL fallback claims, tickets by outcome, provider rate limits,
quota failures and unknown sends. Use bounded labels such as service, feature,
channel and result. Omit workspace IDs from metric labels. Use opaque
correlation IDs in restricted logs.

Page on suspected duplicate sends or tenant leaks. Investigate
any unexpected `UNKNOWN` increase, oldest eligible work above 30 s for 5 min,
recovery unavailable for 60 s, missing relay heartbeat for 30 s when enabled,
memory above 75% for 5 min, rejected writes or any queue eviction. Exclude
scheduled future work from backlog. Publish a relay heartbeat every 10 s
through existing service telemetry independent of queue Redis.

## Deployment order and rollback

1. Ship with all features off. Confirm current API and sales-worker behavior.
   Provision coordination Redis and enable wake on the worker before the API.
   Test a restart, then enable recovery on all pollers for the selected service
   and summary on a canary API replica separately.
2. Stop here if the SQL pipeline meets demand. For dispatch, migrate once,
   deploy compatible binaries in SQL mode and run shadow counts. Set
   `NARRIAL_DM_RUNNER=worker` and `NARRIAL_COMMENT_RUNNER=worker` on both
   services with a running standalone worker. Verify one recovery owner.
3. Use one synthetic workspace, then one approved canary workspace with the
   existing send allowlist. Activate consumers and one relay. Observe through
   a peak period and an hourly quota window before expanding. Keep dispatch
   allowlists consistent across worker replicas.
4. To roll back, disable the relay, switch all sales workers to `sql`, drain
   active jobs and stop consumers. SQL ignores outstanding reservations in
   this mode. Reconcile due, claimed and unknown actions before restoring
   prior runner placement. Leave nullable columns in place. Never flush
   shared Redis or bulk replay provider calls.
5. Disable summary or wake independently. To disable distributed recovery,
   first consolidate backup polling to one process per channel, then select
   local mode. Restart with the updated flags. Confirm polling, sends,
   recovery and retention continue.
