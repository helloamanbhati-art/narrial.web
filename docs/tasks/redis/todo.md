# Narrial Redis implementation checklist

**Status** Wake, recovery and aggregate cache code implemented. Checkboxes track full release criteria including staging drills. BullMQ sales dispatch deferred.
[Architecture](plan.md) · [Dispatch protocol](dispatch.md) · [Release gates](operations.md)

Start with R01–R05a. R06–R07 and R08 are independent once checkpoint B
passes. Treat R09 onward as conditional on measured demand.
Paths below are relative to `backend/api/src/` unless prefixed with `/`
for the repository root. Future filenames are proposals.

## First release — wake standalone workers

- [ ] **R01 · Record the SQL baseline** (S, no dependencies).
  Add `sales/redis-baseline.test.ts` and `/docs/tasks/redis/results.md`.
  Reproduce the two runner modes with fake providers. Record first-claim
  timing, due work, duplicates and quota failures. Verify with the idle
  and burst scenarios in [operations](operations.md).
- [ ] **R02 · Define disabled and enabled adapters** (M, after R01).
  Add `redis/config.ts`, `redis/coordination.ts`, `redis/config.test.ts`
  and proposed keys to `/.env.example`. Validate flag combinations and
  URL handling. Test zero connections when off, secret redaction and
  invalid startup inputs.
- [ ] **R03 · Wire bounded connections** (M, after R02).
  Update `/backend/api/package.json`, `/package-lock.json`, `redis/client.ts`,
  `redis/client.test.ts` and `redis/coordination.ts`. Verify failure
  deadlines, reconnect, shutdown and disabled behavior with fake timers
  and a disconnected endpoint.

**Checkpoint A** — run the API tests and typecheck. Confirm a cold API
and sales worker can start without Redis in the default configuration.

- [ ] **R04 · Send and consume wake hints** (M, after R03).
  Update `redis/wake.ts`, `runtime.ts`, `index.ts`, `sales/worker.ts` and
  `redis/wake.test.ts`. Connect once, fan out locally, coalesce bursts,
  close on shutdown. Verify actual standalone pickup and fallback after
  interrupting the subscriber. Assert no republishing loop.
- [ ] **R05 · Cover every commit path** (M, after R04).
  Update `sales/webhook.ts`, `sales/routes.ts`, `sales/recovery.ts`,
  `runtime.ts` and `sales/sales.acceptance.test.ts`. Separate work hints
  from match counts and inject post-approval notifications. Test partial
  batches, duplicate receipts, recovered comments, unmatched catalog work,
  approvals and rollbacks. Preserve HTTP bodies and signature checks.
- [ ] **R05a · Exercise two processes in CI** (M, after R05).
  Add isolated PostgreSQL and Redis services to `/.github/workflows/ci.yml`
  and `redis/wake.integration.test.ts`. Run migrations against the disposable
  database. Require real service tests in CI and fail if their environment
  is missing. Verify that an interrupted Redis connection leaves ingestion
  and polling functional.

**Checkpoint B** — confirm wake and fallback counters are emitted without
identifiers. Run the full verification commands below, record the wake
gate, then enable wake on a canary only. Stop here for a single low-volume
deployment with no measured need for additional features.

## Shared recovery and historical counts

- [ ] **R06 · Coordinate recovery cycles** (M, after R05a).
  Add `redis/poll.ts`, `redis/poll.integration.test.ts` and update
  `sales/recovery.ts` and `sales/recovery.test.ts`. Verify atomic acquisition
  under races, channel isolation, usage and retry delays, expiry and stale
  owner rejection with two real clients.
- [ ] **R07 · Connect both Graph readers** (M, after R06).
  Update `sales/dm-runner.ts`, `sales/comment-runner.ts`, `runtime.ts`,
  `sales/worker.ts` and `sales/sales.acceptance.test.ts`. Include workspace
  IDs, preserve local mode and gate only backup reads. Verify competing
  instances, two-page comments, Redis outage, webhook delivery and recovery
  after reconnect.
- [ ] **R08 · Cache historical counts** (M, after R05a).
  Update `sales/routes.ts`, `sales/summary.ts`, `redis/counts.ts`,
  `runtime.ts` and `sales/summary.test.ts`. Compare responses on hit, miss,
  corruption, timeout and expired keys. Check all ranges, both include modes,
  permission revocation, tenant isolation and immediate changes to live fields.

