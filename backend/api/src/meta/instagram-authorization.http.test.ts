import { describe, expect, it } from 'vitest'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { createApiServer } from '../server.js'
import { parseMetaConfig } from './config.js'
import { createInstagramAuthorizationService } from './instagram-authorization.js'

const workspaceId = '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a'

async function withServer(identity: { clerkUserId: string } | null, run: (origin: string) => Promise<void>) {
  const config = parseMetaConfig({
    META_APP_ID: '123456789012345',
    META_LOGIN_CONFIG_ID: '987654321098765',
    META_APP_SECRET: 'development-secret-value',
    META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
    META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
    META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  })
  const server = createApiServer({
    corsAllowedOrigins: ['https://narrial.in'],
    identityResolver: { async resolve() { return identity } },
    instagramAuthorization: createInstagramAuthorizationService({
      config,
      authorizer: createWorkspaceAuthorizer({
        async findAccess(requestedWorkspaceId, clerkUserId) {
          return requestedWorkspaceId === workspaceId && clerkUserId === 'owner'
            ? { workspaceId, clerkUserId, role: 'OWNER' }
            : null
        },
      }),
      transactionStore: { async create() {}, async consume() { return null } },
    }),
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected TCP address')
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}

describe('POST Instagram authorization endpoint', () => {
  it('allows only configured frontend origins during CORS preflight', async () => {
    await withServer({ clerkUserId: 'owner' }, async (origin) => {
      const allowed = await fetch(`${origin}/api/workspaces/${workspaceId}/integrations/instagram/authorize`, {
        method: 'OPTIONS', headers: { Origin: 'https://narrial.in' },
      })
      expect(allowed.status).toBe(204)
      expect(allowed.headers.get('access-control-allow-origin')).toBe('https://narrial.in')

      const denied = await fetch(`${origin}/api/workspaces/${workspaceId}/integrations/instagram/authorize`, {
        method: 'OPTIONS', headers: { Origin: 'https://attacker.example' },
      })
      expect(denied.status).toBe(403)
    })
  })

  it('returns a Meta authorization URL for a verified workspace owner', async () => {
    await withServer({ clerkUserId: 'owner' }, async (origin) => {
      const response = await fetch(`${origin}/api/workspaces/${workspaceId}/integrations/instagram/authorize`, { method: 'POST' })
      const body = await response.json() as { data: { authorizationUrl: string } }
      expect(response.status).toBe(201)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(new URL(body.data.authorizationUrl).hostname).toBe('www.facebook.com')
      expect(JSON.stringify(body)).not.toContain('development-secret-value')
    })
  })

  it('returns a structured 401 without creating an authorization URL', async () => {
    await withServer(null, async (origin) => {
      const response = await fetch(`${origin}/api/workspaces/${workspaceId}/integrations/instagram/authorize`, { method: 'POST' })
      const body = await response.json() as { error: { code: string; requestId: string } }
      expect(response.status).toBe(401)
      expect(body.error.code).toBe('UNAUTHENTICATED')
      expect(body.error.requestId).toBeTruthy()
    })
  })
})
