import type { MetaConfig } from './config.js'

export type MetaAccount = Readonly<{
  externalAccountId: string
  username: string | null
  accountType: string | null
  grantedScopes: readonly string[]
  accessToken: string
  expiresAt: Date | null
}>

export type MetaAuthorizationStage = 'code_exchange' | 'assigned_instagram_accounts' | 'token_inspection' | 'profile_picture' | 'business_profile' | 'sales_comment' | 'stories' | 'comment_subscription' | 'comment_media' | 'conversations' | 'app_subscription' | 'dm_send'

export type InstagramBusinessProfile = Readonly<{
  username: string
  name: string | null
  biography: string | null
  website: string | null
  profilePictureUrl: string | null
  followersCount: number
  followsCount: number
  mediaCount: number
  recentMedia: readonly Readonly<{
    id: string
    caption: string | null
    mediaType: string
    previewUrl: string | null
    permalink: string | null
    publishedAt: string | null
  }>[]
  analyzedAt: string
}>

export type MetaProviderDiagnostics = Readonly<{
  stage: MetaAuthorizationStage
  httpStatus?: number
  retryAfterMs?: number
  metaErrorCode?: number
  metaErrorSubcode?: number
  metaTraceId?: string
}>

export interface MetaClient {
  completeAuthorization(code: string): Promise<MetaAccount>
}

export class MetaProviderError extends Error {
  readonly code = 'META_AUTHORIZATION_FAILED'
  readonly status = 422

  constructor(readonly diagnostics: MetaProviderDiagnostics) {
    super('Meta rejected the authorization request')
    this.name = 'MetaProviderError'
  }
}

const requiredScopes = [
  'instagram_basic',
  'instagram_manage_comments',
  'instagram_manage_messages',
] as const

const advertisingScope = /(?:^|_)ads(?:_|$)/

