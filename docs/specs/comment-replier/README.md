# Product Specification: Narrial Comment Replier

Status: Draft for product and technical review
Capability map: [`../../COMMENT-REPLIER-CAPABILITY-MAP.md`](../../COMMENT-REPLIER-CAPABILITY-MAP.md)

## 1. Objective

Build an Instagram-first assistant that receives comments on a connected professional account, understands the customer's request, drafts a grounded public reply, optionally continues an eligible conversation by private reply, and lets a business approve or automate narrowly defined reply categories.

The primary user is an owner or small commerce team. The customer should get a useful, accurate response quickly; the operator should retain control and be able to explain, edit, stop, retry, or audit every automated action.

### Landing-page promise covered

- Reply instantly to every comment.
- Move high-intent customers into DMs.
- Answer with real business knowledge.
- Manage comments and follow-up from one inbox.
- Measure response and resolution performance.

### Product principles

1. Grounded before fluent: no factual claim without an approved source.
2. Safe before automatic: approval-first is the default.
3. One action, one audit trail: every draft, decision, edit, and delivery is recorded.
4. Provider rules are code constraints, not prompt suggestions.
5. A duplicate event must never create a duplicate reply.
6. Operators can pause automation instantly at workspace, account, post, or thread level.

## 2. Users and jobs

### Workspace owner

- Connect an Instagram professional account.
- Add business facts, policies, products, links, and brand voice.
- Choose which intents may be answered automatically.
- Review performance and disconnect/delete data.

### Operator

- Review queued comments and AI evidence.
- Edit, approve, reject, retry, or manually reply.
- Resolve or reopen a conversation.
- Pause automation for a thread or post.

### Customer

- Receive a relevant public response.
- Receive one eligible private follow-up when useful and permitted.
- Never receive repeated, invented, or policy-breaking messages.

## 3. MVP scope

### Included

- Instagram professional accounts only.
- Connect, verify, refresh, disconnect, and health-check an account.
- Receive comment webhooks and backfill/reconcile recent comments.
- Text comments and text replies.
- Intent categories: price, store location, delivery time, COD, product link, colour availability, size availability, generic interest, complaint, abuse/spam, and unknown.
- Approved FAQs, policies, product facts, links, and tone guidance.
- Approval-first and allow-listed auto-reply modes.
- Public reply plus optional eligible private reply.
- Unified comment queue, thread details, evidence panel, draft editor, status history, and manual controls.
- Core counters: received, drafted, approved, automated, escalated, failed, median first-response time.

### Excluded

- WhatsApp, Facebook, TikTok, and YouTube.
- Media replies, voice, product checkout, payments, broadcasts, or CRM workflows.
- Autonomous web crawling or live inventory changes.
- Model training on customer messages.
- Full revenue attribution.

## 4. Functional flow

1. Meta sends a signed comment event.
2. The webhook edge verifies the raw-body signature, persists an immutable receipt, deduplicates it, and acknowledges quickly.
3. A worker normalizes the comment and resolves its workspace/account/media/thread.
4. Policy checks reject self-comments, duplicates, deleted/edited items, disabled automation, blocked users, unsupported content, and excessive frequency.
5. The engine classifies intent and risk, then retrieves tenant-isolated approved facts.
6. If evidence is sufficient, the engine creates a structured draft containing public reply, optional private reply, citations, confidence, and reason codes.
7. Deterministic validators enforce length, prohibited claims, link allowlists, provider eligibility, and policy thresholds.
8. Approval-first items enter the operator queue. Eligible allow-listed items can enter delivery automatically.
9. Delivery uses one durable intent and idempotency key per action, records the provider result, and retries only retryable failures.
10. Operators see the full history and can edit, approve, reject, retry, pause, or resolve.

## 5. State models

### Comment processing

`RECEIVED -> NORMALIZED -> CLASSIFIED -> DRAFTED -> REVIEW_REQUIRED | DELIVERY_QUEUED -> DELIVERED`

Terminal/exception states: `IGNORED`, `REJECTED`, `FAILED`, `CANCELLED`, `STALE`.

### Delivery

`PENDING -> CLAIMED -> SENT | RETRYABLE_FAILURE | PERMANENT_FAILURE | UNKNOWN`

`UNKNOWN` must be reconciled against Meta before another send is attempted.

### Connection

`PENDING -> ACTIVE -> DEGRADED | REAUTH_REQUIRED | DISCONNECTED`.

## 6. Technology and architecture

### Existing, detected

- React 19.2.8, React DOM 19.2.8
- Vite 8.2.2
- TypeScript 7.0.2
- Clerk React 6.14.8
- Vitest 4.1.11

### Proposed additions (require approval before implementation)

