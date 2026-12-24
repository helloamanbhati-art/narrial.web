import type { AuthenticatedIdentity, WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { InstagramConnectionStore } from './connection-store.js'
import { decryptAccessToken } from './token-encryption.js'

export function createInstagramStatusService(
  authorizer: WorkspaceAuthorizer,
  store: InstagramConnectionStore,
  tokenEncryptionKey: Uint8Array,
  getProfilePictureUrl: (accountId: string, accessToken: string) => Promise<string | null>,
) {
  return {
    async disconnect(identity: AuthenticatedIdentity | null, workspaceId: string, correlationId: string) {
      const context = await authorizer.authorize(identity, workspaceId, 'CONNECTION_MANAGE')
      await store.disconnect({ workspaceId: context.workspaceId, clerkUserId: context.clerkUserId, correlationId })
    },

    async get(identity: AuthenticatedIdentity | null, workspaceId: string) {
      const context = await authorizer.authorize(identity, workspaceId, 'CONNECTION_READ')
      const connection = await store.get(context.workspaceId)
      if (!connection) return null

      const { status, encryptedToken } = connection
      let profilePictureUrl: string | null = null
      if (status.state === 'ACTIVE' && !status.requiresReauthorization && encryptedToken) {
        try {
          const token = decryptAccessToken(encryptedToken, tokenEncryptionKey)
          profilePictureUrl = await getProfilePictureUrl(status.externalAccountId, token)
        } catch {
          // The dashboard can still report connection status if the avatar is unavailable.
        }
      }
      return { ...status, profilePictureUrl }
    },
  }
}

export type InstagramStatusService = ReturnType<typeof createInstagramStatusService>
