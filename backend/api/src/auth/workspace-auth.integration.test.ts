import { describe, expect, it } from 'vitest'
import type { WorkspaceRole } from '@narrial/contracts'
import {
  AuthorizationError,
  createWorkspaceAuthorizer,
  identityFromClerkClaims,
  type WorkspaceAccessRecord,
} from './workspace-auth.js'

const records: WorkspaceAccessRecord[] = [
  { workspaceId: 'workspace-a', clerkUserId: 'owner-a', role: 'OWNER' },
  { workspaceId: 'workspace-a', clerkUserId: 'operator-a', role: 'OPERATOR' },
  { workspaceId: 'workspace-a', clerkUserId: 'viewer-a', role: 'VIEWER' },
  { workspaceId: 'workspace-b', clerkUserId: 'owner-b', role: 'OWNER' },
]

function createAuthorizer() {
  return createWorkspaceAuthorizer({
    async findAccess(workspaceId: string, clerkUserId: string) {
      return records.find((record) =>
        record.workspaceId === workspaceId && record.clerkUserId === clerkUserId,
      ) ?? null
    },
  })
}

describe('workspace authorization integration', () => {
  it('maps only a valid Clerk subject into an authenticated identity', () => {
    expect(identityFromClerkClaims({ sub: 'user_2abc' })).toEqual({ clerkUserId: 'user_2abc' })
    expect(identityFromClerkClaims({ sub: 'user with spaces' })).toBeNull()
    expect(identityFromClerkClaims({ sub: { forged: true } })).toBeNull()
    expect(identityFromClerkClaims(null)).toBeNull()
  })

  it.each([
    ['owner-a', 'OWNER'],
    ['operator-a', 'OPERATOR'],
    ['viewer-a', 'VIEWER'],
  ] as const)('derives %s workspace context from stored membership', async (clerkUserId, role) => {
    const context = await createAuthorizer().authorize(
      { clerkUserId },
      'workspace-a',
      'WORKSPACE_READ',
    )

    expect(context.workspaceId).toBe('workspace-a')
    expect(context.clerkUserId).toBe(clerkUserId)
    expect(context.role).toBe(role satisfies WorkspaceRole)
    expect(context.capabilities).toContain('WORKSPACE_READ')
  })

  it('fails closed when an authenticated user supplies another workspace ID', async () => {
    await expect(createAuthorizer().authorize(
      { clerkUserId: 'owner-a' },
      'workspace-b',
      'WORKSPACE_READ',
    )).rejects.toMatchObject({ code: 'WORKSPACE_ACCESS_DENIED', status: 404 })
  })

  it('fails closed when a role lacks the required capability', async () => {
    await expect(createAuthorizer().authorize(
      { clerkUserId: 'viewer-a' },
      'workspace-a',
      'DRAFT_APPROVE',
    )).rejects.toMatchObject({ code: 'INSUFFICIENT_CAPABILITY', status: 403 })
  })

  it('rejects missing identity without consulting client-provided role data', async () => {
    await expect(createAuthorizer().authorize(
      null,
      'workspace-a',
      'WORKSPACE_READ',
    )).rejects.toEqual(expect.any(AuthorizationError))
  })
})
