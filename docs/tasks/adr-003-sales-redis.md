# ADR-003: Redis coordination and BullMQ dispatch for Instagram sales

**Status:** Proposed

**Date:** 2026-12-31

## Decision

Keep signed ingestion, matching, approvals, delivery claims and outcomes in
[PostgreSQL](adr-001-postgresql-drizzle.md). Add Redis incrementally to the API
and sales worker. Use Pub/Sub to wake idle workers, short leases to coordinate
backup Graph reads and a short cache for historical dashboard totals. Enable
each independently. A Redis outage must leave a working SQL path.

If measured backlog warrants separate worker pools, use BullMQ for targeted
inquiry and delivery dispatch. Reuse the existing business rows as a
transactional outbox. The sales worker owns the relay and consumers. Every
consumer must win the same SQL claim as a polling worker before doing work.

This narrows [ADR-002](adr-002-redis-bullmq-queue.md) for the two new sales
queues only. A dispatch ID identifies one invitation to claim a row. SQL owns
business deduplication and retries, so these invitations may expire. The
original `PROCESS_WEBHOOK` queue keeps its existing contract and retention.

## Rationale

The API already commits each receipt with its inquiry and any immediate
automation action. A separate Redis write before commit could expose work that
rolls back. A required write after commit could fail after the receipt has
already prevented redelivery. Scanning committed work covers both cases and
includes manual approvals, delayed sends and private-to-public follow-ups.

PostgreSQL alone remains a good choice for a single embedded runner. A
database notification channel would also wake workers, but would leave
shared recovery pacing and aggregate caching to separate mechanisms. Moving
the entire sales state machine into Redis would duplicate transactional checks
on live workspace settings, conversation state and published versions.

## Consequences

- The first rollout needs no database migration. The optional dispatch phase
  adds nullable scheduling metadata and indexes.
- SQL scans, lock contention and provider latency still matter. More workers
  cannot eliminate the workspace lock or increase the product's send quota.
- A lost notification costs latency. An ambiguous provider response still
  requires review. Operators never replay a send from a Redis record alone.
- The queue service needs its own memory budget, persistence and monitoring.
  Defer this cost until a load test justifies it.

See the [architecture](redis/plan.md), [dispatch protocol](redis/dispatch.md)
and [implementation checklist](redis/todo.md).
