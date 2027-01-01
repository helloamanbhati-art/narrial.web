import { describe, expect, it, vi } from 'vitest'
import { parseMetaConfig } from './config.js'
import { createMetaClient, MetaProviderError } from './meta-client.js'

const config = parseMetaConfig({
  META_APP_ID: '123456789012345',
  META_LOGIN_CONFIG_ID: '987654321098765',
  META_APP_SECRET: 'development-secret-value',
  META_INSTAGRAM_REDIRECT_URI: 'https://api-dev.narrial.in/api/integrations/instagram/callback',
  META_WEBHOOK_VERIFY_TOKEN: 'a'.repeat(64),
  META_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
})

const allRequiredScopes = [
  'instagram_basic',
  'instagram_manage_comments',
  'instagram_manage_messages',
]

describe('Meta OAuth client', () => {
  it('requests the messaging profile picture and only accepts an Instagram CDN image for that sender', async () => {
    const picture = 'https://scontent.cdninstagram.com/portrait.jpg'
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ id: '123', profile_pic: picture }))
      .mockResolvedValueOnce(json({ id: '123', profile_pic: 'https://example.com/another.jpg' }))
      .mockResolvedValueOnce(json({ id: '456', profile_pic: picture }))
    const meta = createMetaClient(config, fetcher)
    expect(await meta.getContactPicture('123', 'test-token')).toBe(picture)
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).searchParams.get('fields')).toBe('profile_pic')
    expect(init.headers.Authorization).toBe('Bearer test-token')
    expect(await meta.getContactPicture('123', 'test-token')).toBeNull()
    expect(await meta.getContactPicture('123', 'test-token')).toBeNull()
    expect(await meta.getContactPicture('../me', 'test-token')).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  const callback = 'https://api.example.com/api/webhooks/instagram'
  const subscription = { object: 'instagram', callback_url: callback, active: true,
    fields: [{ name: 'messages' }, { name: 'comments' }] }

  it('preserves an existing Instagram callback, even if inactive', async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ data: [{ ...subscription, active: false, callback_url: 'https://other.example' }] }))
    expect(await createMetaClient(config, fetcher).ensureInstagramWebhook(callback)).toEqual({
      created: false, active: false, sameCallback: false, messages: true, comments: true,
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('subscribes the approved account once and preserves existing fields on later checks', async () => {
    const subscribed = { data: [{ id: config.appId, subscribed_fields: ['messages', 'comments', 'mentions'] }] }
    const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [] })).mockResolvedValueOnce(json({ success: true }))
      .mockResolvedValueOnce(json(subscribed)).mockResolvedValueOnce(json(subscribed))
    const client = createMetaClient(config, fetcher)
    expect(await client.checkAccountSubscription('12345', 'token', true)).toEqual({ created: true, subscribed: true, messages: true })
    expect(await client.checkAccountSubscription('12345', 'token', true)).toEqual({ created: false, subscribed: true, messages: true })
    expect(fetcher.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1)
  })

  it('registers only a missing subscription and checks the result', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ data: [] })).mockResolvedValueOnce(json({ success: true }))
      .mockResolvedValueOnce(json({ data: [subscription] }))
    expect(await createMetaClient(config, fetcher).ensureInstagramWebhook(callback)).toEqual({
      created: true, active: true, sameCallback: true, messages: true, comments: true,
    })
    const request = fetcher.mock.calls[1][1]
    expect(request.method).toBe('POST')
    expect(request.body.get('callback_url')).toBe(callback)
    expect(request.body.get('fields')).toBe('messages,comments')
    expect(request.body.get('verify_token')).toBe(config.webhookVerifyToken)
  })

  it('does not assume a subscription is missing from an incomplete list', async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ data: [], paging: { next: 'other' } }))
    await expect(createMetaClient(config, fetcher).ensureInstagramWebhook(callback)).rejects.toBeInstanceOf(MetaProviderError)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('reports DM rejection subcodes without logging provider text or retrying', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetcher = vi.fn().mockResolvedValue(Response.json({ error: { code: 100, error_subcode: 2018001,
      message: 'No matching user for private recipient', fbtrace_id: 'trace' } }, { status: 400 }))
    try {
      expect(await createMetaClient(config, fetcher).sendSalesMessage({
        kind: 'DM', account: '123', customer: '456', recipient: '456', text: 'private', token: 'secret',
      })).toEqual({ status: 'PERMANENT_FAILURE', code: 'META_REJECTED_100' })
      expect(fetcher).toHaveBeenCalledTimes(1)
      expect(JSON.parse(warn.mock.calls[0][0])).toEqual({ event: 'instagram_dm_rejected', stage: 'dm_send',
        metaErrorCode: 100, metaErrorSubcode: 2018001, httpStatus: 400, metaTraceId: 'trace', reason: 'recipient' })
    } finally { warn.mockRestore() }
  })

  it('reports the highest Graph usage metric and honors recovery retry headers', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ data: [] }, { headers: {
      'X-App-Usage': JSON.stringify({ call_count: 49 }),
      'X-Business-Use-Case-Usage': JSON.stringify({ account: [{ total_cputime: 81 }] }),
    } })).mockResolvedValueOnce(new Response('Limit reached', { status: 429, headers: { 'Retry-After': '180' } }))
    const client = createMetaClient(config, fetcher)
    const usage = vi.fn()
    await client.recentDirectMessages('12345', 'token', usage)
    expect(usage).toHaveBeenCalledWith(81)
    await expect(client.recentComments('12345', null, 'token', usage)).rejects.toMatchObject({
      diagnostics: { httpStatus: 429, retryAfterMs: 180_000 },
    })
  })

  it('loads active stories with an authorized cursor and only returns safe media URLs', async () => {
    const account = '17841400000000000'
    const mediaUrl = 'https://scontent.cdninstagram.com/story.jpg'
    const active = new Date(Date.now() - 60_000).toISOString()
    const expired = new Date(Date.now() - 90_000_000).toISOString()
    const fetcher = vi.fn().mockResolvedValueOnce(json({
      data: [
        { id: '1', media_type: 'IMAGE', media_url: mediaUrl, timestamp: active },
        { id: '2', media_type: 'VIDEO', media_url: 'https://example.com/video.mp4', thumbnail_url: mediaUrl, timestamp: active },
        { id: '3', media_type: 'IMAGE', media_url: mediaUrl, timestamp: expired },
      ],
      paging: { next: 'https://graph.facebook.com/next', cursors: { after: 'next-page' } },
    }))
    const result = await createMetaClient(config, fetcher).getActiveStories(account, 'system-user-token', 'first-page')

    expect(result).toMatchObject({ nextCursor: 'next-page', items: [
      { id: '1', mediaUrl, thumbnailUrl: mediaUrl, expiresAt: new Date(Date.parse(active) + 86_400_000).toISOString() },
      { id: '2', mediaUrl: null, thumbnailUrl: mediaUrl },
    ] })
    const [request, init] = fetcher.mock.calls[0]
    const url = new URL(String(request))
    expect(url.pathname).toBe(`/v27.0/${account}/stories`)
    expect(url.searchParams.get('after')).toBe('first-page')
    expect(url.searchParams.has('access_token')).toBe(false)
    expect(init.headers).toEqual({ Authorization: 'Bearer system-user-token' })
  })

  it('reads and sanitizes the connected business profile and recent content', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({
      username: 'narrialai',
      name: 'Narrial AI',
      biography: 'AI for customer conversations.',
      website: 'https://narrial.in',
      profile_picture_url: 'https://scontent.cdninstagram.com/avatar.jpg',
      followers_count: 12400,
      follows_count: 81,
      media_count: 220,
      media: { data: [
        { id: 'media-1', caption: 'A new launch', media_type: 'REEL', media_url: 'https://scontent.cdninstagram.com/reel.mp4',
          thumbnail_url: 'https://scontent.cdninstagram.com/reel-cover.jpg', permalink: 'https://www.instagram.com/reel/abc/', timestamp: '2026-12-20T10:30:00+0000' },
        { id: 'media-2', media_type: 'IMAGE', media_url: 'https://scontent.fbcdn.net/post.jpg', permalink: 'https://example.com/not-instagram' },
        { id: 'media-3', media_type: 'IMAGE', media_url: 'https://example.com/untrusted.jpg' },
      ] },
    }))
    const profile = await createMetaClient(config, fetcher).getBusinessProfile('17841400000000000', 'system-user-token')

    expect(profile).toMatchObject({
      username: 'narrialai', name: 'Narrial AI', followersCount: 12400, followsCount: 81, mediaCount: 220,
      website: 'https://narrial.in/', profilePictureUrl: 'https://scontent.cdninstagram.com/avatar.jpg',
    })
    expect(profile.recentMedia).toHaveLength(3)
    expect(profile.recentMedia[0]).toMatchObject({ id: 'media-1', mediaType: 'REEL',
      previewUrl: 'https://scontent.cdninstagram.com/reel-cover.jpg', permalink: 'https://www.instagram.com/reel/abc/' })
    expect(profile.recentMedia[1]).toMatchObject({ previewUrl: 'https://scontent.fbcdn.net/post.jpg', permalink: null })
    expect(profile.recentMedia[2].previewUrl).toBeNull()
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(String(url)).searchParams.get('fields')).toContain('media.limit(25)')
    expect(new URL(String(url)).searchParams.get('fields')).toContain('thumbnail_url')
    expect(init.headers).toEqual({ Authorization: 'Bearer system-user-token' })
  })

  it('returns an older Reel cover only when the connected account owns the media', async () => {
    const account = '17841400000000000'
    const media = '17900000000000000'
    const thumbnail = 'https://scontent.cdninstagram.com/cover.jpg'
    const fetcher = vi.fn().mockResolvedValueOnce(json({ id: media, owner: { id: account },
      media_product_type: 'REELS', media_type: 'VIDEO', thumbnail_url: thumbnail }))
      .mockResolvedValueOnce(json({ id: media, owner: { id: '123' },
        media_product_type: 'REELS', media_type: 'VIDEO', thumbnail_url: thumbnail }))
    const client = createMetaClient(config, fetcher)
    await expect(client.getMediaCover(account, media, 'system-user-token')).resolves.toEqual({ id: media, mediaType: 'REEL', previewUrl: thumbnail })
    await expect(client.getMediaCover(account, media, 'system-user-token')).resolves.toBeNull()
    await expect(client.getMediaCover(account, '../other', 'system-user-token')).resolves.toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer system-user-token' })
  })

  it('fetches the connected Instagram account picture with a server-side bearer token', async () => {
    const avatar = 'https://scontent.cdninstagram.com/avatar.jpg?oe=1234'
    const fetcher = vi.fn().mockResolvedValueOnce(json({ profile_picture_url: avatar }))
    const client = createMetaClient(config, fetcher)

    await expect(client.getProfilePictureUrl('17841400000000000', 'system-user-token')).resolves.toBe(avatar)
    const [url, init] = fetcher.mock.calls[0]
    expect(String(url)).toBe('https://graph.facebook.com/v27.0/17841400000000000?fields=profile_picture_url')
    expect(init.headers).toEqual({ Authorization: 'Bearer system-user-token' })
  })

  it.each([
    undefined,
    'http://scontent.cdninstagram.com/avatar.jpg',
    'https://cdninstagram.com.example.org/avatar.jpg',
    'https://scontent.cdninstagram.com/avatar.jpg?access_token=secret-token',
  ])('ignores an unavailable or unsafe profile picture (%s)', async profilePictureUrl => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ profile_picture_url: profilePictureUrl }))
    await expect(createMetaClient(config, fetcher).getProfilePictureUrl('17841400000000000', 'system-user-token')).resolves.toBeNull()
  })

  it('exchanges a Unified Login code, validates the assigned account, and inspects the system-user token', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'ig-123', username: 'narrial_store' }] }))
      .mockResolvedValueOnce(json({ data: {
        app_id: config.appId,
        is_valid: true,
        scopes: allRequiredScopes,
      } }))
    const result = await createMetaClient(config, fetcher).completeAuthorization('valid-code')
    expect(result).toMatchObject({
      externalAccountId: 'ig-123',
      username: 'narrial_store',
      accessToken: 'system-user-token',
      grantedScopes: allRequiredScopes,
      expiresAt: null,
    })
    expect(fetcher).toHaveBeenCalledTimes(3)
    const exchangeRequest = new URL(String(fetcher.mock.calls[0][0]))
    expect(exchangeRequest.origin).toBe('https://graph.facebook.com')
    expect(exchangeRequest.pathname).toBe('/v27.0/oauth/access_token')
    expect([...exchangeRequest.searchParams.keys()].sort()).toEqual(['client_id', 'client_secret', 'code', 'redirect_uri'])
    expect(exchangeRequest.searchParams.get('client_id')).toBe(config.appId)
    expect(exchangeRequest.searchParams.get('client_secret')).toBe(config.appSecret)
    expect(exchangeRequest.searchParams.get('code')).toBe('valid-code')
    expect(exchangeRequest.searchParams.get('redirect_uri')).toBe(config.redirectUri)
    expect(String(fetcher.mock.calls[1][0])).toContain('/me/assigned_instagram_accounts')
    expect(String(fetcher.mock.calls[2][0])).toContain('/debug_token')
    expect(String(fetcher.mock.calls[2][0])).not.toContain('/me/permissions')
    expect(fetcher.mock.calls[2][1]).toMatchObject({
      headers: { Authorization: 'Bearer 123456789012345|development-secret-value' },
    })
  })

  it('accepts required permissions reported as granular scopes', async () => {
    const fetcher = successfulFetcher({
      app_id: config.appId,
      is_valid: true,
      granular_scopes: allRequiredScopes.map((scope) => ({ scope, target_ids: ['ig-123'] })),
    })

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .resolves.toMatchObject({ grantedScopes: allRequiredScopes })
  })

  it.each(['instagram_manage_comments', 'instagram_manage_messages'])('rejects a token missing %s', async missingScope => {
    const fetcher = successfulFetcher({
      app_id: config.appId,
      is_valid: true,
      scopes: allRequiredScopes.filter(scope => scope !== missingScope),
    })

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toMatchObject({
        message: 'Meta rejected the authorization request',
        diagnostics: { stage: 'token_inspection' },
      })
  })

  it('does not require unrelated content-publishing access', async () => {
    const fetcher = successfulFetcher({
      app_id: config.appId,
      is_valid: true,
      scopes: allRequiredScopes,
    })

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .resolves.toMatchObject({ grantedScopes: allRequiredScopes })
  })

  it.each(['ads_management', 'ads_read', 'instagram_branded_content_ads_brand'])('rejects advertising access via %s', async advertisingScope => {
    const fetcher = successfulFetcher({
      app_id: config.appId,
      is_valid: true,
      scopes: allRequiredScopes,
      granular_scopes: [{ scope: advertisingScope, target_ids: ['ad-account'] }],
    })

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toMatchObject({ diagnostics: { stage: 'token_inspection' } })
  })

  it('fails closed when Meta returns more than one Instagram account', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
      .mockResolvedValueOnce(json({ data: [{ id: 'ig-123' }, { id: 'ig-456' }] }))

    await expect(createMetaClient(config, fetcher).completeAuthorization('valid-code'))
      .rejects.toMatchObject({ diagnostics: { stage: 'assigned_instagram_accounts' } })
  })

  it.each([
    ['code_exchange', 0],
    ['assigned_instagram_accounts', 1],
    ['token_inspection', 2],
  ] as const)('attributes sanitized provider diagnostics to %s', async (stage, failingCall) => {
    const responses = [
      json({ access_token: 'system-user-token' }),
      json({ data: [{ id: 'ig-123' }] }),
      json({ data: { app_id: config.appId, is_valid: true, scopes: allRequiredScopes } }),
    ]
    responses[failingCall] = json({
      error: {
        message: 'provider detail with secret-access-token',
        code: 190,
        error_subcode: 463,
        fbtrace_id: 'safe_trace-123',
        extra: { access_token: 'secret-access-token' },
      },
    }, 400)
    const fetcher = vi.fn()
    for (const response of responses) fetcher.mockResolvedValueOnce(response)

    const error = await createMetaClient(config, fetcher).completeAuthorization('valid-code').catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(MetaProviderError)
    expect(error).toMatchObject({
      message: 'Meta rejected the authorization request',
      diagnostics: {
        stage,
        httpStatus: 400,
        metaErrorCode: 190,
        metaErrorSubcode: 463,
        metaTraceId: 'safe_trace-123',
      },
    })
    expect(JSON.stringify(error)).not.toContain('provider detail')
    expect(JSON.stringify(error)).not.toContain('secret-access-token')
  })

  it('drops unsafe provider diagnostic fields', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({
      error: {
        code: '190',
        error_subcode: -1,
        fbtrace_id: 'unsafe trace with spaces',
        access_token: 'secret-access-token',
      },
    }, 400))

    const error = await createMetaClient(config, fetcher).completeAuthorization('valid-code').catch((reason: unknown) => reason)
    expect(error).toMatchObject({ diagnostics: { stage: 'code_exchange', httpStatus: 400 } })
    expect((error as MetaProviderError).diagnostics).not.toHaveProperty('metaErrorCode')
    expect((error as MetaProviderError).diagnostics).not.toHaveProperty('metaErrorSubcode')
    expect((error as MetaProviderError).diagnostics).not.toHaveProperty('metaTraceId')
    expect(JSON.stringify(error)).not.toContain('secret-access-token')
  })
})

function successfulFetcher(inspectionData: Record<string, unknown>) {
  return vi.fn()
    .mockResolvedValueOnce(json({ access_token: 'system-user-token' }))
    .mockResolvedValueOnce(json({ data: [{ id: 'ig-123', username: 'narrial_store' }] }))
    .mockResolvedValueOnce(json({ data: inspectionData }))
}

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}
