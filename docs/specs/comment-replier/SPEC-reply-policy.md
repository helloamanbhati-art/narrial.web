# Spec: `reply-policy`

Shared requirements: [README.md](README.md). Depends on `workspace-foundation` and `business-knowledge`.

## Objective

Turn business risk tolerance into deterministic gates for ignore, review, and auto-reply decisions.

## Contract

- Default mode is `APPROVAL_FIRST`; `AUTO_REPLY` requires explicit owner activation.
- Versioned settings include allowed intents, confidence threshold, knowledge requirements, excluded terms/users/posts, frequency/rate limits, link allowlist, and public/private action rules.
- Simulation evaluates samples without publishing and returns reason codes.
- Global/account/post/thread pauses override all automatic decisions.

## Testing

Decision tables for every intent/risk/gate combination; boundary confidence; pause precedence; policy version conflicts; simulation side-effect absence.

## Success criteria

Identical inputs and policy version yield the same allow/review/ignore decision; no model output can bypass a policy denial.

## Open questions

Initial confidence threshold selected after evaluation data; whether operators may pause at post level.
