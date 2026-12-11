import type { WorkspaceRole } from '@narrial/contracts'
import {
  capabilitiesForRole,
  hasCapability,
  type WorkspaceCapability,
} from '@narrial/domain'

export type AuthenticatedIdentity = Readonly<{ clerkUserId: string }>

export type ClerkAuthClaims = Readonly<{ sub?: unknown }>

export type WorkspaceAccessRecord = Readonly<{
  workspaceId: string
  clerkUserId: string
  role: WorkspaceRole
}>

export type WorkspaceContext = Readonly<{
  workspaceId: string
  clerkUserId: string
  role: WorkspaceRole
  capabilities: readonly WorkspaceCapability[]
}>

export interface WorkspaceAccessStore {
  findAccess(workspaceId: string, clerkUserId: string): Promise<WorkspaceAccessRecord | null>
}

export class AuthorizationError extends Error {
  constructor(
    public readonly code: 'UNAUTHENTICATED' | 'WORKSPACE_ACCESS_DENIED' | 'INSUFFICIENT_CAPABILITY',
    public readonly status: 401 | 403 | 404,
    message: string,
  ) {
    super(message)
    this.name = 'AuthorizationError'
  }
}

function isSafeIdentifier(value: string): boolean {
  return value.length > 0 && value.length <= 255 && /^[A-Za-z0-9_-]+$/.test(value)
}

export function identityFromClerkClaims(claims: ClerkAuthClaims | null): AuthenticatedIdentity | null {
  return typeof claims?.sub === 'string' && isSafeIdentifier(claims.sub)
    ? { clerkUserId: claims.sub }
    : null
}

export function createWorkspaceAuthorizer(store: WorkspaceAccessStore) {
  return {
    async authorize(
      identity: AuthenticatedIdentity | null,
      requestedWorkspaceId: string,
      requiredCapability: WorkspaceCapability,
    ): Promise<WorkspaceContext> {
      if (!identity || !isSafeIdentifier(identity.clerkUserId)) {
        throw new AuthorizationError('UNAUTHENTICATED', 401, 'Authentication required')
      }
      if (!isSafeIdentifier(requestedWorkspaceId)) {
        throw new AuthorizationError('WORKSPACE_ACCESS_DENIED', 404, 'Workspace not found')
      }

      const access = await store.findAccess(requestedWorkspaceId, identity.clerkUserId)
      if (!access || access.workspaceId !== requestedWorkspaceId || access.clerkUserId !== identity.clerkUserId) {
        throw new AuthorizationError('WORKSPACE_ACCESS_DENIED', 404, 'Workspace not found')
      }
      if (!hasCapability(access.role, requiredCapability)) {
        throw new AuthorizationError('INSUFFICIENT_CAPABILITY', 403, 'Insufficient workspace permission')
      }

      return {
        workspaceId: access.workspaceId,
        clerkUserId: access.clerkUserId,
        role: access.role,
        capabilities: capabilitiesForRole(access.role),
      }
    },
  }
}

export type WorkspaceAuthorizer = ReturnType<typeof createWorkspaceAuthorizer>
