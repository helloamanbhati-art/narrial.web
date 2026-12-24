# Spec: `instagram-connection`

Shared requirements: [README.md](README.md). Depends on `workspace-foundation`.

## Objective

Securely connect an Instagram professional account, receive and normalize comments, expose connection health, and reconcile gaps without duplicate comments.

## Contract

- Server-side OAuth callback validates state/PKCE and stores only encrypted token material.
- Signed webhook receiver durably records then acknowledges events; processing is asynchronous and idempotent.
- Normalized comment contract preserves external IDs, parent/media/account context, text, author snapshot, and provider timestamps.
- Health reports granted scopes, expiry, subscription state, last event, last reconciliation, and actionable degradation reason.

## Testing

Official webhook fixtures, invalid signatures, batched/retried/out-of-order events, token expiry, permission loss, backfill overlap, disconnect.

## Success criteria

Eligible comments appear once in the correct workspace; invalid webhook requests have no effects; degraded connections are visible and automation stops safely.

## Decisions

- Use Instagram API with Unified Login for new Meta apps.
- Configure profile and media access, comments, messages, and content publishing. Exclude ad permissions and the ad account asset.
- Require exactly one Instagram account per MVP connection.
