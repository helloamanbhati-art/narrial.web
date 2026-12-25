import type { AuthenticatedIdentity, WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { InstagramConnectionStore } from './connection-store.js'
import type { InstagramBusinessProfile } from './meta-client.js'
import { decryptAccessToken } from './token-encryption.js'

export class InstagramProfileUnavailableError extends Error {
  readonly code = 'INSTAGRAM_PROFILE_UNAVAILABLE'
  readonly status = 409

  constructor() {
    super('Reconnect Instagram before building the account profile.')
  }
}

export type InstagramProfileSnapshot = Omit<InstagramBusinessProfile, 'recentMedia'> & Readonly<{
  contentSampleSize: number
}>

export function createInstagramStatusService(
  authorizer: WorkspaceAuthorizer,
  store: InstagramConnectionStore,
  tokenEncryptionKey: Uint8Array,
  getProfilePictureUrl: (accountId: string, accessToken: string) => Promise<string | null>,
  getBusinessProfile: (accountId: string, accessToken: string) => Promise<InstagramBusinessProfile> = async () => {
    throw new InstagramProfileUnavailableError()
  },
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

    async profile(identity: AuthenticatedIdentity | null, workspaceId: string) {
      const context = await authorizer.authorize(identity, workspaceId, 'CONNECTION_READ')
      const connection = await store.get(context.workspaceId)
      if (!connection || connection.status.state !== 'ACTIVE' || connection.status.requiresReauthorization || !connection.encryptedToken) {
        throw new InstagramProfileUnavailableError()
      }
      const token = decryptAccessToken(connection.encryptedToken, tokenEncryptionKey)
      const { recentMedia, ...profile } = await getBusinessProfile(connection.status.externalAccountId, token)
      return { ...profile, contentSampleSize: recentMedia.length } satisfies InstagramProfileSnapshot
    },
  }
}

export type InstagramStatusService = ReturnType<typeof createInstagramStatusService>
