# Narrial Comment Replier Task Queue

Specification: [`../specs/comment-replier/README.md`](../specs/comment-replier/README.md)
Plan: [`plan.md`](plan.md)

The [Redis implementation checklist](redis/todo.md) tracks the proposed sales pipeline changes separately from these launch tasks.

## Execution control

This file is the single source of truth for implementation progress. Update it at
the end of every focused work session so the next session can resume without
reconstructing project state from chat history.

**Goal:** Launch a safe, approval-first Instagram Comment Replier that ingests
comments, creates replies grounded in approved business knowledge, lets an
operator review them, and publishes each approved public reply exactly once in
effect.

**Current phase:** Phase 1 — Engineering foundation
**Current task:** Task 6 — Define the Meta adapter and fixtures
**Next action:** Extend the Meta contract fixtures for batched, edited/deleted,
ads-metadata, and malformed webhook events, then record the Instagram Login API
version decision before completing Task 6.
**Last verified:** 2026-12-11 — Task 6 adapter tests (4), full monorepo typecheck,
and full build passed.
**Known non-blocking issue:** The production web build reports a JavaScript
chunk larger than 500 kB; address during frontend performance hardening unless
it begins affecting development or deployment.

### Work-control rules
- Work on the first incomplete task whose dependencies are complete.
- Do not start a dependent task until the current task meets every acceptance
  criterion and verification step.
- Keep automatic replies and private replies disabled until their explicit
  rollout gates are approved.
- After each task, run its focused checks and the relevant workspace checks.
- At each phase checkpoint, run the full test, typecheck, and build commands.
- Update the task checkbox, current task, next action, last verified result, and
  decision log before ending a work session.
- Record blockers and decisions in this file; record architectural rationale in
  `tasks/plan.md` or a dedicated ADR.
- Preserve unrelated user changes and never mark work complete from code review
  alone—verification evidence is required.

### Session handoff

- **Last completed:** Tasks 1–5 — workspace, shared contracts, PostgreSQL schema/migrations, workspace authorization/audit, and queue/worker foundation.
- **In progress:** Task 6 provider-neutral contract, normalized fixtures, and deterministic fake adapter are implemented; webhook fixture breadth and the version ADR remain.
- **Blockers:** None currently recorded.
- **Approval required next:** Foundation checkpoint review after Tasks 4–5.

### Decision and progress log

Add new entries at the top of this list.

- **2026-12-11:** Started Task 6. Added the `@narrial/integrations` workspace,
  a provider-neutral Meta boundary, runtime validation at construction, normalized
  root/reply fixtures, deterministic comment lookup and paginated reconciliation,
  configurable delivery outcomes, and focused tests. Official Meta documentation
  confirms the Instagram Login API uses `graph.instagram.com`, does not require a
  Facebook Page, and uses `instagram_business_basic` plus
  `instagram_business_manage_comments`. Focused tests (4), full typecheck, and
  full build pass. Remaining Task 6 work is broader webhook fixtures and a
  recorded API-version/login-route decision.
- **2026-12-11:** Verified and completed Task 5. Versioned runtime-validated job
  envelopes, stable job-ID deduplication with payload mismatch rejection, bounded
  exponential retries, retained failed jobs/dead-letter inspection, correlation
  IDs, and configuration-safe queue health reporting are implemented. Focused
  contract and worker tests (12), full monorepo typecheck, and full build passed.
  The existing web chunk-size warning remains non-blocking. The worker expects
  the correctly spelled `REDIS_URL` environment variable.
- **2026-12-08:** Completed Task 4. Added an explicit owner/operator/viewer
  capability matrix, validated Clerk subject mapping, server-derived workspace
  context, parameterized PostgreSQL membership lookup with owner precedence,
  fail-closed cross-tenant and insufficient-role handling, and correlated audit
  persistence. Audit metadata uses a safe-field allowlist and redacts secrets and
  personal fields. PostgreSQL-compatible integration tests cover tenant isolation,
  role enforcement, and persisted redacted events. Focused integration tests (14),
  the full test suite, typecheck, and build passed. The existing web chunk-size
  warning and dev-tool audit findings remain unchanged.
