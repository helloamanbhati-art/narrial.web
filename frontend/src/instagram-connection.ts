import { getApiBaseUrl } from './api-config'

export type Workspace = { id: string; name: string; role: 'OWNER' | 'OPERATOR' | 'VIEWER' }
export type InstagramConnection = {
  state: string
  externalAccountId: string
  username: string | null
  profilePictureUrl?: string | null
  grantedScopes: readonly string[]
  expiresAt: string | null
  requiresReauthorization: boolean
}

export type InstagramBusinessProfile = {
  username: string
  name: string | null
  biography: string | null
  website: string | null
  profilePictureUrl: string | null
  followersCount: number
  followsCount: number
  mediaCount: number
  contentSampleSize: number
  analyzedAt: string
}

type TokenProvider = () => Promise<string | null>

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
  }
}

export async function authenticatedRequest<T>(path: string, getToken: TokenProvider, init?: RequestInit): Promise<T> {
  const token = await getToken()
  if (!token) throw new Error('Your session has expired. Please sign in again.')
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${token}` },
  })
  const body = await response.json() as { data?: T; error?: { message?: string; code?: string } }
  if (!response.ok) throw new ApiRequestError(body.error?.message ?? 'Narrial could not complete this request.', response.status, body.error?.code)
  return body.data as T
}

export const getCurrentWorkspace = (getToken: TokenProvider) =>
  authenticatedRequest<Workspace | null>('/api/workspaces/current', getToken)

export const bootstrapWorkspace = (getToken: TokenProvider) =>
  authenticatedRequest<Workspace>('/api/workspaces/bootstrap', getToken, { method: 'POST' })

export const getInstagramConnection = (workspaceId: string, getToken: TokenProvider) =>
  authenticatedRequest<InstagramConnection | null>(`/api/workspaces/${workspaceId}/integrations/instagram`, getToken)

export const getInstagramBusinessProfile = (workspaceId: string, getToken: TokenProvider) =>
  authenticatedRequest<InstagramBusinessProfile>(`/api/workspaces/${workspaceId}/integrations/instagram/profile`, getToken)

export const disconnectInstagramConnection = (workspaceId: string, getToken: TokenProvider) =>
  authenticatedRequest<null>(`/api/workspaces/${workspaceId}/integrations/instagram/disconnect`, getToken, { method: 'POST' })

export async function startInstagramConnection(workspaceId: string, getToken: TokenProvider) {
  const result = await authenticatedRequest<{ authorizationUrl: string }>(
    `/api/workspaces/${workspaceId}/integrations/instagram/authorize`, getToken, { method: 'POST' },
  )
  const url = new URL(result.authorizationUrl)
  if (
    url.origin !== 'https://www.facebook.com'
    || url.pathname !== '/dialog/oauth'
    || url.username
    || url.password
  ) {
    throw new Error('Narrial received an invalid Instagram authorization address.')
  }
  return url.toString()
}
