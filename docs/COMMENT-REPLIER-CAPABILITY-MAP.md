# Capability Map: Narrial Comment Replier

## Product promise traced from the landing page

Narrial should reply instantly to public Instagram comments, recognize buying intent, continue valuable conversations in DMs, answer from real business knowledge, keep a human in control, and report whether conversations are being resolved and converted.

## Assumptions for planning

1. The first production channel is Instagram; WhatsApp and other channels reuse the conversation model later.
2. The first user is an owner or small commerce team managing one or more Instagram Business accounts.
3. MVP supports both approval-first replies and automatic replies for explicitly allowed cases.
4. Narrial never invents prices, stock, delivery promises, policies, or links; uncertain or risky comments are escalated.
5. Public reply and private DM are separate actions with separate permissions, policies, and audit records.
6. The current Vite/React repository is the frontend foundation, but a persistent backend, database, job queue, and secure server-side Meta integration must be added.

## Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `workspace-foundation` | Tenant/workspace model, member roles, authentication boundary, shared conversation and audit primitives | — |
| `instagram-connection` | Connect an Instagram professional account, store server-side credentials, subscribe to comment events, normalize comments, and reconcile missed events | `workspace-foundation` |
| `business-knowledge` | Manage approved FAQs, policies, product facts, links, tone guidance, freshness, and source attribution | `workspace-foundation` |
| `reply-policy` | Configure approval vs auto-reply rules, intent categories, exclusions, rate limits, confidence thresholds, and escalation conditions | `workspace-foundation`, `business-knowledge` |
| `reply-engine` | Classify comments, retrieve grounded facts, generate a public reply and optional DM action, validate the result, and return confidence/reasoning metadata | `instagram-connection`, `business-knowledge`, `reply-policy` |
| `reply-delivery` | Queue, deduplicate, publish, retry, and audit public replies and DM follow-ups through the channel API | `instagram-connection`, `reply-engine` |
| `operator-inbox` | Show comment threads, AI drafts, evidence, statuses, filters, edit/approve/reject/retry controls, and a manual reply composer | `reply-engine`, `reply-delivery` |
| `performance-insights` | Measure reply time, automation rate, escalation rate, failures, DM continuation, resolution, and conversion signals | `reply-delivery`, `operator-inbox` |

## Dependency direction

```text
workspace-foundation
├── instagram-connection ───────────────┐
├── business-knowledge ──┐              │
│                        ├── reply-engine ── reply-delivery ── operator-inbox ── performance-insights
└── reply-policy ────────┘
```

## Recommended build order

1. `workspace-foundation`
2. `instagram-connection` and `business-knowledge`
3. `reply-policy`
4. `reply-engine`
5. `reply-delivery`
6. `operator-inbox`
7. `performance-insights`

## MVP cut line

The first usable release includes all modules through `operator-inbox`, but narrows them as follows:

- Instagram only.
- Text comments and text replies only; preserve links but defer media attachments.
- One approved knowledge collection per workspace.
- Approval-first mode is the default.
- Auto-reply is enabled only for allow-listed intents such as price, location, delivery, COD, product link, colour, and size availability when grounded data is present.
- DM follow-up is generated/published only where Meta permissions and conversation rules permit it.
- Risky, abusive, ambiguous, unsupported, duplicate, deleted, edited, or low-confidence comments go to human review.
- Essential operational counters ship in the inbox; the full `performance-insights` module follows after reliability is proven.

## Explicitly out of MVP

- WhatsApp, Facebook, TikTok, and YouTube ingestion.
- Autonomous catalogue synchronization or live inventory mutation.
- Multi-language generation beyond preserving and detecting the incoming language.
- Sentiment campaigns, outbound broadcasts, CRM automation, and attribution modelling.
- Training models on customer data.

## Review gate

Approve or revise the module boundaries, assumptions, MVP cut line, and build order before module specs and the full task plan are written.
