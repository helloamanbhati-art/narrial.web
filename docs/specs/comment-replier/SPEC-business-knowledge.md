# Spec: `business-knowledge`

Shared requirements: [README.md](README.md). Depends on `workspace-foundation`.

## Objective

Let owners maintain the approved facts and tone constraints that replies may use, with source, freshness, validity, and tenant isolation.

## Contract

- MVP sources are manually authored FAQ, policy, business detail, product fact, and approved link.
- Facts have lifecycle `DRAFT`, `APPROVED`, `STALE`, `ARCHIVED`; only current approved facts are retrievable for automatic replies.
- Retrieval returns fact IDs and values, never cross-workspace data.
- Updates create versions so old reply decisions remain explainable.

## Testing

Lifecycle transitions, stale/expired exclusion, link validation, search relevance, tenant isolation, version traceability.

## Success criteria

Every factual draft can point to the exact approved fact versions used; stale/archived/other-tenant facts cannot support automatic delivery.

## Open questions

Manual catalogue only vs CSV import; who may approve facts besides owners.
