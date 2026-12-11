import type { AuthenticatedIdentity, WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { InstagramConnectionStore } from './connection-store.js'

export function createInstagramStatusService(authorizer: WorkspaceAuthorizer, store: InstagramConnectionStore) {
  return {
    async get(identity: AuthenticatedIdentity | null, workspaceId: string) {
      const context = await authorizer.authorize(identity, workspaceId, 'CONNECTION_READ')
      return store.get(context.workspaceId)
    },
  }
}

export type InstagramStatusService = ReturnType<typeof createInstagramStatusService>
