# Spec: `workspace-foundation`

Shared requirements: [README.md](README.md).

## Objective

Provide tenant isolation, Clerk-to-workspace membership, RBAC, audit primitives, validated configuration, and shared IDs/states used by every other module.

## Contract

- Roles: `OWNER`, `OPERATOR`, `VIEWER` with server-derived capabilities.
- Every tenant query requires an authorized workspace context.
- Owner-only global automation switch, retention, export/delete, membership, and connection controls.
- Append-only audit writer accepts actor, action, target, correlation ID, and safe metadata.

## Testing

Unit capability matrix; integration row-level tenant isolation; API cross-tenant/role abuse cases; audit immutability.

## Success criteria

No workspace resource can be accessed by another workspace; every protected action is authorized and auditable; configuration fails closed when a required secret is missing.

## Open questions

Single-owner vs multiple-owner workspaces; launch retention jurisdiction.
