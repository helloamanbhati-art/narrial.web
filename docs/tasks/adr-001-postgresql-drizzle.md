# ADR 001: PostgreSQL schema management with Drizzle

Date: 2026-12-08
Status: Accepted

## Decision

Use PostgreSQL as the authoritative store, Drizzle ORM 0.45.4 for typed schema
definitions, `pg` for runtime connections, and Drizzle Kit 0.31.11 for checked-in
SQL migrations.

All tenant-owned rows carry `workspace_id`. Relationships between tenant-owned
records use composite `(workspace_id, id)` foreign keys so a valid record ID from
another workspace cannot be attached accidentally. Provider deduplication and
application idempotency are enforced with database unique constraints.

## Rationale

- The approved plan requires PostgreSQL and reviewable forward migrations.
- Drizzle keeps table/enumeration definitions in strict TypeScript while emitting
  SQL that can be reviewed and applied independently.
- Database constraints provide concurrency-safe invariants for at-least-once
  webhook and worker delivery.
- PGlite applies the checked-in SQL in integration tests when a local PostgreSQL
  service is unavailable; CI and deployed environments use `drizzle-kit migrate`
  with `DATABASE_URL`.

## Consequences

- Schema changes must update the typed schema, generate a migration, and pass the
  empty-database and constraint integration tests.
- `DATABASE_URL` is server-only and must use a `postgres:` or `postgresql:` URL.
- Generated migrations remain committed and must be reviewed, including statement
  ordering when foreign keys depend on constraints introduced in the same change.

## References

- https://orm.drizzle.team/docs/get-started/postgresql-existing
- https://orm.drizzle.team/docs/drizzle-kit-migrate
