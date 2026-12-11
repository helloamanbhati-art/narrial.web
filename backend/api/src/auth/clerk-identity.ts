import { createClerkClient } from '@clerk/backend'
import type { IncomingMessage } from 'node:http'
import type { AuthenticatedIdentity } from './workspace-auth.js'

export interface IdentityResolver {
  resolve(request: IncomingMessage): Promise<AuthenticatedIdentity | null>
}

export function createClerkIdentityResolver(input: Readonly<{
  secretKey: string
  publishableKey: string
  authorizedParties: readonly string[]
}>): IdentityResolver {
  if (!input.secretKey.startsWith('sk_')) throw new Error('CLERK_SECRET_KEY is missing or invalid')
  if (!input.publishableKey.startsWith('pk_')) throw new Error('VITE_CLERK_PUBLISHABLE_KEY is missing or invalid')
  if (input.authorizedParties.length === 0) throw new Error('CLERK_AUTHORIZED_PARTIES must contain at least one origin')

  const clerk = createClerkClient({ secretKey: input.secretKey, publishableKey: input.publishableKey })
  return {
    async resolve(request) {
      const protocol = request.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
      const host = request.headers.host ?? 'localhost'
      const webRequest = new Request(`${protocol}://${host}${request.url ?? '/'}`, {
        method: request.method,
        headers: toWebHeaders(request),
      })
      try {
        const state = await clerk.authenticateRequest(webRequest, {
          acceptsToken: 'session_token',
          authorizedParties: [...input.authorizedParties],
        })
        const auth = state.toAuth()
        return auth?.userId ? { clerkUserId: auth.userId } : null
      } catch {
        return null
      }
    },
  }
}

function toWebHeaders(request: IncomingMessage): Headers {
  const headers = new Headers()
  for (const [name, value] of Object.entries(request.headers)) {
    if (Array.isArray(value)) value.forEach((item) => headers.append(name, item))
    else if (value !== undefined) headers.set(name, value)
  }
  return headers
}