- **2026-12-08:** Completed Task 3 with Drizzle ORM 0.45.4 and PostgreSQL. Added
  all MVP entities, optimistic versions, tenant-scoped composite foreign keys,
  deduplication/idempotency constraints, generated forward migrations, validated
  database configuration, and PGlite integration coverage. Focused database
  tests (8), the full test suite, typecheck, and build passed. Local direct
  `drizzle-kit migrate` execution was unavailable because this machine has no
  PostgreSQL server or Docker; the integration suite applied the same SQL files
  from an empty PostgreSQL-compatible database. `npm audit` reports existing
  dev-tool findings (2 high, 6 moderate) in Vite/Vitest/source-map tooling;
  remediation requires coordinated dependency upgrades.
- **2026-12-08:** Confirmed Tasks 1–2 are implemented. All tests, typechecks,
  and builds passed. Task 3 is next. The Tasks 1–2 repository changes remain
  uncommitted and should be checkpointed before database work begins.

Every task is dependency-ordered, independently reviewable, and expected to leave the repository buildable.

## Phase 1: Engineering foundation

## Task 1: Establish the application workspace

**Description:** Separate web, API, worker, and shared-package boundaries while preserving current landing/auth behavior.

**Acceptance criteria:**
- [x] Existing web application runs/builds unchanged from its new location.
- [x] API and worker expose typed health entry points with no external side effects.
- [x] Root scripts run dev, typecheck, test, and build across workspaces.

**Verification:** `npm test`; `npm run typecheck`; `npm run build`

**Dependencies:** None
**Files likely touched:** `package.json`, `apps/web/package.json`, `apps/api/package.json`, `apps/worker/package.json`, workspace config
**Estimated scope:** Medium

## Task 2: Define shared domain contracts

**Description:** Add branded IDs, enums, state unions, API errors, provider/model interfaces, and runtime schemas.

**Acceptance criteria:**
- [x] Contracts cover workspaces, connections, comments, drafts, actions, policy, and delivery.
- [x] All external inputs/outputs have runtime schemas and TypeScript types.
- [x] Invalid transitions and malformed fixtures fail deterministic tests.

**Verification:** `npm test --workspace @narrial/contracts`; `npm test --workspace @narrial/domain`; `npm run typecheck`; `npm run build`

**Dependencies:** Task 1
**Files likely touched:** `packages/contracts/src/index.ts`, `packages/contracts/src/schemas.ts`, `packages/domain/src/states.ts`, focused tests
**Estimated scope:** Medium

## Task 3: Add PostgreSQL schema and migrations

**Description:** Implement tenant keys, approved entities, external-ID uniqueness, versions, and idempotency records.

**Acceptance criteria:**
- [x] Schema represents all MVP entities and relationships.
- [x] Constraints prevent duplicate comments, receipts, and reply actions.
- [x] Forward migration applies cleanly to an empty CI database.

**Verification:** `npm run db:migrate`; `npm run test:integration -- --run database-schema`

**Dependencies:** Task 2
**Files likely touched:** `db/schema.*`, `db/migrations/*`, `packages/config/src/database.ts`, schema tests
**Estimated scope:** Medium

## Task 4: Implement workspace authorization and audit

**Description:** Map Clerk identities to roles, derive workspace context, enforce capabilities, and append audit events.

**Acceptance criteria:**
- [x] Owner/operator/viewer capabilities match the specification.
- [x] Cross-workspace IDs and insufficient roles fail closed.
- [x] Protected mutations create safe, correlated audit events.

**Verification:** `npm run test:integration -- --run workspace-auth audit`; inspect logs/audits for secrets or PII

**Dependencies:** Task 3
**Files likely touched:** `apps/api/src/auth/*`, `packages/domain/src/capabilities.ts`, `apps/api/src/audit/*`, focused tests
**Estimated scope:** Medium

## Task 5: Add queue and worker foundations

**Description:** Add versioned job contracts, atomic claims, bounded retries, dead-letter handling, and correlation IDs.

**Acceptance criteria:**
- [x] Job payloads are runtime-validated and versioned.
- [x] Duplicate job delivery is safe and retry is bounded.
- [x] Health reports queue connectivity without exposing configuration.

**Verification:** `npm run test:integration -- --run queue worker`; `npm run build`

