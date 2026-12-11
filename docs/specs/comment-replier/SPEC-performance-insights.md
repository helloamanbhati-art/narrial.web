# Spec: `performance-insights`

Shared requirements: [README.md](README.md). Depends on `reply-delivery` and `operator-inbox`.

## Objective

Show whether the system is timely, reliable, safely automated, and useful without retaining unnecessary raw personal data.

## Contract

- MVP operational metrics: received, drafted, review-required, automated, approved, rejected, ignored, sent, failed, and median first-response time.
- Metrics are workspace/account/day scoped and derived from immutable events.
- Definitions and time zone are visible; corrections are recomputable.
- Raw comment text is excluded from metric rows and telemetry.

## Testing

Metric definition fixtures, time-zone boundaries, late events, retries without double counting, tenant isolation, backfill/recomputation.

## Success criteria

Dashboard totals reconcile to audited actions for sampled periods; retries do not inflate sent counts; operators can detect connection and delivery degradation.

## Open questions

Definition of resolution/conversion for MVP; aggregate retention period.
