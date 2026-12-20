import { describe, expect, it } from 'vitest'
import { parseMetaConfig } from './config.js'

const validEnvironment = {
  META_APP_ID: '123456789012345',
  META_LOGIN_CONFIG_ID: '987654321098765',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
}

describe('parseMetaConfig', () => {
  it('accepts valid server-only Meta configuration', () => {
    const config = parseMetaConfig(validEnvironment)
    expect(config.appId).toBe(validEnvironment.META_APP_ID)
    expect(config.loginConfigId).toBe(validEnvironment.META_LOGIN_CONFIG_ID)
    expect(config.redirectUri).toBe(validEnvironment.META_INSTAGRAM_REDIRECT_URI)
    expect(config.tokenEncryptionKey).toHaveLength(32)
    expect(config.authorizationEndpoint).toBe('https://www.facebook.com/dialog/oauth')
    expect(config.tokenEndpoint).toBe('https://graph.facebook.com/v27.0/oauth/access_token')
    expect(config.graphEndpoint).toBe('https://graph.facebook.com/v27.0/')
  })

  it('uses Narrial production Unified Login configuration when no override is set', () => {
    const { META_LOGIN_CONFIG_ID: _omitted, ...environment } = validEnvironment

    const config = parseMetaConfig(environment)

    expect(config.loginConfigId).toBe('2250165855922031')
  })

  it('accepts the exact non-empty app secret issued by Meta without assuming its length', () => {
    const config = parseMetaConfig({ ...validEnvironment, META_APP_SECRET: 'short' })

    expect(config.appSecret).toBe('short')
  })

  it.each([
    ['META_APP_ID', 'not-numeric'],
    ['META_LOGIN_CONFIG_ID', 'not-numeric'],
    ['META_APP_SECRET', '   '],
    ['META_INSTAGRAM_REDIRECT_URI', 'http://api-dev.narrial.in/callback'],
    ['META_WEBHOOK_VERIFY_TOKEN', 'guessable'],
    ['META_TOKEN_ENCRYPTION_KEY', Buffer.alloc(16).toString('base64')],
  ])('rejects invalid %s without echoing its value', (name, value) => {
    expect(() => parseMetaConfig({ ...validEnvironment, [name]: value })).toThrow(name)
  })
})
