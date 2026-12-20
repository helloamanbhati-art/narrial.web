import { describe, expect, it, vi } from 'vitest'
import { parseMetaConfig } from './config.js'
import { createMetaClient } from './meta-client.js'

const config = parseMetaConfig({
  META_APP_ID: '123456789012345',
  META_LOGIN_CONFIG_ID: '987654321098765',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
})

describe('Meta OAuth client', () => {
  it('exchanges the code, validates account data, and verifies permissions', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'ig-123', username: 'narrial_store' }] }))
      .mockResolvedValueOnce(json({ data: [
        { permission: 'instagram_basic', status: 'granted' },
        { permission: 'instagram_manage_comments', status: 'granted' },
      ] }))
    const result = await createMetaClient(config, fetcher).completeAuthorization('valid-code')
    expect(result).toMatchObject({
      externalAccountId: 'ig-123',
      username: 'narrial_store',
      accessToken: 'system-user-token',
      expiresAt: null,
    })
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(String(fetcher.mock.calls[0][0])).toContain('client_secret=development-secret-value')
    expect(String(fetcher.mock.calls[1][0])).toContain('/me/assigned_instagram_accounts')
  })

  it('fails closed when required permissions are missing', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'ig-123' }] }))
      .mockResolvedValueOnce(json({ data: [{ permission: 'instagram_basic', status: 'granted' }] }))
    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toThrow('instagram_manage_comments')
  })

  it('fails closed when Meta returns more than one Instagram account', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'ig-123' }, { id: 'ig-456' }] }))

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toThrow('exactly one Instagram account')
  })

  it('does not expose provider error bodies', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ error: { message: 'secret provider detail' } }, 400))
    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toThrow('Meta rejected the authorization request')
  })
})

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}
