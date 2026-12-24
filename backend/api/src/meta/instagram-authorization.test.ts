import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { parseMetaConfig } from './config.js'
import { createInstagramAuthorizationService, type OauthTransaction } from './instagram-authorization.js'

const config = parseMetaConfig({
  META_APP_ID: '123456789012345',
  META_LOGIN_CONFIG_ID: '987654321098765',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
})

function setup(role: 'OWNER' | 'OPERATOR' | 'VIEWER' = 'OWNER') {
  const transactions: OauthTransaction[] = []
  const service = createInstagramAuthorizationService({
    config,
    authorizer: createWorkspaceAuthorizer({
      async findAccess(workspaceId, clerkUserId) {
        return workspaceId === '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a' && clerkUserId === 'user_owner'
          ? { workspaceId, clerkUserId, role }
          : null
      },
    }),
    transactionStore: {
      async create(transaction) { transactions.push(transaction) },
      async consume() { return null },
    },
    now: () => new Date('2026-12-11T10:00:00.000Z'),
  })
  return { service, transactions }
}

describe('Instagram authorization service', () => {
  it('creates a short-lived transaction and returns a public Meta URL', async () => {
    const { service, transactions } = setup()
    const result = await service.authorize(
      { clerkUserId: 'user_owner' },
      '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a',
    )
    const url = new URL(result.authorizationUrl)
    const state = url.searchParams.get('state')!

    expect(url.origin + url.pathname).toBe('https://www.facebook.com/dialog/oauth')
    expect(url.searchParams.get('client_id')).toBe(config.appId)
    expect(url.searchParams.get('config_id')).toBe(config.loginConfigId)
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri)
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('scope')).toBeNull()
    expect(url.searchParams.get('override_default_response_type')).toBe('true')
    expect(url.searchParams.get('display')).toBe('popup')
    expect(url.searchParams.get('prompt')).toBe('login')
    expect(state.length).toBeGreaterThanOrEqual(40)
    expect(result.expiresAt).toBe('2026-12-11T10:10:00.000Z')
    expect(transactions).toHaveLength(1)
    expect(transactions[0].stateHash).toBe(createHash('sha256').update(state).digest('hex'))
    expect(JSON.stringify(transactions[0])).not.toContain(state)
    expect(result.authorizationUrl).not.toContain(config.appSecret)
  })

  it('rejects unauthenticated, cross-workspace, and non-owner requests without storing state', async () => {
    const unauthenticated = setup()
    await expect(unauthenticated.service.authorize(null, '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a'))
      .rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    expect(unauthenticated.transactions).toHaveLength(0)

    const crossWorkspace = setup()
    await expect(crossWorkspace.service.authorize({ clerkUserId: 'user_owner' }, '57f0902c-7da9-4930-9639-218247da141e'))
      .rejects.toMatchObject({ code: 'WORKSPACE_ACCESS_DENIED' })
    expect(crossWorkspace.transactions).toHaveLength(0)

    const operator = setup('OPERATOR')
    await expect(operator.service.authorize({ clerkUserId: 'user_owner' }, '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a'))
      .rejects.toMatchObject({ code: 'INSUFFICIENT_CAPABILITY' })
    expect(operator.transactions).toHaveLength(0)
  })
})
