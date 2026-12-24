import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { parseMetaConfig } from './config.js'
import type { InstagramConnectionStore, SaveInstagramConnection } from './connection-store.js'
import { createInstagramCallbackService } from './instagram-callback.js'
import type { OauthTransactionStore } from './instagram-authorization.js'

const workspaceId = '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a'
const config = parseMetaConfig({
  META_APP_ID: '123456789012345',
  META_LOGIN_CONFIG_ID: '987654321098765',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  NARRIAL_WEB_APP_URL: 'https://narrial.in',
})

function setup() {
  const state = 's'.repeat(43)
  const expectedHash = createHash('sha256').update(state).digest('hex')
  const consume = vi.fn(async (hash: string) => hash === expectedHash
    ? { id: '76b1abea-3be6-4866-9406-2b041dc70608', workspaceId, clerkUserId: 'owner' } : null)
  const saved: SaveInstagramConnection[] = []
  const transactionStore: OauthTransactionStore = { async create() {}, consume }
  const connectionStore: InstagramConnectionStore = {
    async save(input) { saved.push(input) },
    async disconnect() {},
    async get() { return null },
  }
  const service = createInstagramCallbackService({
    config,
    transactionStore,
    connectionStore,
    authorizer: createWorkspaceAuthorizer({
      async findAccess(requestedWorkspaceId, clerkUserId) {
        return requestedWorkspaceId === workspaceId && clerkUserId === 'owner'
          ? { workspaceId, clerkUserId, role: 'OWNER' } : null
      },
    }),
    metaClient: {
      async completeAuthorization() {
        return {
          externalAccountId: 'ig-123', username: 'narrial_store', accountType: 'BUSINESS',
          grantedScopes: ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages'],
          accessToken: 'plaintext-token', expiresAt: new Date('2027-01-10T00:00:00.000Z'),
        }
      },
    },
  })
  return { state, service, consume, saved }
}

describe('Instagram OAuth callback', () => {
  it('consumes state, encrypts the token, stores the connection, and returns a safe redirect', async () => {
    const { state, service, consume, saved } = setup()
    const redirect = await service.handle({ state, code: 'valid-code', error: null })
    expect(redirect).toBe('https://narrial.in/onboarding?instagram=connected')
    expect(consume).toHaveBeenCalledOnce()
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ workspaceId, externalAccountId: 'ig-123', username: 'narrial_store' })
    expect(saved[0].encryptedToken.ciphertext).not.toContain('plaintext-token')
    expect(JSON.stringify(saved[0])).not.toContain('plaintext-token')
  })

  it('rejects missing, unknown, and replayed state before calling Meta', async () => {
    const { service } = setup()
    await expect(service.handle({ state: null, code: 'valid-code', error: null })).rejects.toMatchObject({ code: 'INVALID_OAUTH_STATE' })
    await expect(service.handle({ state: 'x'.repeat(43), code: 'valid-code', error: null })).rejects.toMatchObject({ code: 'INVALID_OAUTH_STATE' })
  })

  it('consumes state and returns a safe redirect when the user denies access', async () => {
    const { state, service, saved } = setup()
    expect(await service.handle({ state, code: null, error: 'access_denied' }))
      .toBe('https://narrial.in/onboarding?instagram=failed&reason=access_denied')
    expect(saved).toHaveLength(0)
  })
})
