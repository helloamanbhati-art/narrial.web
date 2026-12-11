import { createCipheriv, randomBytes } from 'node:crypto'

export type EncryptedToken = Readonly<{
  ciphertext: string
  initializationVector: string
  authenticationTag: string
  keyVersion: 1
}>

export function encryptAccessToken(accessToken: string, key: Uint8Array): EncryptedToken {
  if (!accessToken || accessToken.length > 16_384) throw new Error('Access token is missing or too large')
  if (key.byteLength !== 32) throw new Error('Token encryption key must contain exactly 32 bytes')
  const initializationVector = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, initializationVector)
  const ciphertext = Buffer.concat([cipher.update(accessToken, 'utf8'), cipher.final()])
  return {
    ciphertext: ciphertext.toString('base64'),
    initializationVector: initializationVector.toString('base64'),
    authenticationTag: cipher.getAuthTag().toString('base64'),
    keyVersion: 1,
  }
}
