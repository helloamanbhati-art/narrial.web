import { createHash, randomUUID } from 'node:crypto'
import type { WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { MetaConfig } from './config.js'
import type { InstagramConnectionStore } from './connection-store.js'
import type { OauthTransactionStore } from './instagram-authorization.js'
import type { MetaClient } from './meta-client.js'
import { encryptAccessToken } from './token-encryption.js'

export class InvalidOauthStateError extends Error {
  readonly code = 'INVALID_OAUTH_STATE'
  readonly status = 422
}

export function createInstagramCallbackService(input: Readonly<{
  config: MetaConfig
  authorizer: WorkspaceAuthorizer
  transactionStore: OauthTransactionStore
  connectionStore: InstagramConnectionStore
  metaClient: MetaClient
}>) {
  function destination(result: 'connected' | 'failed', reason?: string, requestId?: string): string {
    const url = new URL('/onboarding', input.config.webAppUrl)
    url.searchParams.set('instagram', result)
    if (reason) url.searchParams.set('reason', reason)
    if (requestId) url.searchParams.set('requestId', requestId)
    return url.toString()
  }

  return {
    failureDestination(reason: string, requestId: string): string {
      return destination('failed', reason, requestId)
    },

    async handle(params: Readonly<{ state: string | null; code: string | null; error: string | null }>): Promise<string> {
      if (!params.state || !/^[A-Za-z0-9_-]{40,128}$/.test(params.state)) throw new InvalidOauthStateError('Instagram connection could not be verified')
      const stateHash = createHash('sha256').update(params.state, 'utf8').digest('hex')
      const transaction = await input.transactionStore.consume(stateHash)
      if (!transaction) throw new InvalidOauthStateError('Instagram connection has expired or was already used')

      if (params.error) {
        return destination('failed', 'access_denied')
      }
      if (!params.code) throw new InvalidOauthStateError('Meta did not return an authorization code')

      await input.authorizer.authorize({ clerkUserId: transaction.clerkUserId }, transaction.workspaceId, 'CONNECTION_MANAGE')
      const account = await input.metaClient.completeAuthorization(params.code)
      const encryptedToken = encryptAccessToken(account.accessToken, input.config.tokenEncryptionKey)
      await input.connectionStore.save({
        authorizationId: transaction.id,
        workspaceId: transaction.workspaceId,
        clerkUserId: transaction.clerkUserId,
        externalAccountId: account.externalAccountId,
        username: account.username,
        grantedScopes: account.grantedScopes,
        expiresAt: account.expiresAt,
        encryptedToken,
        correlationId: randomUUID(),
      })
      return destination('connected')
    },
  }
}

export type InstagramCallbackService = ReturnType<typeof createInstagramCallbackService>
