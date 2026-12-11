# ADR-002: Redis-backed BullMQ worker queue

**Status:** Accepted
**Date:** 2026-12-09

## Decision

Use Redis through BullMQ as the durable worker queue. Shared job envelopes are
versioned and runtime-validated before enqueue and again before handling.
Stable job IDs provide broker-level deduplication, while correlation IDs travel
inside every envelope for logs and audits.

Jobs use three bounded attempts with exponential backoff by default. Final
failures and completed jobs remain in Redis: failed jobs form the dead-letter
set, and completed job IDs preserve deduplication across delayed redelivery or
operator replay. Lifecycle work may archive and remove these records only after
the longest supported replay window is known.

## Consequences

- Atomic claims and retry scheduling use BullMQ's Redis scripts rather than
  application-level check-then-update logic.
- Reusing a job ID with different content is rejected.
- Queue health returns only connected/degraded state; URLs and errors are never
  included.
- Local unit tests use the same queue contract through a deterministic in-memory
  implementation. Redis-backed integration runs require `REDIS_URL`.