- `frontend`: retain the current React/Vite application.
- `backend/api`: Node.js TypeScript REST API and webhook edge.
- `backend/worker`: Node.js TypeScript background processor.
- PostgreSQL: authoritative tenant, conversation, knowledge, policy, delivery, and audit data.
- Redis-backed durable queue: webhook processing, generation, delivery, retry, and reconciliation jobs.
- Object storage only if file-based knowledge is added later; not required for MVP.
- Hosted LLM behind a provider-neutral `ReplyModel` interface; provider chosen before implementation.

The browser never receives Meta access tokens, the Meta app secret, webhook verification secret, database credentials, queue credentials, or LLM credentials.

### Repository structure

```text
frontend/                  React workspace UI
backend/api/               REST API, authz, Meta OAuth callback, webhooks
backend/worker/            asynchronous classification/generation/delivery
backend/packages/contracts/ request, response, event, and enum schemas
backend/packages/domain/    policy and state-machine logic
backend/packages/integrations/ Meta and model adapters
backend/db/                schema and migrations
tests/contract/            API/provider contract tests
tests/e2e/                 browser and worker end-to-end tests
specs/comment-replier/     approved product/module specifications
```

## 7. Data model

All tenant-owned tables include `workspace_id`. External IDs are strings. Times are stored in UTC. Mutable records use optimistic version numbers.

| Entity | Purpose and important fields |
|---|---|
| `workspaces` | name, owner, automation kill switch, retention policy |
| `workspace_members` | Clerk user, role (`OWNER`, `OPERATOR`, `VIEWER`) |
| `channel_connections` | provider, external account IDs, status, encrypted token reference, granted scopes, expiry, last health check |
| `media_items` | external media ID, type, permalink, caption excerpt, published time |
| `contacts` | Instagram-scoped user ID, username snapshot, first/last seen; minimized PII |
| `comment_threads` | media, root comment, contact, state, assignee, automation pause |
| `comments` | external comment ID, parent ID, author, text, provider timestamps, deletion/edit state, raw receipt reference |
| `webhook_receipts` | provider event hash/ID, signature status, received time, processing state, encrypted/raw retention-limited body |
| `knowledge_sources` | type, title, status, version, freshness, owner |
| `knowledge_facts` | source, subject, predicate, value, link, validity window, searchable text |
| `reply_policies` | mode, allowed intents, confidence threshold, exclusions, limits, link allowlist, version |
| `reply_drafts` | comment, model version, prompt/template version, public/private text, confidence, risk, citations, validation result |
| `reply_actions` | action type, final text, actor, approval, idempotency key, provider ID, state, attempts, timestamps |
| `audit_events` | actor, action, target, before/after metadata, correlation ID, timestamp |
| `daily_metrics` | workspace/account/day aggregates; no raw comment body |

Required unique constraints include `(provider, external_comment_id)`, `(workspace_id, idempotency_key)`, and the provider receipt deduplication key.

## 8. API contract

Base path: `/api/v1`. JSON fields use camelCase. Enums use `UPPER_SNAKE_CASE`. List endpoints use cursor pagination. Every error has:

```json
{
  "error": {
    "code": "MACHINE_READABLE_CODE",
    "message": "Safe user-facing message",
    "requestId": "req_...",
    "details": {}
  }
}
```

### Workspace and connection

| Method | Path | Result |
|---|---|---|
| `GET` | `/workspaces/:workspaceId` | Workspace and caller capabilities |
| `PATCH` | `/workspaces/:workspaceId` | Update name or global automation state |
| `POST` | `/workspaces/:workspaceId/channel-connections` | Begin Instagram connection; return provider redirect URL |
| `GET` | `/channel-connections/:connectionId` | Connection status, scopes, expiry, health |
| `POST` | `/channel-connections/:connectionId/refresh` | Re-check token/scopes/subscriptions |
| `DELETE` | `/channel-connections/:connectionId` | Disconnect, revoke when supported, stop jobs |

### Knowledge and policies

| Method | Path | Result |
|---|---|---|
| `GET/POST` | `/workspaces/:workspaceId/knowledge-sources` | List/create sources |
| `PATCH/DELETE` | `/knowledge-sources/:sourceId` | Update/archive a source |
| `POST` | `/knowledge-sources/:sourceId/facts` | Add validated facts |
| `PATCH/DELETE` | `/knowledge-facts/:factId` | Update/archive a fact |
| `GET/PATCH` | `/workspaces/:workspaceId/reply-policy` | Read/update versioned policy |
| `POST` | `/workspaces/:workspaceId/reply-policy/simulations` | Evaluate sample comments without delivery |

### Inbox and actions

