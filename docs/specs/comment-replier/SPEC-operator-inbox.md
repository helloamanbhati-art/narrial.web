# Spec: `operator-inbox`

Shared requirements: [README.md](README.md). Depends on `reply-engine` and `reply-delivery`.

## Objective

Give operators one accessible queue for understanding, editing, approving, rejecting, retrying, pausing, and resolving comment conversations.

## Contract

- Cursor-paginated, filterable thread list with stable status/reason labels.
- Thread detail includes comment/media context, public/private drafts, citations, policy reasons, edits, delivery states, and audit history.
- Editing uses optimistic versioning; stale approvals fail with `409` and refresh guidance.
- Destructive/irreversible actions require explicit confirmation and capability checks.

## Testing

Role/capability UI, filters/pagination, edit conflicts, keyboard/focus flow, screen-reader states, responsive widths, failure/retry/pause scenarios.

## Success criteria

An operator can complete the approval-first flow without leaving the thread; all decisions have visible evidence/reasons; core flow meets WCAG 2.2 AA.

## Open questions

Assignment/mentions in MVP; desktop-first vs equal mobile operator priority.
