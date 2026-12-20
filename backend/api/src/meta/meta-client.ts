import type { MetaConfig } from './config.js'

export type MetaAccount = Readonly<{
  externalAccountId: string
  username: string | null
  accountType: string | null
  grantedScopes: readonly string[]
  accessToken: string
  expiresAt: Date | null
}>

export interface MetaClient {
  completeAuthorization(code: string): Promise<MetaAccount>
}

export class MetaProviderError extends Error {
  readonly code = 'META_AUTHORIZATION_FAILED'
  readonly status = 422
}

export function createMetaClient(config: MetaConfig, fetcher: typeof fetch = fetch): MetaClient {
  return {
    async completeAuthorization(code) {
      if (code.length < 1 || code.length > 4096 || /[\u0000-\u001F\u007F]/.test(code)) {
        throw new MetaProviderError('Meta returned an invalid authorization code')
      }

      const exchangeUrl = new URL(config.tokenEndpoint)
      exchangeUrl.searchParams.set('client_id', config.appId)
      exchangeUrl.searchParams.set('client_secret', config.appSecret)
      exchangeUrl.searchParams.set('redirect_uri', config.redirectUri)
      exchangeUrl.searchParams.set('code', code)
      const tokenResponse = await requestJson(fetcher, exchangeUrl, { method: 'GET' })
      const accessToken = requiredString(tokenResponse, 'access_token')
      const expiresIn = optionalPositiveInteger(tokenResponse, 'expires_in')

      const accountsUrl = new URL('me/assigned_instagram_accounts', config.graphEndpoint)
      accountsUrl.searchParams.set('fields', 'id,username')
      accountsUrl.searchParams.set('limit', '2')
      accountsUrl.searchParams.set('access_token', accessToken)
      const accounts = parseAssignedAccounts(await requestJson(fetcher, accountsUrl, { method: 'GET' }))
      if (accounts.length !== 1) throw new MetaProviderError('Meta must return exactly one Instagram account')
      const account = accounts[0]

      const permissionsUrl = new URL('me/permissions', config.graphEndpoint)
      permissionsUrl.searchParams.set('access_token', accessToken)
      const permissions = await requestJson(fetcher, permissionsUrl, { method: 'GET' })
      const grantedScopes = parseGrantedScopes(permissions)
      for (const required of ['instagram_basic', 'instagram_manage_comments']) {
        if (!grantedScopes.includes(required)) throw new MetaProviderError(`Required Meta permission was not granted: ${required}`)
      }

      return {
        externalAccountId: account.id,
        username: account.username,
        accountType: null,
        grantedScopes,
        accessToken,
        expiresAt: expiresIn === null ? null : new Date(Date.now() + expiresIn * 1000),
      }
    },
  }
}

function parseAssignedAccounts(value: Record<string, unknown>): Array<{ id: string; username: string | null }> {
  if (!Array.isArray(value.data)) return []
  return value.data.flatMap((entry) => {
    if (!isRecord(entry)) return []
    const id = optionalIdentifier(entry, 'id')
    return id ? [{ id, username: optionalString(entry, 'username') }] : []
  })
}

async function requestJson(fetcher: typeof fetch, url: string | URL, init: RequestInit): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetcher(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) })
  } catch {
    throw new MetaProviderError('Meta is temporarily unavailable')
  }
  const text = await response.text()
  if (text.length > 1_000_000) throw new MetaProviderError('Meta returned an oversized response')
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new MetaProviderError('Meta returned an invalid response') }
  if (!response.ok || !isRecord(value) || isRecord(value.error)) throw new MetaProviderError('Meta rejected the authorization request')
  return value
}

function parseGrantedScopes(value: Record<string, unknown>): string[] {
  if (Array.isArray(value.scopes)) return value.scopes.filter((scope): scope is string => typeof scope === 'string')
  if (!Array.isArray(value.data)) return []
  return value.data.flatMap((entry) => isRecord(entry)
    && typeof entry.permission === 'string'
    && (entry.status === 'granted' || entry.status === undefined)
    ? [entry.permission] : [])
}

function requiredString(value: Record<string, unknown>, key: string): string {
  const result = optionalString(value, key)
  if (!result || result.length > 16_384) throw new MetaProviderError(`Meta response did not include ${key}`)
  return result
}

function optionalString(value: Record<string, unknown>, key: string): string | null {
  return typeof value[key] === 'string' && value[key].length > 0 ? value[key] as string : null
}

function optionalIdentifier(value: Record<string, unknown>, key: string): string | null {
  const result = optionalString(value, key)
  return result && /^[A-Za-z0-9_-]{1,255}$/.test(result) ? result : null
}

function optionalPositiveInteger(value: Record<string, unknown>, key: string): number | null {
  return Number.isInteger(value[key]) && (value[key] as number) > 0 ? value[key] as number : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
