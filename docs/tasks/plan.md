# Implementation Plan: Narrial Comment Replier

Status: Ready for implementation review
Approved specification: [`../specs/comment-replier/README.md`](../specs/comment-replier/README.md)
Detailed task queue: [`todo.md`](todo.md)

The proposed [Redis rollout](redis/plan.md) covers the current Instagram sales pipeline and its relationship to ADR-002.

## Overview

Build the Instagram-first Comment Replier as a safe multi-tenant product. The MVP connects one Instagram professional account per workspace, ingests text comments, drafts grounded replies from approved knowledge, defaults to human approval, publishes public replies exactly once in effect, and provides an accessible operator inbox with evidence, controls, audit history, and operational metrics.

Public replies ship first. Private replies remain behind a disabled feature flag until Meta review and a separate production launch gate pass.

## Plain-English account connection path

“Connect my real account” is deliberately split into two secure links:

1. The person signs in with Clerk. Narrial maps that Clerk identity to a workspace and role; the browser never chooses its own permissions.
2. The workspace owner starts Instagram connection from Narrial. The API creates a short-lived, single-use OAuth state value and sends the owner through Meta's authorization screen.
3. Meta returns an authorization code to the Narrial API. The API validates the state, exchanges the code server-side, validates Meta's response, and encrypts the resulting credential before storage.
4. Narrial discovers the eligible Instagram professional account, records only the granted permissions/account metadata needed by the product, and shows the connection as healthy or action-required.
5. Narrial subscribes to comment events and also reconciles through the API so missed or repeated webhooks cannot lose or duplicate comments.
6. Incoming comments enter the durable worker path, become reviewable drafts, and remain approval-first. Connecting an account does not enable automatic or private replies.

Implementation follows the dependency-ordered task queue: finish the worker foundation, define and fake the Meta boundary, add signed ingestion, then add real OAuth onboarding. This lets every pre-OAuth behavior be tested without storing or using a real credential.

## Approved defaults

- Node.js/TypeScript API and worker; PostgreSQL; Redis-backed durable queues.
- Existing React/Vite frontend retained and moved into an application workspace.
- One Instagram account exposed per workspace in the initial UI.
- Manually maintained business knowledge.
- Approval-first launch; auto-reply disabled until evaluation and rollout gates pass.
- Ninety-day raw-comment retention target, pending legal review.
- Desktop-first, responsive operator inbox.
- Model provider selected during foundation work by privacy, quality, and cost evaluation.

## Architecture decisions

1. Separate web, API, worker, shared contracts/domain, and provider adapters. Credentials and side effects never enter the browser.
2. Validate every external boundary with runtime schemas; use stable, additive REST contracts and structured errors.
3. Treat webhooks and queues as at-least-once. Persist, deduplicate, then process asynchronously.
4. Persist delivery intent before calling Meta. Public and private replies are separate actions with stable idempotency keys.
5. Treat model output as untrusted structured data. Deterministic policy code—not prompts—authorizes delivery.
6. Require current approved fact citations for factual automatic replies.
7. Deliver approval-first as the first complete product slice. Automation reuses this proven path later.
8. Verify active Meta versions, permissions, and limits from official documentation during implementation.

## Dependency graph

```text
repository + contracts + database
        │
        ├── workspace/RBAC/audit
        │       ├── Instagram connection/webhooks ───────┐
        │       ├── business knowledge ──┐               │
        │       └── reply policy ────────┼── reply engine┤
        │                                │               │
        └── queue/worker foundation ─────┴───────────────┼── delivery
                                                        │
                                                        ├── operator inbox
                                                        └── metrics/operations
```

## Vertical delivery strategy

1. A signed fixture comment becomes a visible inbox item.
2. An owner adds knowledge and receives a cited draft.
3. An operator edits/approves and a fake provider records one public reply.
4. The same path works in a Meta sandbox.
5. Policy simulation and guarded automation reuse the proven path.
6. Metrics, privacy lifecycle, accessibility, and production readiness complete the MVP.

## Phases and checkpoints

### Phase 1: Engineering foundation — Tasks 1–5

Establish the workspace layout, shared contracts/state machines, database constraints, workspace authorization/audit, queues, and test harness.

Checkpoint: domain, migration, tenant-isolation, and queue tests pass; API/worker/web build together; no secrets reach the browser or logs.