**Dependencies:** Tasks 2–3
**Files likely touched:** `apps/worker/src/index.ts`, `packages/contracts/src/jobs.ts`, `packages/config/src/queue.ts`, focused tests
**Estimated scope:** Medium

## Checkpoint: Foundation

- [x] Tasks 1–5 pass; full tests/build pass.
- [ ] Human reviews dependencies, schema, migration, and secret boundaries.

## Phase 2: Comment ingestion

## Task 6: Define the Meta adapter and fixtures

**Description:** Create a provider interface, official-format fixtures, response schemas, and deterministic fake adapter.

**Acceptance criteria:**
- [ ] Domain code has no direct Graph API dependency.
- [ ] Fixtures cover root/reply comments, batches, edits/deletes, ads metadata, and malformed events.
- [ ] Fake supports health, comment fetch, reconciliation, and public reply outcomes.

**Verification:** `npm test -- --run meta-contracts`; record current Meta API-version decision

**Dependencies:** Task 2
**Files likely touched:** `packages/integrations/src/meta/types.ts`, `packages/integrations/src/meta/fake.ts`, `tests/contract/meta/*`
**Estimated scope:** Medium

## Task 7: Receive and deduplicate signed webhooks

**Description:** Implement Meta challenge/raw-body signature verification, durable receipt, enqueue, and fast acknowledgement.

**Acceptance criteria:**
- [ ] Valid requests are persisted before acknowledgement; no synchronous AI/provider work occurs.
- [ ] Invalid signatures, challenges, or oversized bodies have no effects.
- [ ] Repeated/batched events process idempotently.

**Verification:** `npm run test:integration -- --run meta-webhook`; acknowledgement load check

**Dependencies:** Tasks 3, 5, 6
**Files likely touched:** `apps/api/src/webhooks/meta.ts`, `apps/api/src/webhooks/signature.ts`, `apps/worker/src/jobs/process-webhook.ts`, focused tests
**Estimated scope:** Medium

## Task 8: Normalize and reconcile comments

**Description:** Convert receipts into scoped media/contact/thread/comment records and overlap-safe reconciliation.

**Acceptance criteria:**
- [ ] Root/reply comments map to the correct media, thread, and workspace.
- [ ] Repeat, out-of-order, edited, and deleted events converge safely.
- [ ] Reconciliation cannot duplicate or regress newer state.

**Verification:** `npm run test:integration -- --run comment-normalization reconciliation`

**Dependencies:** Task 7
**Files likely touched:** `apps/worker/src/jobs/normalize-comment.ts`, `packages/domain/src/comments.ts`, `apps/worker/src/jobs/reconcile-comments.ts`, focused tests
**Estimated scope:** Medium

## Task 9: Build the read-only inbox slice

**Description:** Add thread APIs and an authenticated inbox backed by fixture-ingested comments.

**Acceptance criteria:**
- [ ] Correct workspace threads show customer, post, excerpt, age, and state.
- [ ] Filters and cursor pagination remain stable.
- [ ] Loading, empty, degraded, and error states are accessible/responsive.

**Verification:** `npm test -- --run comment-threads inbox`; E2E “received comment appears”; manual target-width check

**Dependencies:** Tasks 4, 8
**Files likely touched:** `apps/api/src/routes/comment-threads.ts`, `apps/web/src/features/inbox/*`, `packages/contracts/src/inbox.ts`, focused tests
**Estimated scope:** Medium

## Checkpoint: Ingestion

- [ ] A signed fixture appears exactly once in the correct workspace.
- [ ] Replay, batch, ordering, and tenant-isolation tests pass; full build passes.

## Phase 3: Grounded drafting

## Task 10: Implement knowledge management

**Description:** Add manual FAQ, policy, business, product, and link facts with lifecycle, version, and freshness.

**Acceptance criteria:**
- [ ] Owners can create, edit, approve, stale, and archive facts.
- [ ] Only current approved facts qualify for automatic grounding.
- [ ] Links use safe schemes and configured allowlists.

**Verification:** `npm run test:integration -- --run knowledge`; `npm test -- --run knowledge-ui`

**Dependencies:** Tasks 3–4
**Files likely touched:** `apps/api/src/routes/knowledge.ts`, `packages/domain/src/knowledge.ts`, `apps/web/src/features/knowledge/*`, focused tests
**Estimated scope:** Medium

