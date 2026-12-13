import type { IncomingMessage } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { createClerkIdentityResolver } from './clerk-identity.js'

function requestWithAuthorization(authorization?: string) {
  return { headers: { authorization } } as IncomingMessage
}

describe('Clerk identity resolver', () => {
  it('verifies the cross-origin bearer token directly with the allowed frontend origin', async () => {
    const verifySessionToken = vi.fn(async () => ({ sub: 'user_live_123' }))
    const resolver = createClerkIdentityResolver({
      secretKey: 'sk_live_secret',
      publishableKey: 'pk_live_public',
      authorizedParties: ['https://www.narial.in'],
      verifySessionToken,
    })

    await expect(resolver.resolve(requestWithAuthorization('Bearer session.jwt.token')))
      .resolves.toEqual({ clerkUserId: 'user_live_123' })
    expect(verifySessionToken).toHaveBeenCalledWith('session.jwt.token', expect.objectContaining({
      secretKey: 'sk_live_secret',
      authorizedParties: ['https://www.narial.in'],
    }))
  })

  it('rejects missing, malformed, and unverifiable bearer tokens', async () => {
    const resolver = createClerkIdentityResolver({
      secretKey: 'sk_live_secret',
      publishableKey: 'pk_live_public',
      authorizedParties: ['https://www.narial.in'],
      async verifySessionToken() { throw new Error('invalid token') },
    })

    await expect(resolver.resolve(requestWithAuthorization())).resolves.toBeNull()
    await expect(resolver.resolve(requestWithAuthorization('Basic credentials'))).resolves.toBeNull()
    await expect(resolver.resolve(requestWithAuthorization('Bearer invalid.token.value'))).resolves.toBeNull()
  })
})