**Checkpoint C** — verify cache and recovery alerts, record per-feature latency, query counts and recovery
results. Enable only passing features. If pickup meets demand, retain SQL
dispatch and defer the remaining tasks.

## Conditional release — BullMQ dispatch

- [ ] **R09 · Validate sales envelopes** (M, after checkpoint C).
  In `/backend/packages/contracts/src/` add `sales-dispatch.ts`, export via
  `index.ts` and add `sales-dispatch.test.ts`. Test both job kinds, invalid
  IDs, unexpected fields, queue mismatch and legacy webhook compatibility.
- [ ] **R10 · Package the queue adapter** (M, after R09).
  Add `/backend/packages/redis-queue/` with manifest, build configuration,
  source and tests, then update `/package-lock.json`. Test producer deadlines,
  consumer reconnect and bounded retention against an isolated queue instance.
- [ ] **R11 · Integrate package builds** (M, after R10).
  Update API and worker manifests, legacy `/backend/worker/src/redis-queue.ts`,
  `/backend/api/Dockerfile` and lockfile. Build each workspace from a clean
  install. Confirm the pruned API image loads the package and legacy queue
  tests still pass.

**Checkpoint D** — run contracts and worker tests, build the backend
container and confirm SQL mode still starts without either Redis endpoint.

- [ ] **R12 · Add scheduling metadata** (M, after checkpoint C).
  Update `/backend/packages/database/src/schema.ts`, generated SQL, snapshot,
  journal and migration tests. Review generated SQL with `npm run db:generate`
  on a development database. Verify clean migration, upgrade from 0008,
  constraint enforcement, query plans and compatibility with old inserts.
- [ ] **R13 · Introduce targeted SQL claims** (M, after R09 and R12).
  Update `sales/pipeline.ts` and add `sales/claims.integration.test.ts`.
  Race SQL and targeted consumers against real PostgreSQL. Assert one
  winner, no fall-through, conversation ordering, lease clearing, no early
  retries and no second send after an ambiguous outcome.
- [ ] **R14 · Implement the relay** (M, after R11 and R13).
  Add `sales/relay.ts`, `sales/dispatch-store.ts` and
  `sales/relay.integration.test.ts`. Wire shadow mode in `sales/worker.ts`
  and `redis/config.ts`. Verify read-only shadow mode, due-row
  selection, fair rotation, backpressure, reservation expiry and crashes
  before and after enqueue. Assert zero Redis calls inside SQL transactions.

**Checkpoint E** — migrate staging once, run shadow mode and compare selected
rows to eligible SQL rows. Investigate any mismatches before activation.

- [ ] **R15 · Run consumers and fallback** (M, after R14).
  Update `sales/worker.ts`, `sales/dispatch.ts`, `sales/queue-wake.ts`,
  `redis/config.ts` and `sales/dispatch.integration.test.ts`. Run the failure
  matrix, including purges, paused rules, stalled claims, queue loss and
  private-to-public sequencing. Check independent maintenance and shutdown.
- [ ] **R16 · Validate rollout and instrumentation** (M, after R15).
  Update `sales/telemetry.ts`, `sales/worker.ts`, `sales/pipeline.ts`,
  `/DEPLOYMENT.md` and `/docs/tasks/redis/results.md`. Record resource budgets,
  heartbeat, alert tests and burst results. Rehearse rollback with outstanding
  jobs. Verify unknown actions remain unchanged and no secrets appear in logs.

**Checkpoint F** — compare dispatch and SQL at equal resources. Keep SQL if
the [release gates](operations.md) fail. Otherwise follow the canary sequence,
record the selected settings and update ADR-003 status when adopted.

## Verification commands

Run from the repository root. Use isolated test endpoints and simulated
providers for integration runs. The current PGlite acceptance suite alone
cannot demonstrate multi-process locking or Redis reconnection.

```sh
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
docker build -f backend/api/Dockerfile -t narrial-api-redis-test .
```

For a focused API pass use `npm test --workspace @narrial/api -- sales` or
`npm test --workspace @narrial/api -- redis` once the corresponding tests
exist. Inspect the test counts and ensure required integration suites ran.
