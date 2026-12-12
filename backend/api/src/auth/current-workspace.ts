import type { WorkspaceRole } from '@narrial/contracts'
import type { AuthenticatedIdentity } from './workspace-auth.js'

export type CurrentWorkspace = Readonly<{
  id: string
  name: string
  role: WorkspaceRole
}>

export interface CurrentWorkspaceStore {
  findForUser(clerkUserId: string): Promise<CurrentWorkspace | null>
  createForUser(clerkUserId: string): Promise<CurrentWorkspace>
}

export function createCurrentWorkspaceService(store: CurrentWorkspaceStore) {
  return {
    async get(identity: AuthenticatedIdentity | null): Promise<CurrentWorkspace | null> {
      if (!identity?.clerkUserId) {
        const error = new Error('Authentication required') as Error & { code: string; status: number }
        error.code = 'UNAUTHENTICATED'
        error.status = 401
        throw error
      }
      return store.findForUser(identity.clerkUserId)
    },
    async bootstrap(identity: AuthenticatedIdentity | null): Promise<CurrentWorkspace> {
      if (!identity?.clerkUserId) {
        const error = new Error('Authentication required') as Error & { code: string; status: number }
        error.code = 'UNAUTHENTICATED'
        error.status = 401
        throw error
      }
      return await store.findForUser(identity.clerkUserId) ?? store.createForUser(identity.clerkUserId)
    },
  }
}

export type CurrentWorkspaceService = ReturnType<typeof createCurrentWorkspaceService>
