import { verifyToken, type VerifyTokenOptions } from '@clerk/backend'
import type { IncomingMessage } from 'node:http'
import { identityFromClerkClaims, type AuthenticatedIdentity } from './workspace-auth.js'

export interface IdentityResolver {
  resolve(request: IncomingMessage): Promise<AuthenticatedIdentity | null>
}

export function createClerkIdentityResolver(input: Readonly<{
  secretKey: string
  publishableKey: string
  authorizedParties: readonly string[]
  verifySessionToken?: (token: string, options: VerifyTokenOptions) => Promise<Readonly<{ sub?: unknown }>>
}>): IdentityResolver {
  if (!input.secretKey.startsWith('sk_')) throw new Error('CLERK_SECRET_KEY is missing or invalid')
  if (!input.publishableKey.startsWith('pk_')) throw new Error('VITE_CLERK_PUBLISHABLE_KEY is missing or invalid')
  if (input.authorizedParties.length === 0) throw new Error('CLERK_AUTHORIZED_PARTIES must contain at least one origin')

  const verifySessionToken = input.verifySessionToken ?? verifyToken
  return {
    async resolve(request) {
      const authorization = request.headers.authorization
      const match = authorization?.match(/^Bearer ([A-Za-z0-9._~-]+)$/)
      if (!match) return null
      try {
        const claims = await verifySessionToken(match[1], {
          secretKey: input.secretKey,
          authorizedParties: [...input.authorizedParties],
        })
        return identityFromClerkClaims({ sub: claims.sub })
      } catch {
        return null
      }
    },
  }
}