| Method | Path | Result |
|---|---|---|
| `GET` | `/workspaces/:workspaceId/comment-threads` | Filtered cursor-paginated queue |
| `GET` | `/comment-threads/:threadId` | Thread, comments, draft, citations, history |
| `POST` | `/comments/:commentId/reply-drafts` | Request/regenerate draft |
| `PATCH` | `/reply-drafts/:draftId` | Edit draft with optimistic version |
| `POST` | `/reply-drafts/:draftId/approvals` | Approve and enqueue selected actions |
| `POST` | `/reply-drafts/:draftId/rejections` | Reject with optional reason |
| `POST` | `/reply-actions/:actionId/retries` | Retry an eligible failed action |
| `POST` | `/comment-threads/:threadId/resolution` | Resolve/reopen thread |
| `POST` | `/comment-threads/:threadId/automation-pause` | Pause/resume thread automation |
| `GET` | `/workspaces/:workspaceId/metrics` | Time-bucketed operational metrics |

State-changing endpoints accept `Idempotency-Key`. Reuse with different payload returns `422`; an in-flight duplicate returns `409`; a completed duplicate replays the stored safe response.

### Provider endpoints

- `GET /webhooks/meta`: subscription challenge verification.
- `POST /webhooks/meta`: raw-body signature verification, durable receipt, fast `200` acknowledgement.
- `GET /oauth/meta/callback`: state/PKCE verification and server-side token exchange.

## 9. Reply engine contract

The model returns structured data only:

```ts
type ReplyDecision = {
  intent: ReplyIntent
  risk: 'LOW' | 'MEDIUM' | 'HIGH'
  publicReply: string | null
  privateReply: string | null
  citedFactIds: string[]
  confidence: number
  reasonCodes: string[]
  requiresHumanReview: boolean
}
```

The model cannot call Meta or the database. Application code retrieves scoped facts, validates IDs, checks provider eligibility, and creates delivery actions.

### Automatic reply requirements

All must be true:

- Workspace, connection, post, and thread automation are enabled.
- Intent is allow-listed.
- Required facts are present, approved, current, and tenant-scoped.
- Confidence meets the configured threshold.
- Risk is `LOW`.
- Comment is not a complaint, abuse case, legal/medical/financial request, personal-data request, or unknown intent.
- Deterministic output validators pass.
- Rate, frequency, deduplication, and provider eligibility checks pass.

Otherwise, the item enters review or is ignored with a reason.

## 10. UX requirements

### Onboarding

1. Create/select workspace.
2. Connect Instagram and display required permissions/status.
3. Add at least one verified business fact.
4. Select tone and preview sample replies.
5. Start in approval-first mode.

### Inbox

- Filters: needs review, auto-replied, failed, ignored, resolved, account, intent, post, date.
- List row: customer, excerpt, post thumbnail, intent, state, age, confidence, assigned operator.
- Thread: source comment context, public/private draft tabs, cited facts, policy decision, validation warnings, delivery history.
- Actions: edit, approve, reject, regenerate, manual reply, retry, pause, resolve.
- Bulk approval is excluded from MVP.

### Settings

- Connection health and reauthorization.
- Knowledge editor with status/freshness.
- Reply policy with simulation before saving.
- Global automation kill switch.
- Audit and data deletion/export entry points.

## 11. Security and privacy

### Trust boundaries

- Browser to API: Clerk authentication plus server-side workspace authorization.
- Meta to webhook: HTTPS, raw-body `X-Hub-Signature-256` verification, replay/deduplication defense.
- API/worker to Meta: encrypted server-side tokens, least privilege, timeouts, validated responses.
- Application to model: tenant-isolated minimal context, no secrets, bounded tokens and rate.
- Model to application: schema-validated untrusted output; no autonomous side effects.
- Queue and database: authenticated private network, encryption, least-privilege service roles.

### Threat controls

- Tenant ID is derived from authorized server context, never trusted from a body alone.
- RBAC on every protected endpoint; owner-only connection, policy, retention, export, and deletion actions.
- Secrets stored in a managed secret store; access tokens encrypted with envelope encryption and never logged.
- Webhook raw bodies are size-limited, retention-limited, and excluded from general telemetry.
- Comment text and knowledge content are treated as prompt-injection-capable data.
- Allowed URL schemes/domains are validated; output is rendered as text, not raw HTML.
- Per-account and per-workspace rate limits plus a global kill switch.
- Immutable security/audit events for connection, policy, approval, automation, delivery, export, and deletion changes.
- Default raw comment retention target: 90 days, configurable before launch after legal review; aggregate metrics may outlive raw text.
- Export/delete workflows must cover primary DB, vector/search index, queues, caches, logs, and backup expiry.

