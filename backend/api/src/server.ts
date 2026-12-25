import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { getApiHealth } from './health.js'
import type { IdentityResolver } from './auth/clerk-identity.js'
import type { InstagramAuthorizationService } from './meta/instagram-authorization.js'
import type { InstagramCallbackService } from './meta/instagram-callback.js'
import type { InstagramStatusService } from './meta/instagram-status.js'
import type { CurrentWorkspaceService } from './auth/current-workspace.js'
import { MetaProviderError, type MetaProviderDiagnostics } from './meta/meta-client.js'

export type ApiErrorEvent = Readonly<{
  event: 'meta_authorization_failed'
  requestId: string
}> & MetaProviderDiagnostics

export type ApiErrorLogger = (event: ApiErrorEvent) => void

type ApiDependencies = Readonly<{
  identityResolver: IdentityResolver
  instagramAuthorization: InstagramAuthorizationService
  instagramCallback?: InstagramCallbackService
  instagramStatus?: InstagramStatusService
  currentWorkspace?: CurrentWorkspaceService
  corsAllowedOrigins?: readonly string[]
  errorLogger?: ApiErrorLogger
}>

export function createApiRequestHandler(dependencies?: ApiDependencies) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const requestId = randomUUID()
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Cache-Control', 'no-store')

    const origin = request.headers.origin
    if (origin && dependencies?.corsAllowedOrigins?.includes(origin)) {
      response.setHeader('Access-Control-Allow-Origin', origin)
      response.setHeader('Access-Control-Allow-Credentials', 'true')
      response.setHeader('Vary', 'Origin')
    }
    if (request.method === 'OPTIONS') {
      if (!origin || !dependencies?.corsAllowedOrigins?.includes(origin)) {
        return sendError(response, 403, 'ORIGIN_NOT_ALLOWED', 'Origin not allowed', requestId)
      }
      response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
      response.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type')
      response.setHeader('Access-Control-Max-Age', '600')
      response.writeHead(204)
      response.end()
      return
    }

    if (request.method === 'GET' && request.url === '/health') {
      response.writeHead(200)
      response.end(JSON.stringify(getApiHealth()))
      return
    }

    if (request.method === 'GET' && request.url === '/api/workspaces/current') {
      if (!dependencies?.currentWorkspace) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Workspace discovery is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        const result = await dependencies.currentWorkspace.get(identity)
        response.writeHead(200)
        response.end(JSON.stringify({ data: result }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to find workspace' : getSafeMessage(error), requestId)
      }
      return
    }

    if (request.method === 'POST' && request.url === '/api/workspaces/bootstrap') {
      if (!dependencies?.currentWorkspace) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Workspace creation is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        const result = await dependencies.currentWorkspace.bootstrap(identity)
        response.writeHead(201)
        response.end(JSON.stringify({ data: result }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to create workspace' : getSafeMessage(error), requestId)
      }
      return
    }

    const match = request.url?.match(/^\/api\/workspaces\/([0-9a-f-]{36})\/integrations\/instagram\/authorize$/i)
    if (request.method === 'POST' && match) {
      if (!dependencies) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Instagram connection is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        const result = await dependencies.instagramAuthorization.authorize(identity, match[1])
        response.writeHead(201)
        response.end(JSON.stringify({ data: result }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to start Instagram connection' : getSafeMessage(error), requestId)
      }
      return
    }

    if (request.method === 'GET' && /^\/api\/integrations\/instagram\/callback(?:\?|$)/.test(request.url ?? '')) {
      if (!dependencies?.instagramCallback) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Instagram connection is unavailable', requestId)
      try {
        const url = new URL(request.url ?? '', 'http://localhost')
        const destination = await dependencies.instagramCallback.handle({
          state: url.searchParams.get('state'),
          code: url.searchParams.get('code'),
          error: url.searchParams.get('error'),
        })
        sendRedirect(response, destination)
      } catch (error) {
        logMetaAuthorizationFailure(error, requestId, dependencies.errorLogger)
        sendRedirect(response, dependencies.instagramCallback.failureDestination('authorization_failed', requestId))
      }
      return
    }

    const disconnectMatch = request.url?.match(/^\/api\/workspaces\/([0-9a-f-]{36})\/integrations\/instagram\/disconnect$/i)
    if (request.method === 'POST' && disconnectMatch) {
      if (!dependencies?.instagramStatus) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Instagram connection is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        await dependencies.instagramStatus.disconnect(identity, disconnectMatch[1], requestId)
        response.writeHead(200)
        response.end(JSON.stringify({ data: null }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to disconnect Instagram' : getSafeMessage(error), requestId)
      }
      return
    }

    const profileMatch = request.url?.match(/^\/api\/workspaces\/([0-9a-f-]{36})\/integrations\/instagram\/profile$/i)
    if (request.method === 'GET' && profileMatch) {
      if (!dependencies?.instagramStatus) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Instagram profile learning is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        const result = await dependencies.instagramStatus.profile(identity, profileMatch[1])
        response.writeHead(200)
        response.end(JSON.stringify({ data: result }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to build the Instagram profile' : getSafeMessage(error), requestId)
      }
      return
    }

    const statusMatch = request.url?.match(/^\/api\/workspaces\/([0-9a-f-]{36})\/integrations\/instagram$/i)
    if (request.method === 'GET' && statusMatch) {
      if (!dependencies?.instagramStatus) return sendError(response, 503, 'SERVICE_NOT_CONFIGURED', 'Instagram connection is unavailable', requestId)
      try {
        const identity = await dependencies.identityResolver.resolve(request)
        const result = await dependencies.instagramStatus.get(identity, statusMatch[1])
        response.writeHead(200)
        response.end(JSON.stringify({ data: result }))
      } catch (error) {
        const status = getSafeStatus(error)
        sendError(response, status, getSafeCode(error), status === 500 ? 'Unable to read Instagram connection' : getSafeMessage(error), requestId)
      }
      return
    }

    sendError(response, 404, 'NOT_FOUND', 'Not found', requestId)
  }
}

export function createApiServer(dependencies?: ApiDependencies) {
  return createServer(createApiRequestHandler(dependencies))
}

function sendError(response: import('node:http').ServerResponse, status: number, code: string, message: string, requestId: string) {
  response.writeHead(status)
  response.end(JSON.stringify({ error: { code, message, requestId } }))
}

function sendRedirect(response: import('node:http').ServerResponse, destination: string) {
  response.removeHeader('Content-Type')
  response.writeHead(302, { Location: destination })
  response.end()
}

function getSafeStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (status === 401 || status === 403 || status === 404 || status === 409 || status === 422) return status
  }
  return 500
}

function getSafeCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code
  }
  return 'INTERNAL_ERROR'
}

function getSafeMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Request failed'
}

function logMetaAuthorizationFailure(error: unknown, requestId: string, logger: ApiErrorLogger = defaultErrorLogger) {
  if (!(error instanceof MetaProviderError)) return
  try {
    logger({ event: 'meta_authorization_failed', requestId, ...error.diagnostics })
  } catch {
    // Logging must never replace the safe API response.
  }
}

function defaultErrorLogger(event: ApiErrorEvent) {
  console.error(JSON.stringify(event))
}
