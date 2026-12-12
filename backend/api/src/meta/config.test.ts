import { describe, expect, it } from 'vitest'
import { parseMetaConfig } from './config.js'

const validEnvironment = {
  META_APP_ID: '123456789012345',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
}

describe('parseMetaConfig', () => {
  it('accepts valid server-only Meta configuration', () => {
    const config = parseMetaConfig(validEnvironment)
    expect(config.appId).toBe(validEnvironment.META_APP_ID)
    expect(config.redirectUri).toBe(validEnvironment.META_INSTAGRAM_REDIRECT_URI)
    expect(config.tokenEncryptionKey).toHaveLength(32)
    expect(config.authorizationEndpoint).toBe('https://www.instagram.com/oauth/authorize')
  })

  it('accepts the exact non-empty app secret issued by Meta without assuming its length', () => {
    const config = parseMetaConfig({ ...validEnvironment, META_APP_SECRET: 'short' })

    expect(config.appSecret).toBe('short')
  })

  it.each([
    ['META_APP_ID', 'not-numeric'],
    ['META_APP_SECRET', '   '],
    ['META_INSTAGRAM_REDIRECT_URI', 'http://api-dev.narrial.in/callback'],
    ['META_WEBHOOK_VERIFY_TOKEN', 'guessable'],
    ['META_TOKEN_ENCRYPTION_KEY', Buffer.alloc(16).toString('base64')],
  ])('rejects invalid %s without echoing its value', (name, value) => {
    expect(() => parseMetaConfig({ ...validEnvironment, [name]: value })).toThrow(name)
  })
})