## Task 11: Implement reply policy and simulation

**Description:** Add approval mode, allowed intents, thresholds, exclusions, limits, pauses, and no-effect simulation.

**Acceptance criteria:**
- [ ] Default policy is approval-first and automatic delivery is off.
- [ ] Decision table returns stable reason codes with pause precedence.
- [ ] Simulation never creates drafts or delivery actions.

**Verification:** `npm test -- --run reply-policy`; `npm run test:integration -- --run policy-api simulation`

**Dependencies:** Tasks 4, 10
**Files likely touched:** `packages/domain/src/reply-policy.ts`, `apps/api/src/routes/reply-policy.ts`, `apps/web/src/features/policy/*`, focused tests
**Estimated scope:** Medium

## Task 12: Select and integrate the reply model

**Description:** Evaluate privacy/quality/cost, approve a provider, implement structured output, and retain a deterministic fake.

**Acceptance criteria:**
- [ ] Provider/data-handling decision is documented and approved.
- [ ] Requests use tenant-scoped minimal context and bounded time/tokens/cost.
- [ ] Malformed, timeout, and refused outputs become safe typed failures.

**Verification:** `npm test -- --run reply-model`; non-production provider contract test; privacy/log review

**Dependencies:** Tasks 2, 5, 10–11
**Files likely touched:** `packages/integrations/src/model/*`, `apps/worker/src/jobs/generate-draft.ts`, decision record, focused tests
**Estimated scope:** Medium

## Task 13: Build the grounded reply pipeline

**Description:** Retrieve facts, classify intent/risk, generate structured candidates, validate them, and persist drafts.

**Acceptance criteria:**
- [ ] Factual drafts require current approved citations.
- [ ] Complaint, risky, ambiguous, injected, unsupported, and weak outputs require review/no reply.
- [ ] Model, prompt, fact, policy versions and reasons are persisted.

**Verification:** `npm test -- --run reply-engine launch-evaluation`; `npm run test:integration -- --run draft-pipeline`

**Dependencies:** Tasks 8, 10–12
**Files likely touched:** `packages/domain/src/reply-engine.ts`, `packages/domain/src/reply-validators.ts`, `apps/worker/src/jobs/generate-draft.ts`, evaluation tests
**Estimated scope:** Medium

## Task 14: Show draft evidence and decisions

**Description:** Extend thread detail with the draft, citations, confidence/risk, warnings, and reason codes.

**Acceptance criteria:**
- [ ] Operators trace factual claims to exact fact versions.
- [ ] Review/ignore/eligible decisions have clear explanations.
- [ ] Secrets and unsafe model traces are never exposed.

**Verification:** `npm test -- --run thread-detail draft-evidence`; accessibility check

**Dependencies:** Tasks 9, 13
**Files likely touched:** `apps/api/src/routes/comment-threads.ts`, `packages/contracts/src/drafts.ts`, `apps/web/src/features/inbox/thread-detail/*`, focused tests
**Estimated scope:** Medium

## Checkpoint: Grounded drafting

- [ ] Approved knowledge produces a cited draft.
- [ ] Adversarial/unsupported fixtures are never automatically eligible; full build passes.

## Phase 4: Approval and public delivery

## Task 15: Implement editing, approval, and rejection

**Description:** Add optimistic editing and explicit approve/reject endpoints and controls with audit.

**Acceptance criteria:**
- [ ] Operators edit, approve, or reject a current draft.
- [ ] Stale versions return `409` without losing newer work.
- [ ] Repeated approvals create one durable action and one logical audit result.

**Verification:** `npm run test:integration -- --run draft-actions idempotency`; E2E operator approval

**Dependencies:** Tasks 4, 14
**Files likely touched:** `apps/api/src/routes/reply-drafts.ts`, `packages/domain/src/approvals.ts`, `apps/web/src/features/inbox/draft-editor/*`, focused tests
**Estimated scope:** Medium

## Task 16: Implement public reply delivery

**Description:** Atomically claim approved actions, call Meta, persist outcomes, map errors, and reconcile unknowns.