## 12. Meta platform constraints

Implementation must re-verify the active Graph API version at build time; do not hardcode the version from this planning document.

- Instagram comment webhooks require the appropriate reviewed permissions and subscriptions; current official documentation names `instagram_manage_comments`, `pages_manage_metadata`, and either `pages_read_engagement` or `pages_show_list`, with Advanced Access/business verification conditions.
- Meta signs webhook payloads with `X-Hub-Signature-256`; failed deliveries can be retried over roughly 36 hours, so receivers must be idempotent.
- Private reply is a distinct operation, limited to a single message and currently required within seven days of the originating comment.
- Rate limits differ by API; current official documentation lists 750 private replies per hour per Instagram professional account for post/reel comments.

Official sources:

- https://developers.facebook.com/docs/graph-api/webhooks/getting-started
- https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram
- https://developers.facebook.com/docs/graph-api/webhooks/reference/instagram
- https://developers.facebook.com/docs/messenger-platform/send-messages/#private-replies
- https://developers.facebook.com/docs/graph-api/overview/rate-limiting

## 13. Commands

Existing commands:

```powershell
npm run dev
npm test
npm run build
```

Target monorepo commands after foundation work:

```powershell
npm run dev
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run test:e2e
npm run build
npm run db:migrate
```

## 14. Code style

Use strict TypeScript, schema validation at external boundaries, discriminated unions for states, explicit input/output contracts, and dependency-injected provider adapters.

```ts
type DeliveryResult =
  | { type: 'sent'; providerReplyId: string; sentAt: string }
  | { type: 'retryableFailure'; code: string; retryAfterMs?: number }
  | { type: 'permanentFailure'; code: string }
  | { type: 'unknown'; correlationId: string }
```

No non-null assertions for provider payloads, no `any` at boundaries, no model-generated executable code, and no direct provider calls from UI handlers.

## 15. Testing strategy

- Unit: state machines, policy decisions, grounding requirements, validators, idempotency hashing, retry classification.
- Contract: request/response schemas, Meta webhook fixtures, provider error mapping, model structured output.
- Integration: PostgreSQL constraints, tenant isolation, queue retry/deduplication, encryption boundaries, audit creation.
- End-to-end: connect sandbox account, ingest comment, review/edit/approve, publish, failure/retry, pause, disconnect.
- Security: signature failures, cross-tenant IDs, role violations, prompt injection, malicious links, replay storms, oversized payloads.
- UI/accessibility: keyboard flow, focus management, labels, status announcements, responsive layouts, reduced motion.

Release gates: all tests pass; no unmitigated reachable high/critical dependency issue; no duplicate delivery under concurrency tests; cross-tenant tests pass; a provider sandbox smoke test passes.

## 16. Boundaries

### Always

- Validate external input and provider responses.
- Authorize every tenant resource on the server.
- Persist delivery intent before calling Meta.
- Record audit events for irreversible or automated actions.
- Run focused tests, full tests, and build before merge.

### Ask first

- Add or change external providers, model providers, dependencies, database schema, retention, CORS, permissions, or auto-reply categories.
- Enable automatic delivery in production.
- Store new PII categories or send additional data to the model provider.

### Never

- Put secrets or provider tokens in the frontend or repository.
- Trust the model to authorize or execute delivery.
- Auto-reply to unsupported/high-risk categories.
- Retry an unknown delivery outcome without reconciliation.
- Share knowledge or messages across workspaces.

## 17. Success criteria

- A connected eligible Instagram account can ingest new text comments into the correct workspace.
- Duplicate/retried events produce one comment and at most one action of each approved type.
- Approval-first flow supports view evidence, edit, approve/reject, publish, retry, pause, and audit.
- Auto-reply occurs only when every documented gate passes; all other comments are reviewed or ignored with a visible reason.
- Every factual reply cites at least one current approved fact internally.
- No Meta or model secret reaches browser responses, client bundles, or logs.
- Cross-tenant access tests fail closed.
- Operators can stop all new automated delivery immediately.
- The UI works at 320, 768, 1024, and 1440 px and meets WCAG 2.2 AA for the core workflow.
- Operational dashboards reveal webhook lag, generation failures, queue depth, delivery failures, and automation rate.

## 18. Open decisions requiring approval

1. Backend deployment target and managed PostgreSQL/Redis vendors.
2. LLM provider and data-processing/retention terms.
3. Whether MVP launches with public replies only first, then private replies after Meta approval.
4. Exact raw-message retention and supported launch jurisdictions.
5. Whether a workspace may connect multiple Instagram accounts in MVP (schema supports it; UX can initially limit to one).
6. Whether product availability is manually maintained knowledge or integrated with an inventory source after MVP.