export function createMetaClient(config: MetaConfig, fetcher: typeof fetch = fetch) {
  return {
    // Opt-in setup for the app-level subscription. Per-account subscriptions
    // are still handled at publish time. Never replace an existing callback.
    async ensureInstagramWebhook(callback: string) {
      const target = new URL(callback)
      if (target.protocol !== 'https:' || target.pathname !== '/api/webhooks/instagram' ||
          target.username || target.password || target.search || target.hash) throw new Error('Invalid Instagram callback')
      const url = new URL(`${config.appId}/subscriptions`, config.graphEndpoint)
      const headers = { Authorization: `Bearer ${config.appId}|${config.appSecret}` }
      const check = async () => {
        const page = await requestJson(fetcher, url, { headers }, 'app_subscription')
        if (!Array.isArray(page.data) || page.data.some(row => !isRecord(row) || typeof row.object !== 'string')) {
          throw new MetaProviderError({ stage: 'app_subscription' })
        }
        const current = page.data.find(row => row.object === 'instagram')
        if (!current) {
          if (isRecord(page.paging) && page.paging.next) throw new MetaProviderError({ stage: 'app_subscription' })
          return null
        }
        const fields = Array.isArray(current.fields)
          ? current.fields.map((item: unknown) => isRecord(item) ? item.name : item) : []
        return { sameCallback: current.callback_url === target.href, active: current.active === true,
          messages: fields.includes('messages'), comments: fields.includes('comments') }
      }
      const existing = await check()
      if (existing) return { created: false, ...existing }
      await requestJson(fetcher, url, { method: 'POST', headers, body: new URLSearchParams({
        object: 'instagram', callback_url: target.href, fields: 'messages,comments',
        include_values: 'true', verify_token: config.webhookVerifyToken,
      }) }, 'app_subscription')
      const verified = await check()
      if (!verified) throw new MetaProviderError({ stage: 'app_subscription' })
      return { created: true, ...verified }
    },
    async completeAuthorization(code: string): Promise<MetaAccount> {
      if (code.length < 1 || code.length > 4096 || /[\u0000-\u001F\u007F]/.test(code)) {
        throw new MetaProviderError({ stage: 'code_exchange' })
      }

      const exchangeUrl = new URL(config.tokenEndpoint)
      exchangeUrl.searchParams.set('client_id', config.appId)
      exchangeUrl.searchParams.set('client_secret', config.appSecret)
      exchangeUrl.searchParams.set('code', code)
      // Manual Facebook Login requires the same callback URL used in the authorization request.
      exchangeUrl.searchParams.set('redirect_uri', config.redirectUri)
      const tokenResponse = await requestJson(fetcher, exchangeUrl, { method: 'GET' }, 'code_exchange')
      const accessToken = requiredString(tokenResponse, 'access_token', 'code_exchange')
      const expiresIn = optionalPositiveInteger(tokenResponse, 'expires_in')

      const accountsUrl = new URL('me/assigned_instagram_accounts', config.graphEndpoint)
      accountsUrl.searchParams.set('fields', 'id,username')
      accountsUrl.searchParams.set('limit', '2')
      accountsUrl.searchParams.set('access_token', accessToken)
      const accounts = parseAssignedAccounts(await requestJson(
        fetcher, accountsUrl, { method: 'GET' }, 'assigned_instagram_accounts',
      ))
      if (accounts.length !== 1) throw new MetaProviderError({ stage: 'assigned_instagram_accounts' })
      const account = accounts[0]

      // Unified Login returns a Business Integration System User token. Inspect it through
      // Meta's token debugger instead of the User-only /me/permissions edge.
      // Source: https://developers.facebook.com/docs/graph-api/reference/debug_token
      const inspectionUrl = new URL('debug_token', config.graphEndpoint)
      inspectionUrl.searchParams.set('input_token', accessToken)
      const inspection = await requestJson(fetcher, inspectionUrl, {
        method: 'GET',
        headers: { Authorization: `Bearer ${config.appId}|${config.appSecret}` },
      }, 'token_inspection')
      const inspectionData = requiredRecord(inspection, 'data', 'token_inspection')
      if (inspectionData.is_valid !== true || inspectionData.app_id !== config.appId) {
        throw new MetaProviderError({ stage: 'token_inspection' })
      }
      const grantedScopes = parseGrantedScopes(inspectionData)
      if (grantedScopes.some(scope => advertisingScope.test(scope)) ||
          requiredScopes.some(scope => !grantedScopes.includes(scope))) {
        throw new MetaProviderError({ stage: 'token_inspection' })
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
    async getContactPicture(senderId: string, accessToken: string): Promise<string | null> {
      if (!/^\d{1,30}$/.test(senderId)) return null
      const url = new URL(senderId, config.graphEndpoint)
      // Messaging profiles use a different field from the connected business.
      url.searchParams.set('fields', 'profile_pic')
      const profile = await requestJson(fetcher, url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }, 'profile_picture', 3000)
      return profile.id === senderId ? profilePictureUrl(profile.profile_pic) : null
    },
    async getProfilePictureUrl(accountId: string, accessToken: string): Promise<string | null> {
      if (!/^\d{1,30}$/.test(accountId)) return null

      const url = new URL(accountId, config.graphEndpoint)
      url.searchParams.set('fields', 'profile_picture_url')
      const profile = await requestJson(fetcher, url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }, 'profile_picture', 2_000)
      return profilePictureUrl(profile.profile_picture_url)
    },
    async getBusinessProfile(accountId: string, accessToken: string): Promise<InstagramBusinessProfile> {
      if (!/^\d{1,30}$/.test(accountId)) throw new MetaProviderError({ stage: 'business_profile' })

      const url = new URL(accountId, config.graphEndpoint)
      url.searchParams.set('fields', 'username,name,biography,website,profile_picture_url,followers_count,follows_count,media_count,media.limit(25){id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp}')
      const profile = await requestJson(fetcher, url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }, 'business_profile')
      const username = boundedString(profile.username, 255)
      if (!username) throw new MetaProviderError({ stage: 'business_profile' })
      const recentMedia = isRecord(profile.media) && Array.isArray(profile.media.data)
        ? profile.media.data.flatMap((value) => parseRecentMedia(value))
        : []

      return {
        username,
        name: boundedString(profile.name, 255),
        biography: boundedString(profile.biography, 2_200),
        website: safePublicUrl(profile.website),
        profilePictureUrl: profilePictureUrl(profile.profile_picture_url),
        followersCount: nonnegativeInteger(profile.followers_count),
        followsCount: nonnegativeInteger(profile.follows_count),
        mediaCount: nonnegativeInteger(profile.media_count),
        recentMedia,
        analyzedAt: new Date().toISOString(),
      }
    },
    async getMediaCover(accountId: string, mediaId: string, accessToken: string) {
      if (!/^\d{1,30}$/.test(accountId) || !/^\d{1,30}$/.test(mediaId)) return null
      const url = new URL(mediaId, config.graphEndpoint)
      url.searchParams.set('fields', 'id,owner,media_product_type,media_type,media_url,thumbnail_url')
      const media = await requestJson(fetcher, url, { headers: { Authorization: `Bearer ${accessToken}` } }, 'comment_media', 5000)
      if (media.id !== mediaId || !isRecord(media.owner) || media.owner.id !== accountId ||
          !['FEED', 'REELS'].includes(String(media.media_product_type))) return null
      const [parsed] = parseRecentMedia(media)
      if (!parsed) return null
      return { id: parsed.id, mediaType: media.media_product_type === 'REELS' ? 'REEL' : parsed.mediaType,
        previewUrl: /video|reel/i.test(parsed.mediaType) ? profilePictureUrl(media.thumbnail_url) : parsed.previewUrl }
    },
    async getActiveStories(accountId: string, accessToken: string, after?: string) {
      if (!/^\d{1,30}$/.test(accountId)) throw new MetaProviderError({ stage: 'stories' })
      const url = new URL(`${accountId}/stories`, config.graphEndpoint)
      url.searchParams.set('fields', 'id,media_type,media_url,thumbnail_url,timestamp')
      url.searchParams.set('limit', '25')
      if (after) url.searchParams.set('after', after)
      const page = await requestJson(fetcher, url, { headers: { Authorization: `Bearer ${accessToken}` } }, 'stories')
      if (!Array.isArray(page.data)) throw new MetaProviderError({ stage: 'stories' })
      const items = page.data.flatMap(item => {
        if (!isRecord(item)) return []
        const id = optionalIdentifier(item, 'id')
        const mediaType = item.media_type
        if (!id || (mediaType !== 'IMAGE' && mediaType !== 'VIDEO')) return []
        const publishedAt = safeIsoDate(item.timestamp)
        const expiresAt = publishedAt ? new Date(Date.parse(publishedAt) + 86_400_000).toISOString() : null
        if (expiresAt && Date.parse(expiresAt) <= Date.now()) return []
        const mediaUrl = profilePictureUrl(item.media_url)
        const thumbnailUrl = mediaType === 'VIDEO' ? profilePictureUrl(item.thumbnail_url) : mediaUrl
        return [{ id, mediaType, mediaUrl, thumbnailUrl, expiresAt }]
      })
      const paging = isRecord(page.paging) ? page.paging : null
      const cursor = paging?.next && isRecord(paging.cursors) ? boundedString(paging.cursors.after, 2048) : null
      return { items, nextCursor: cursor === after ? null : cursor }
    },
    async checkAccountSubscription(account: string, token: string, registerMissing: boolean) {
      if (!/^\d{1,30}$/.test(account)) throw new MetaProviderError({ stage: 'comment_subscription' })
      const url = new URL(`${account}/subscribed_apps`, config.graphEndpoint)
      const headers = { Authorization: `Bearer ${token}` }
      const read = async () => {
        const page = await requestJson(fetcher, url, { headers }, 'comment_subscription', 5000)
        if (!Array.isArray(page.data) || page.data.some(app => !isRecord(app) || typeof app.id !== 'string')) {
          throw new MetaProviderError({ stage: 'comment_subscription' })
        }
        const app = page.data.find(item => item.id === config.appId)
        if (!app && isRecord(page.paging) && page.paging.next) throw new MetaProviderError({ stage: 'comment_subscription' })
        return app
      }
      let app = await read()
      const created = !app && registerMissing
      if (created) {
        await requestJson(fetcher, url, { method: 'POST', headers,
          body: new URLSearchParams({ subscribed_fields: 'comments,messages' }) }, 'comment_subscription', 5000)
        app = await read()
      }
      const fields = app?.subscribed_fields
      return { created, subscribed: Boolean(app), messages: Array.isArray(fields) ? fields.includes('messages') : null }
    },
    async prepareCommentAutomation(account: string, mediaId: string | null, token: string) {
      const headers = { Authorization: `Bearer ${token}` }
      if (mediaId) {
        const url = new URL(mediaId, config.graphEndpoint)
        url.searchParams.set('fields', 'id,owner,media_product_type')
        const media = await requestJson(fetcher, url, { headers }, 'comment_media', 5000)
        if (media.id !== mediaId || !isRecord(media.owner) || media.owner.id !== account ||
            !['FEED', 'REELS'].includes(String(media.media_product_type))) throw new MetaProviderError({ stage: 'comment_media' })
      }
      const result = await requestJson(fetcher, new URL(`${account}/subscribed_apps`, config.graphEndpoint), {
        method: 'POST', headers, body: new URLSearchParams({ subscribed_fields: 'comments,messages' }),
      }, 'comment_subscription', 5000)
      if (result.success !== true) throw new MetaProviderError({ stage: 'comment_subscription' })
    },
    // Fetch the first page only. Webhooks remain the primary source for older
    // posts and high-volume threads. Never follow a response-supplied URL.
    async recentComments(account: string, mediaId: string | null, token: string, onUsage?: (percent: number) => void) {
      if (!/^\d{1,30}$/.test(account) || (mediaId !== null && !/^\d{1,30}$/.test(mediaId))) {
        throw new MetaProviderError({ stage: 'comment_media' })
      }
      const url = new URL(mediaId ?? `${account}/media`, config.graphEndpoint)
      url.searchParams.set('fields', 'id,owner,media_product_type,comments.limit(20){id,from,text,timestamp,parent_id,hidden}')
      if (!mediaId) url.searchParams.set('limit', '25')
      const result = await requestJson(fetcher, url, { headers: { Authorization: `Bearer ${token}` } }, 'comment_media', 8000, onUsage)
      const posts = mediaId ? [result] : result.data
      if (!Array.isArray(posts)) throw new MetaProviderError({ stage: 'comment_media' })
      return posts.flatMap((post: unknown) => {
        if (!isRecord(post) || (mediaId && post.id !== mediaId) || !isRecord(post.owner) || post.owner.id !== account ||
            !['FEED', 'REELS'].includes(String(post.media_product_type)) || !isRecord(post.comments) || !Array.isArray(post.comments.data)) return []
        return post.comments.data.flatMap((row: unknown) => {
          if (!isRecord(row) || row.parent_id || row.hidden || row.is_deleted || !isRecord(row.from)) return []
          const time = safeIsoDate(row.timestamp)
          if (!time) return []
          return [{ id: row.id, from: row.from, text: row.text, time: Date.parse(time),
            media: { id: post.id, media_product_type: post.media_product_type } }]
        })
      })
    },
    async recentDirectMessages(account: string, token: string, onUsage?: (percent: number) => void, report = false) {
      if (!/^\d{1,30}$/.test(account)) throw new MetaProviderError({ stage: 'conversations' })
      // Only the latest message per thread. A more recent outbound message
      // means the business may already have replied, including from Instagram.
      const url = new URL(`${account}/conversations`, config.graphEndpoint)
      url.searchParams.set('platform', 'instagram')
      url.searchParams.set('limit', '25')
      url.searchParams.set('fields', 'messages.limit(1){id,created_time,from,to,message}')
      const result = await requestJson(fetcher, url, { headers: { Authorization: `Bearer ${token}` } }, 'conversations', 8000, onUsage)
      if (!Array.isArray(result.data)) throw new MetaProviderError({ stage: 'conversations' })
      const messages = result.data.slice(0, 25).flatMap((thread: unknown) => {
        if (!isRecord(thread) || !isRecord(thread.messages) || !Array.isArray(thread.messages.data)) return []
        const row: unknown = thread.messages.data[0]
        if (!isRecord(row) || !isRecord(row.from) || row.from.id === account || row.is_deleted || row.is_unsupported ||
            !isRecord(row.to) || !Array.isArray(row.to.data) || row.to.data.length !== 1 ||
            !isRecord(row.to.data[0]) || row.to.data[0].id !== account) return []
        const created = safeIsoDate(row.created_time)
        if (!created || typeof row.message !== 'string' || typeof row.id !== 'string') return []
        return [{ sender: row.from, recipient: { id: account }, timestamp: Date.parse(created),
          message: { mid: row.id, text: row.message } }]
      })
      if (report) {
        const latest = Math.max(...messages.map(item => item.timestamp))
        console.info(JSON.stringify({ event: 'instagram_dm_inbox', threads: result.data.length,
          inbound: messages.length, latestInboundAgeSec: messages.length ? Math.floor((Date.now() - latest) / 1000) : null }))
      }
      return messages
    },
    async getSalesComment(commentId: string, accessToken: string) {
      const url = new URL(commentId, config.graphEndpoint)
      url.searchParams.set('fields', 'id,media,from,timestamp,text,parent_id,hidden')
      const row = await requestJson(fetcher, url, { headers: { Authorization: `Bearer ${accessToken}` } }, 'sales_comment', 5000)
      const media = isRecord(row.media) ? row.media : {}
      const from = isRecord(row.from) ? row.from : {}
      return { id: row.id, media: media.id, author: from.id, text: row.text, time: safeIsoDate(row.timestamp), parent: row.parent_id, hidden: row.hidden }
    },
    // Unified Login Instagram Private Replies and text Send API share the account's messages edge.
    async sendSalesMessage(input: SalesSendInput): Promise<SalesSendResult> {
      if (![input.account, input.customer, input.recipient].every(value => /^\d{1,30}$/.test(value)) ||
        !input.text.trim() || Buffer.byteLength(input.text) > 1000) return { status: 'PERMANENT_FAILURE', code: 'INVALID_DELIVERY_INPUT' }
      try {
        const publicReply = input.kind === 'PUBLIC_REPLY'
        const response = await fetcher(new URL(publicReply ? `${input.recipient}/replies` : `${input.account}/messages`, config.graphEndpoint), {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7500),
          headers: { Authorization: `Bearer ${input.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(publicReply ? { message: input.text } :
            { recipient: input.kind === 'COMMENT' ? { comment_id: input.recipient } : { id: input.recipient }, message: { text: input.text } }),
        })
        const row: unknown = await response.json().catch(() => null)
        if (publicReply && response.ok && isRecord(row) && typeof row.id === 'string' && /^\d{1,30}$/.test(row.id)) {
          return { status: 'SENT', messageId: row.id }
        }
        if (!publicReply && response.ok && isRecord(row) && typeof row.message_id === 'string' && row.message_id.length <= 240 &&
            row.recipient_id === input.customer) return { status: 'SENT', messageId: row.message_id }
        if (response.ok || response.status >= 500 || response.status === 408) return { status: 'UNKNOWN', code: 'META_OUTCOME_UNKNOWN' }
        const error = isRecord(row) && isRecord(row.error) ? row.error : {}
        if (input.kind === 'DM') {
          // Never log raw provider messages. They may contain recipient IDs or tokens.
          const detail = typeof error.message === 'string' ? error.message : ''
          const reason = /outside.*window|24.hour/i.test(detail) ? 'window'
            : /permission|access level|advanced access/i.test(detail) ? 'permission'
            : /recipient|matching user|user.*not found/i.test(detail) ? 'recipient'
            : /unsupported post|unsupported request/i.test(detail) ? 'endpoint'
            : /parameter|param /i.test(detail) ? 'parameter' : 'other'
          console.warn(JSON.stringify({ event: 'instagram_dm_rejected', reason,
            ...providerDiagnostics('dm_send', response.status, row) }))
        }
        if (response.status === 429 || [4, 17, 32, 613, 80006].includes(Number(error.code))) return { status: 'RETRYABLE_FAILURE', code: 'META_RATE_LIMIT' }
        return { status: 'PERMANENT_FAILURE', code: error.code === 190 ? 'META_REAUTH_REQUIRED' : `META_REJECTED_${safeInteger(error.code) ?? response.status}` }
      } catch {
        return { status: 'UNKNOWN', code: 'META_OUTCOME_UNKNOWN' }
      }
    },
  }
}

export type SalesSendInput = { account: string; customer: string; recipient: string; kind: 'COMMENT' | 'DM' | 'PUBLIC_REPLY'; token: string; text: string }
export type SalesSendResult =
  | { status: 'SENT'; messageId: string }
  | { status: 'RETRYABLE_FAILURE' | 'PERMANENT_FAILURE' | 'UNKNOWN'; code: string }

function parseRecentMedia(value: unknown): InstagramBusinessProfile['recentMedia'][number][] {
  if (!isRecord(value)) return []
  const id = boundedString(value.id, 255)
  const mediaType = value.media_product_type === 'REELS' ? 'REEL' : boundedString(value.media_type, 64)
  if (!id || !mediaType) return []
  return [{
    id,
    caption: boundedString(value.caption, 2_200),
    mediaType,
    previewUrl: profilePictureUrl(mediaType === 'VIDEO' || mediaType === 'REEL'
      ? value.thumbnail_url
      : value.media_url),
    permalink: safeInstagramUrl(value.permalink),
    publishedAt: safeIsoDate(value.timestamp),
  }]
}

function boundedString(value: unknown, maximumLength: number): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= maximumLength ? value : null
}

function nonnegativeInteger(value: unknown): number {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : 0
}

function safePublicUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const url = URL.parse(value)
  return url && url.protocol === 'https:' && !url.username && !url.password ? url.href : null
}

function safeInstagramUrl(value: unknown): string | null {
  const url = safePublicUrl(value)
  if (!url) return null
  const parsed = new URL(url)
  return parsed.hostname === 'instagram.com' || parsed.hostname.endsWith('.instagram.com') ? parsed.href : null
}

function safeIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 64) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function profilePictureUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || url.searchParams.has('access_token')) return null
  if (!url.hostname.endsWith('.cdninstagram.com') && !url.hostname.endsWith('.fbcdn.net')) return null
  return url.href
}

function parseAssignedAccounts(value: Record<string, unknown>): Array<{ id: string; username: string | null }> {
  if (!Array.isArray(value.data)) return []
  return value.data.flatMap((entry) => {
    if (!isRecord(entry)) return []
    const id = optionalIdentifier(entry, 'id')
    return id ? [{ id, username: optionalString(entry, 'username') }] : []
  })
}

function graphUsage(headers: Headers) {
  let peak = 0
  for (const name of ['x-app-usage', 'x-business-use-case-usage']) {
    const header = headers.get(name)
    if (!header) continue
    try {
      const value: unknown = JSON.parse(header)
      if (!isRecord(value)) continue
      for (const row of name === 'x-app-usage' ? [value] : Object.values(value).flat()) {
        if (!isRecord(row)) continue
        for (const metric of [row.call_count, row.total_cputime, row.total_time]) {
          if (typeof metric === 'number') peak = Math.max(peak, metric)
        }
      }
    } catch { /* Optional usage headers must not discard a valid message. */ }
  }
  return peak
}

async function requestJson(
  fetcher: typeof fetch,
  url: string | URL,
  init: RequestInit,
  stage: MetaAuthorizationStage,
  timeoutMs = 10_000,
  onUsage?: (percent: number) => void,
): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetcher(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(timeoutMs) })
  } catch {
    throw new MetaProviderError({ stage })
  }
  const text = await response.text()
  if (onUsage && response.status === 429) {
    const seconds = Number(response.headers.get('retry-after'))
    throw new MetaProviderError({ stage, httpStatus: 429,
      ...(Number.isFinite(seconds) && seconds > 0 ? { retryAfterMs: seconds * 1000 } : {}) })
  }
  if (text.length > 1_000_000) throw new MetaProviderError({ stage, httpStatus: response.status })
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new MetaProviderError({ stage, httpStatus: response.status }) }
  if (!response.ok || !isRecord(value) || isRecord(value.error)) {
    throw new MetaProviderError(providerDiagnostics(stage, response.status, value))
  }
  onUsage?.(graphUsage(response.headers))
  return value
}

function providerDiagnostics(stage: MetaAuthorizationStage, httpStatus: number, value: unknown): MetaProviderDiagnostics {
  const providerError = isRecord(value) && isRecord(value.error) ? value.error : null
  const metaErrorCode = providerError ? safeInteger(providerError.code) : null
  const metaErrorSubcode = providerError ? safeInteger(providerError.error_subcode) : null
  const metaTraceId = providerError ? safeTraceId(providerError.fbtrace_id) : null
  return {
    stage,
    httpStatus,
    ...(metaErrorCode !== null ? { metaErrorCode } : {}),
    ...(metaErrorSubcode !== null ? { metaErrorSubcode } : {}),
    ...(metaTraceId !== null ? { metaTraceId } : {}),
  }
}

function parseGrantedScopes(value: Record<string, unknown>): string[] {
  const scopes = Array.isArray(value.scopes)
    ? value.scopes.filter((scope): scope is string => typeof scope === 'string')
    : []
  const granularScopes = Array.isArray(value.granular_scopes)
    ? value.granular_scopes.flatMap((entry) => isRecord(entry) && typeof entry.scope === 'string' ? [entry.scope] : [])
    : []
  return [...new Set([...scopes, ...granularScopes])]
}

function requiredRecord(value: Record<string, unknown>, key: string, stage: MetaAuthorizationStage): Record<string, unknown> {
  if (!isRecord(value[key])) throw new MetaProviderError({ stage })
  return value[key]
}

function requiredString(value: Record<string, unknown>, key: string, stage: MetaAuthorizationStage): string {
  const result = optionalString(value, key)
  if (!result || result.length > 16_384) throw new MetaProviderError({ stage })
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

function safeInteger(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : null
}

function safeTraceId(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
