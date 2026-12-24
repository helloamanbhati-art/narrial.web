import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { AuthenticatedIdentity, WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { MetaConfig } from './config.js'

export type OauthTransaction = Readonly<{
  id: string
  workspaceId: string
  clerkUserId: string
  stateHash: string
  expiresAt: Date
}>

export interface OauthTransactionStore {
  create(transaction: OauthTransaction): Promise<void>
  consume(stateHash: string): Promise<Readonly<{ id: string; workspaceId: string; clerkUserId: string }> | null>
}

export type InstagramAuthorizationResult = Readonly<{
  authorizationUrl: string
  expiresAt: string
}>

export function createInstagramAuthorizationService(input: Readonly<{
  config: MetaConfig
  authorizer: WorkspaceAuthorizer
  transactionStore: OauthTransactionStore
  now?: () => Date
}>) {
  return {
    async authorize(identity: AuthenticatedIdentity | null, workspaceId: string): Promise<InstagramAuthorizationResult> {
      const context = await input.authorizer.authorize(identity, workspaceId, 'CONNECTION_MANAGE')
      const state = randomBytes(32).toString('base64url')
      const stateHash = createHash('sha256').update(state, 'utf8').digest('hex')
      const now = input.now?.() ?? new Date()
      const expiresAt = new Date(now.getTime() + 10 * 60 * 1000)

      await input.transactionStore.create({
        id: randomUUID(),
        workspaceId: context.workspaceId,
        clerkUserId: context.clerkUserId,
        stateHash,
        expiresAt,
      })

      const url = new URL(input.config.authorizationEndpoint)
      // The Meta configuration sets the consent permissions and assets.
      url.search = ''
      url.searchParams.set('client_id', input.config.appId)
      url.searchParams.set('config_id', input.config.loginConfigId)
      url.searchParams.set('redirect_uri', input.config.redirectUri)
      url.searchParams.set('response_type', 'code')
      url.searchParams.set('override_default_response_type', 'true')
      url.searchParams.set('display', 'popup')
      url.searchParams.set('prompt', 'login')
      url.searchParams.set('state', state)

      return { authorizationUrl: url.toString(), expiresAt: expiresAt.toISOString() }
    },
  }
}

export type InstagramAuthorizationService = ReturnType<typeof createInstagramAuthorizationService>
