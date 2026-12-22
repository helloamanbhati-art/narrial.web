import { describe, expect, it, vi } from 'vitest'
import { createApiServer, type ApiErrorEvent } from '../server.js'
import { MetaProviderError } from './meta-client.js'

describe('GET Instagram callback diagnostics', () => {
  it('logs structured Meta diagnostics and redirects the browser back to Narrial', async () => {
    const events: ApiErrorEvent[] = []
    const logger = vi.fn((event: ApiErrorEvent) => events.push(event))
    const server = createApiServer({
      identityResolver: { async resolve() { return null } },
      instagramAuthorization: {
        async authorize() {
          return { authorizationUrl: 'https://www.facebook.com/dialog/oauth', expiresAt: new Date(0).toISOString() }
        },
      },
      instagramCallback: {
        async handle() {
          throw new MetaProviderError({
            stage: 'assigned_instagram_accounts',
            httpStatus: 400,
            metaErrorCode: 190,
            metaErrorSubcode: 463,
            metaTraceId: 'safe_trace-123',
          })
        },
        failureDestination(reason, requestId) {
          const destination = new URL('/onboarding', 'https://narrial.in')
          destination.searchParams.set('instagram', 'failed')
          destination.searchParams.set('reason', reason)
          destination.searchParams.set('requestId', requestId)
          return destination.toString()
        },
      },
      errorLogger: logger,
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected TCP address')
      const response = await fetch(
        `http://127.0.0.1:${address.port}/api/integrations/instagram/callback?state=${'s'.repeat(43)}&code=sensitive-code`,
        { redirect: 'manual' },
      )
      const destination = new URL(response.headers.get('location') ?? '')
      const requestId = destination.searchParams.get('requestId')

      expect(response.status).toBe(302)
      expect(destination.origin).toBe('https://narrial.in')
      expect(destination.pathname).toBe('/onboarding')
      expect(destination.searchParams.get('instagram')).toBe('failed')
      expect(destination.searchParams.get('reason')).toBe('authorization_failed')
      expect(requestId).toBeTruthy()
      expect(await response.text()).toBe('')
      expect(events).toEqual([{
        event: 'meta_authorization_failed',
        requestId,
        stage: 'assigned_instagram_accounts',
        httpStatus: 400,
        metaErrorCode: 190,
        metaErrorSubcode: 463,
        metaTraceId: 'safe_trace-123',
      }])
      expect(JSON.stringify({ destination: destination.toString(), events })).not.toContain('sensitive-code')
      expect(JSON.stringify({ destination: destination.toString(), events })).not.toContain('access_token')
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    }
  })
})
