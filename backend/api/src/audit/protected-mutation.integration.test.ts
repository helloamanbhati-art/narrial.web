import { describe, expect, it } from 'vitest'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { runAuditedMutation, type AuditEventInput } from './protected-mutation.js'

describe('audited protected mutations', () => {
  it('records a correlated audit event using server-derived actor and workspace context', async () => {
    const events: AuditEventInput[] = []
    const authorizer = createWorkspaceAuthorizer({
      async findAccess() {
        return { workspaceId: 'workspace-a', clerkUserId: 'operator-a', role: 'OPERATOR' }
      },
    })

    const result = await runAuditedMutation({
      authorizer,
      auditStore: { async append(event) { events.push(event) } },
      identity: { clerkUserId: 'operator-a' },
      requestedWorkspaceId: 'workspace-a',
      requiredCapability: 'DRAFT_APPROVE',
      correlationId: 'req_safe-correlation-1',
      action: 'reply_draft.approved',
      target: { type: 'reply_draft', id: 'draft-1' },
      before: { status: 'PENDING_REVIEW', version: 2 },
      mutate: async () => ({ value: 'approved', after: { status: 'APPROVED', version: 3 } }),
    })

    expect(result).toBe('approved')
    expect(events).toEqual([expect.objectContaining({
      workspaceId: 'workspace-a',
      actorClerkUserId: 'operator-a',
      correlationId: 'req_safe-correlation-1',
      action: 'reply_draft.approved',
      targetType: 'reply_draft',
      targetId: 'draft-1',
      beforeMetadata: { status: 'PENDING_REVIEW', version: 2 },
      afterMetadata: { status: 'APPROVED', version: 3 },
    })])
  })

  it('does not mutate or audit when authorization fails', async () => {
    let mutated = false
    const events: AuditEventInput[] = []
    const authorizer = createWorkspaceAuthorizer({
      async findAccess() {
        return { workspaceId: 'workspace-a', clerkUserId: 'viewer-a', role: 'VIEWER' }
      },
    })

    await expect(runAuditedMutation({
      authorizer,
      auditStore: { async append(event) { events.push(event) } },
      identity: { clerkUserId: 'viewer-a' },
      requestedWorkspaceId: 'workspace-a',
      requiredCapability: 'DRAFT_APPROVE',
      correlationId: 'req_2',
      action: 'reply_draft.approved',
      target: { type: 'reply_draft', id: 'draft-1' },
      mutate: async () => { mutated = true; return { value: undefined } },
    })).rejects.toMatchObject({ code: 'INSUFFICIENT_CAPABILITY' })

    expect(mutated).toBe(false)
    expect(events).toEqual([])
  })

  it('redacts secret and personal metadata before appending an audit event', async () => {
    const events: AuditEventInput[] = []
    const authorizer = createWorkspaceAuthorizer({
      async findAccess() {
        return { workspaceId: 'workspace-a', clerkUserId: 'owner-a', role: 'OWNER' }
      },
    })

    await runAuditedMutation({
      authorizer,
      auditStore: { async append(event) { events.push(event) } },
      identity: { clerkUserId: 'owner-a' },
      requestedWorkspaceId: 'workspace-a',
      requiredCapability: 'CONNECTION_MANAGE',
      correlationId: 'req_3',
      action: 'connection.updated',
      target: { type: 'channel_connection', id: 'connection-1' },
      mutate: async () => ({
        value: undefined,
        after: {
          state: 'ACTIVE',
          accessToken: 'meta-secret',
          email: 'owner@example.com',
          contact: 'another@example.com',
          nested: { authorization: 'Bearer secret', version: 4 },
        },
      }),
    })

    expect(events[0]?.afterMetadata).toEqual({
      state: 'ACTIVE',
      accessToken: '[REDACTED]',
      email: '[REDACTED]',
      contact: '[REDACTED]',
      nested: { authorization: '[REDACTED]', version: 4 },
    })
    expect(JSON.stringify(events)).not.toContain('meta-secret')
    expect(JSON.stringify(events)).not.toContain('owner@example.com')
    expect(JSON.stringify(events)).not.toContain('another@example.com')
  })

  it('rejects unsafe correlation and target identifiers', async () => {
    const authorizer = createWorkspaceAuthorizer({
      async findAccess() {
        return { workspaceId: 'workspace-a', clerkUserId: 'owner-a', role: 'OWNER' }
      },
    })

    await expect(runAuditedMutation({
      authorizer,
      auditStore: { async append() {} },
      identity: { clerkUserId: 'owner-a' },
      requestedWorkspaceId: 'workspace-a',
      requiredCapability: 'WORKSPACE_MANAGE',
      correlationId: 'Bearer secret token',
      action: 'workspace.updated',
      target: { type: 'workspace', id: 'workspace-a' },
      mutate: async () => ({ value: undefined }),
    })).rejects.toMatchObject({ code: 'INVALID_AUDIT_CONTEXT' })
  })
})