### Phase 2: Comment ingestion — Tasks 6–9

Define the Meta adapter, receive signed webhooks, normalize/reconcile comments, and show fixture comments in a read-only authenticated inbox.

Checkpoint: invalid signatures have no effects; batched/repeated/out-of-order events converge to one comment; degraded connections stop safely; a fixture appears in the correct workspace.

### Phase 3: Grounded drafting — Tasks 10–14

Deliver knowledge management, versioned policy, provider-neutral model integration, deterministic validation, and visible draft evidence.

Checkpoint: factual drafts cite current facts; injected/malformed/unsupported inputs fall back safely; simulations have no effects; operators can understand every decision.

### Phase 4: Approval and public delivery — Tasks 15–18

Add editing/approval/rejection, durable public delivery, retry/reconciliation controls, Instagram onboarding, and the Meta sandbox path.

Checkpoint: concurrent/replayed approvals yield one action; unknown outcomes reconcile before retry; pause/disconnect stop sends; full sandbox flow succeeds.

### Phase 5: Controlled automation and operations — Tasks 19–23

Add shadow/guarded automation, metrics/alerts, retention/export/deletion, accessibility/responsive hardening, and disabled private-reply scaffolding.

Checkpoint: automation requires explicit enablement and every gate; metrics reconcile; lifecycle workflows cover all stores; WCAG/width checks pass; private reply remains off.

### Phase 6: Production readiness — Tasks 24–26

Complete security/reliability review, Meta evidence and runbooks, then run an approval-first staged beta.

Checkpoint: load/replay/isolation/security tests pass; dashboards, alerts, kill switch, backup restore, and rollback are exercised; beta is ready for selected workspaces.

## Testing strategy

- Unit: policy tables, state machines, validators, hashing, error/retry mapping.
- Contract: REST schemas, Meta fixtures, model structured output, provider responses.
- Integration: PostgreSQL constraints, authorization, queue claims, encryption, audit.
- End-to-end: fixture and sandbox flows from receipt to approval and delivery.
- Security: forged signatures, replay storms, prompt injection, malicious links, cross-tenant IDs, role violations, payload limits.
- Browser/accessibility: keyboard, focus, announcements, target widths, reduced motion.

## Environments

- Local: provider/model fakes; real delivery off.
- CI: ephemeral PostgreSQL/Redis and deterministic adapters.
- Staging: separate Meta app/test account; feature flags off by default.
- Production: managed stores, encrypted secrets, selected beta workspaces, approval-first only.

## Rollout

1. Internal fixtures.
2. Meta sandbox with mandatory approval.
3. One monitored internal/partner workspace.
4. Small approval-first beta.
5. Auto-reply shadow mode.
6. Selected intents/workspaces after evaluation approval.
7. Private-reply pilot after Meta and launch-gate approval.

## Observability

Measure webhook acknowledgement/signature/deduplication, processing lag, queue depth/age, model latency/failure/cost, review backlog, delivery outcomes/unknowns/rate limits, connection health, and kill-switch state. Logs use correlation IDs and exclude tokens, raw prompts, full comment bodies, and unnecessary PII.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Meta approval delay | High | Public-first scope, sandbox fixtures, flags, dedicated review evidence |
| Duplicate/unknown delivery | High | Durable intent, atomic idempotency, reconciliation, no blind retry |
| Hallucinated facts | High | Approved retrieval, citations, validators, approval-first |
| Cross-tenant leak | Critical | Server-derived tenant context, scoped queries, isolation tests |
| Prompt injection | High | Content treated as data, structured output, no model side effects |
| Provider/model outage | Medium | Queueing, bounded retry, circuit breaker, visible degradation |
| Brand harm | High | Narrow intents, kill switches, shadow mode, review/audit |
| PII over-retention | High | Classification, retention jobs, export/delete, minimized telemetry |

## Decisions deferred to implementation gates

- Exact API framework, ORM, queue library, hosting vendors, and model provider.
- Final retention by jurisdiction and legal review.
- Launch evaluation thresholds.
- Meta login path and active Graph API version for the configured app.

Each decision must be recorded before its dependency or production integration is added. None blocks the first contract/domain tasks.

## Definition of done

All specification success criteria and Tasks 1–26 pass; approval-first public reply works for selected production workspaces; alerts and rollback controls are active; automatic and private delivery stay disabled unless separately approved.
