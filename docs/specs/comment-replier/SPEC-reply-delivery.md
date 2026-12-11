# Spec: `reply-delivery`

Shared requirements: [README.md](README.md). Depends on `instagram-connection` and `reply-engine`.

## Objective

Publish approved public/private replies exactly once in effect, with durable intent, retries, reconciliation, provider limits, and complete auditability.

## Contract

- One immutable action per comment/action type/text version with a stable idempotency key.
- Delivery workers atomically claim actions; unknown outcomes reconcile before retry.
- Public reply and private reply are separate actions and eligibility checks.
- Permanent vs retryable provider errors are mapped to stable internal codes; provider responses are validated.

## Testing

Concurrent claims, crash-before/after-provider-call, timeout/unknown outcome, rate limit, expired private-reply window, deleted comment, permission loss, dead-letter replay.

## Success criteria

Concurrency and replay tests never create duplicate intended actions; operators can see and safely retry eligible failures; ineligible private replies are never sent.

## Open questions

Provider reconciliation capabilities for each action; dead-letter retention and operator replay policy.
