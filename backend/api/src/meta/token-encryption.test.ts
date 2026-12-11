import { createDecipheriv } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { encryptAccessToken } from './token-encryption.js'

describe('Meta access-token encryption', () => {
  it('encrypts with a fresh AES-256-GCM IV and authenticates the ciphertext', () => {
    const key = Buffer.alloc(32, 9)
    const first = encryptAccessToken('secret-access-token', key)
    const second = encryptAccessToken('secret-access-token', key)
    expect(first.ciphertext).not.toBe('secret-access-token')
    expect(first.initializationVector).not.toBe(second.initializationVector)

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(first.initializationVector, 'base64'))
    decipher.setAuthTag(Buffer.from(first.authenticationTag, 'base64'))
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(first.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8')
    expect(plaintext).toBe('secret-access-token')
  })
})