**Acceptance criteria:**
- [ ] Intent exists before provider call and uses a stable idempotency key.
- [ ] Concurrent workers and dead-letter replay cannot create duplicate intended actions.
- [ ] Sent/retryable/permanent/unknown states follow the contract; no blind unknown retry.

**Verification:** `npm run test:integration -- --run public-delivery concurrency crash-recovery`; provider error tests

**Dependencies:** Tasks 5–6, 15
**Files likely touched:** `apps/worker/src/jobs/deliver-public-reply.ts`, `packages/domain/src/delivery.ts`, `packages/integrations/src/meta/client.ts`, focused tests
**Estimated scope:** Medium

## Task 17: Add delivery and thread controls

**Description:** Show delivery history/failures and add safe retry, pause, resolve, and reopen actions.

**Acceptance criteria:**
- [ ] Operators distinguish retryable, permanent, and reconcile-required failures.
- [ ] Thread pause immediately prevents new automatic actions.
- [ ] All controls are authorized and audited.

**Verification:** `npm test -- --run delivery-history thread-controls`; E2E failed-retry flow

**Dependencies:** Task 16
**Files likely touched:** `apps/api/src/routes/reply-actions.ts`, `apps/api/src/routes/thread-controls.ts`, `apps/web/src/features/inbox/delivery-history/*`, focused tests
**Estimated scope:** Medium

## Task 18: Implement Instagram onboarding and sandbox flow

**Description:** Add connection/callback/health/disconnect and a staging real-adapter path.

**Acceptance criteria:**
- [ ] State/PKCE, scopes, subscriptions, encryption, health, and disconnect are server-side.
- [ ] Missing permissions/expiry/reauth states are actionable.
- [ ] A sandbox comment completes approval-first public delivery.

**Verification:** `npm run test:integration -- --run meta-oauth connection-health`; staging smoke test; bundle/log secret inspection

**Dependencies:** Tasks 4, 6–8, 16–17
**Files likely touched:** `apps/api/src/routes/meta-connection.ts`, `packages/integrations/src/meta/oauth.ts`, `apps/web/src/features/connections/*`, focused tests
**Estimated scope:** Medium

## Checkpoint: Approval-first public reply

- [ ] Fixture and Meta sandbox flows pass end-to-end.
- [ ] Replay/concurrency/unknown tests pass; pause/disconnect stop sends.
- [ ] Human approves beta flow before automation.

## Phase 5: Controlled automation and operations

## Task 19: Add guarded auto-reply and shadow mode

**Description:** Reuse delivery for eligible items, initially recording decisions only, with layered kill switches.

**Acceptance criteria:**
- [ ] Automation defaults off and only owners can enable it.
- [ ] Every gate must pass; failures yield visible review/ignore reasons.
- [ ] Shadow decisions compare with human outcomes without sending.

**Verification:** `npm test -- --run auto-reply-gates shadow-mode kill-switch`; approved evaluation report

**Dependencies:** Tasks 11, 13, 16, 18
**Files likely touched:** `packages/domain/src/automation.ts`, `apps/worker/src/jobs/route-draft.ts`, `apps/api/src/routes/automation.ts`, focused tests
**Estimated scope:** Medium

## Task 20: Add metrics, dashboards, and alerts

**Description:** Derive non-PII metrics and expose connection, webhook, queue, model, review, and delivery health.

**Acceptance criteria:**
- [ ] Counts/median response reconcile without retry inflation.
- [ ] Dashboards cover all defined operational signals.
- [ ] Alerts have severity, owner, and runbook link.

**Verification:** `npm run test:integration -- --run metrics late-events retries`; trigger/resolve staging alerts

**Dependencies:** Tasks 8, 13, 16–19
**Files likely touched:** `apps/worker/src/jobs/aggregate-metrics.ts`, `apps/api/src/routes/metrics.ts`, `apps/web/src/features/metrics/*`, monitoring config
**Estimated scope:** Medium

## Task 21: Implement data lifecycle workflows

**Description:** Apply retention and build authorized export/deletion across stores, queues, caches, logs, indexes, and backup expiry.

**Acceptance criteria:**
- [ ] Configurable 90-day default has legal approval before production.
- [ ] Export is rate-limited/audited and excludes secrets.
- [ ] Deletion reports completed and backup-pending work for every store.

**Verification:** `npm run test:integration -- --run retention export deletion`; synthetic staging lifecycle drill

**Dependencies:** Tasks 3–5, 10, 20
**Files likely touched:** `apps/worker/src/jobs/data-lifecycle.ts`, `apps/api/src/routes/data-rights.ts`, `packages/domain/src/retention.ts`, focused tests
**Estimated scope:** Medium

## Task 22: Complete accessibility and responsive hardening

**Description:** Polish core flows for keyboard, screen readers, reduced motion, failures, and target widths.

**Acceptance criteria:**
- [ ] Core workflow meets WCAG 2.2 AA automated/manual checks.
- [ ] Focus and live announcements work across async actions.
- [ ] Core screens work at 320, 768, 1024, and 1440 px.

**Verification:** `npm test -- --run accessibility responsive`; browser audit; keyboard walkthrough

**Dependencies:** Tasks 9–11, 14–15, 17–20
**Files likely touched:** `apps/web/src/styles/*`, shared UI components, accessibility tests, E2E tests
**Estimated scope:** Medium

## Task 23: Scaffold private replies behind a disabled flag

**Description:** Add separate eligibility, action, adapter, and preview without enabling production delivery.

**Acceptance criteria:**
- [ ] One-message/seven-day/permission/rate gates are deterministic.
- [ ] Private approval, idempotency, history, and metrics are separate from public reply.
- [ ] Production cannot enable the flag without the launch approval marker.

**Verification:** `npm test -- --run private-reply-eligibility`; fake/sandbox contract tests; production-config rejection test

**Dependencies:** Tasks 16–20
**Files likely touched:** `packages/domain/src/private-reply.ts`, `packages/integrations/src/meta/private-reply.ts`, `apps/web/src/features/inbox/private-reply-preview.tsx`, focused tests
**Estimated scope:** Medium

## Checkpoint: Operational MVP

- [ ] Shadow report reviewed; automatic/private production delivery remains gated.
- [ ] Metrics, alerts, lifecycle, accessibility, responsive, full tests, and build pass.

## Phase 6: Production readiness

## Task 24: Perform security and reliability review

**Description:** Threat-model and exercise tenant isolation, secrets, webhook resilience, injection, limits, dependencies, backup, and recovery.

**Acceptance criteria:**
- [ ] STRIDE/abuse findings are resolved or explicitly accepted with owners.
- [ ] Replay storm, provider/model outage, queue backlog, and DB recovery are exercised.
- [ ] No unmitigated reachable high/critical dependency issue remains.

**Verification:** security suite/package audit; staging load, backup restore, and failure-injection drills

**Dependencies:** Tasks 1–23
**Files likely touched:** security review, failure tests, infrastructure policies, dependency config
**Estimated scope:** Medium

## Task 25: Prepare Meta evidence and runbooks

**Description:** Document permissions/review evidence plus alert, incident, token-loss, kill-switch, rollback, and support procedures.

**Acceptance criteria:**
- [ ] Meta package matches implemented functionality and requested permissions.
- [ ] Every critical alert has a usable runbook.
- [ ] Kill-switch and rollback exercises are recorded.

**Verification:** independent sandbox/runbook walkthrough; verify evidence has no secrets or customer data

**Dependencies:** Tasks 18, 20–24
**Files likely touched:** `docs/meta-review/*`, `docs/runbooks/*`, launch checklist
**Estimated scope:** Medium

## Task 26: Run staged beta validation

**Description:** Deploy approval-first public replies to selected workspaces, observe SLOs, and decide go/hold/rollback.

**Acceptance criteria:**
- [ ] Production automatic/private delivery remains disabled.
- [ ] Flow, alerts, lifecycle, pause, disconnect, and rollback are verified.
- [ ] Launch decision and known limitations have owners.

**Verification:** production smoke checklist; observation window without duplicate/cross-tenant incidents; product-owner signoff

**Dependencies:** Tasks 24–25
**Files likely touched:** deployment config, release checklist, beta report, known-issues document
**Estimated scope:** Medium

## Checkpoint: Comment Replier MVP complete

- [ ] All specification criteria and Tasks 1–26 pass.
- [ ] Approval-first public reply is ready for selected production workspaces.
- [ ] Automatic and private replies remain gated unless separately approved.
