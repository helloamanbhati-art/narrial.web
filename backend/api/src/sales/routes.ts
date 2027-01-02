import type { IncomingMessage } from 'node:http'
import type { MessageActivity, SalesDecision } from '@narrial/contracts'
import type { WorkspaceCapability } from '@narrial/domain'
import type { WorkspaceAuthorizer } from '../auth/workspace-auth.js'
import type { IdentityResolver } from '../auth/clerk-identity.js'
import type { InstagramConnectionStore } from '../meta/connection-store.js'
import { MetaProviderError, type createMetaClient } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import { catalog, inputText, knowledge, saveKnowledge, saveProduct } from './catalog.js'
import { applyCatalogFeed, readCatalogFeed } from './catalog-feed.js'
import { previewWebsiteCatalog, type ReadWebsitePage } from './website-catalog.js'
import { connectWebsite, reviewWebsite, websiteStatus } from './website-connection.js'
import type { WebsiteModel } from './website-learning.js'
import { createContactPictureLookup, instagramContacts } from './contacts.js'
import { audit, igId, object, problem, transaction, uuid, type Database } from './db.js'
import { decide } from './decision.js'
import { generateDecision, type SalesModel } from './model.js'
import { loadSalesInput, queueSalesReply, validEditedReply } from './pipeline.js'
import { publishedAutomations } from '../automations/published-automations.js'
import { activityColumns, activityTotals, peakActivityHour } from './message-activity.js'
import { deleteAutomation } from '../automations/automation-actions.js'
import { changeMediaStatus, getMediaAutomation, publishMediaAutomation } from '../automations/media-automations.js'
import type { Counts, CountsCache } from '../redis/counts.js'
import { decodeJson, readBody, type QueueSignals } from './webhook.js'
import {
  duplicateChatAutomation,
  getChatAutomation,
  latestDraft,
  publishChatAutomation,
  salesScopes,
  saveChatAutomation,
  setChatAutomationStatus,
  simulateChatAutomation,
} from '../automations/chat-automations.js'

type QueueTotals = { contactCount: number; pending: number; processing: number; failed: number; review: number }

const queueColumns = `
  (select count(*)::int from contacts where workspace_id=$1) as "contactCount",
  (select count(*)::int from sales_inquiries where workspace_id=$1 and state='REVIEW') as review,
  count(*) filter (where state in ('PENDING','RETRYABLE_FAILURE'))::int as pending,
  count(*) filter (where state='CLAIMED')::int as processing,
  count(*) filter (where state in ('PERMANENT_FAILURE','UNKNOWN'))::int as failed
  from reply_actions where workspace_id=$1
    and state in ('PENDING','RETRYABLE_FAILURE','CLAIMED','PERMANENT_FAILURE','UNKNOWN')`

function queueStatus(row: QueueTotals) {
  return {
    contactCount: row.contactCount,
    queue: { pending: row.pending + row.review, processing: row.processing, failed: row.failed },
    lastUpdated: new Date().toISOString(),
  }
}

const metricRanges = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
  all: null,
} as const

function metricCutoff(value: string | null): { range: keyof typeof metricRanges; cutoff: Date | null } {
  const range = value && Object.hasOwn(metricRanges, value) ? value as keyof typeof metricRanges : '7d'
  const duration = metricRanges[range]
  return { range, cutoff: duration === null ? null : new Date(Date.now() - duration) }
}

export function createSalesRoutes(options: {
  db: Database
  authorizer: WorkspaceAuthorizer
  identityResolver: IdentityResolver
  connections: InstagramConnectionStore
  meta: Pick<ReturnType<typeof createMetaClient>, 'getContactPicture' | 'getBusinessProfile' | 'getMediaCover' | 'getActiveStories' | 'prepareCommentAutomation'>
  encryptionKey: Uint8Array
  accounts: ReadonlySet<string>
  aiConfigured: boolean
  model?: SalesModel
  wake?: QueueSignals
  counts?: CountsCache
  websiteReader?: ReadWebsitePage
  websiteModel?: WebsiteModel
}) {
  const { db } = options
  const websiteRequests = new Map<string, number>()
  let websiteActive = 0
  const modelTests = new Map<string, number>()
  const contactPicture = createContactPictureLookup(db, options.meta.getContactPicture, options.encryptionKey)
  async function subscribeMessages(workspace: string, account?: string) {
    const connection = await options.connections.get(workspace)
    if (!connection?.encryptedToken || connection.status.state !== 'ACTIVE' ||
      (account && connection.status.externalAccountId !== account) || !options.accounts.has(connection.status.externalAccountId)) {
      problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect the approved Instagram account.')
    }
    try {
      const token = decryptAccessToken(connection.encryptedToken, options.encryptionKey)
      await options.meta.prepareCommentAutomation(connection.status.externalAccountId, null, token)
    } catch (error) {
      if (!(error instanceof MetaProviderError) || error.diagnostics.metaErrorCode === 190) {
        problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram to refresh messaging access.')
      }
      problem(502, 'SUBSCRIPTION_FAILED', 'Instagram could not enable message notifications. Check the Meta webhook configuration.')
    }
  }
  async function readiness(workspace: string) {
    const { rows: [row] } = await db.query<{ enabled: boolean; account: string | null; state: string | null; scopes: string[] | null;
      expires: Date | null; credentials: boolean; webhookReceived: boolean; productReady: boolean }>(`select w.is_automation_enabled as enabled,
      c.external_account_id as account,c.state,c.granted_scopes as scopes,c.expires_at as expires,
      (k.connection_id is not null) as credentials,
      exists(select 1 from sales_conversations s join sales_inquiries i on (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id)
        join webhook_receipts r on (r.workspace_id,r.id)=(i.workspace_id,i.receipt_id)
        where s.workspace_id=w.id and s.account_id=c.external_account_id and i.kind in ('COMMENT','DM') and r.signature_valid) as "webhookReceived",
      exists(select 1 from media_products m join catalog_products p on (p.workspace_id,p.id)=(m.workspace_id,m.product_id)
        join media_items ig on (ig.workspace_id,ig.id)=(m.workspace_id,m.media_id)
        where m.workspace_id=w.id and ig.connection_id=c.id and m.account_id=c.external_account_id
        and p.archived_at is null and p.verified_at>now()-case when p.sku like 'FEED-%' or p.facts->>'source' like 'Connected website: %' then interval '1 day' else interval '7 days' end
        and p.facts->>'price' is not null and p.facts->>'availability' <> 'unknown') as "productReady"
      from workspaces w left join channel_connections c on c.workspace_id=w.id and c.provider='INSTAGRAM'
      left join instagram_connection_credentials k on k.connection_id=c.id where w.id=$1`, [workspace])
    const missing: string[] = []
    if (!row.account || row.state !== 'ACTIVE' || !row.credentials || (row.expires && +row.expires <= Date.now())) missing.push('Connect or reauthorize Instagram.')
    if (!salesScopes.every(scope => row.scopes?.includes(scope))) missing.push('Grant Instagram profile, comments and messaging permissions.')
    if (!row.productReady) missing.push('Verify a product with a price and stock status and map it to media.')
    if (!row.webhookReceived) missing.push('Confirm webhook delivery by receiving a tester DM or comment.')
    if (!row.account || !options.accounts.has(row.account)) missing.push('Sending requires an operator-approved Instagram test account.')
    return { enabled: row.enabled, ready: !missing.length, missing, aiConfigured: options.aiConfigured }
  }

  return async (request: IncomingMessage, match: RegExpMatchArray, url: URL, requestId: string) => {
    const [, workspace, path = ''] = match
    if (!uuid.test(workspace)) problem(404, 'WORKSPACE_ACCESS_DENIED', 'Workspace not found.')
    const identity = await options.identityResolver.resolve(request)
    const authorize = (capability: WorkspaceCapability) => options.authorizer.authorize(identity, workspace, capability)
    const command = async (capability: WorkspaceCapability, job: (client: import('./db.js').Db, value: unknown, actor: string) => Promise<unknown>) => {
      const session = await authorize(capability)
      const value = decodeJson(await readBody(request))
      try {
        return await transaction(db, async client => {
          await client.query('select id from workspaces where id=$1 for no key update', [session.workspaceId])
          const result = await job(client, value, session.clerkUserId)
          await audit(client, workspace, session.clerkUserId, `sales.${path.replaceAll('/', '.')}`, workspace, requestId)
          return result
        })
      } catch (error) {
        if (object(error).code === '23505') problem(409, 'DUPLICATE_RESOURCE', 'That SKU or mapping already exists.')
        throw error
      }
    }
    const page = Math.min(1000, Math.max(0, Number.parseInt(url.searchParams.get('offset') ?? '0', 10) || 0))

    if (request.method === 'GET') {
      if (path === 'website') {
        await authorize('KNOWLEDGE_READ')
        return websiteStatus(db,workspace)
      }
      if (path === 'catalog') {
        await authorize('KNOWLEDGE_READ')
        return catalog(db, workspace, { search: url.searchParams.get('q')?.slice(0, 100), offset: page, includeArchived: url.searchParams.get('archived') === 'true' })
      }
      if (path === 'knowledge') {
        await authorize('KNOWLEDGE_READ')
        return knowledge(db, workspace)
      }
      if (path === 'media') {
        await authorize('CONNECTION_READ')
        const connection = await options.connections.get(workspace)
        if (url.searchParams.get('kind') === 'stories') {
          if (connection?.status.state !== 'ACTIVE' || connection.status.requiresReauthorization || !connection.encryptedToken) {
            problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Connect or reauthorize Instagram to load stories.')
          }
          if (!connection.status.grantedScopes.includes('instagram_basic')) {
            problem(403, 'INSTAGRAM_STORY_PERMISSION', 'Grant Instagram media access to load stories.')
          }
          const cursor = url.searchParams.get('after') ?? undefined
          if (cursor && cursor.length > 2048) problem(422, 'INVALID_MEDIA_CURSOR', 'Refresh stories to restart the gallery.')
          const accountId = connection.status.externalAccountId
          const token = decryptAccessToken(connection.encryptedToken, options.encryptionKey)
          try {
            return { accountId, ...await options.meta.getActiveStories(accountId, token, cursor) }
          } catch (error) {
            if (!(error instanceof MetaProviderError)) throw error
            const { httpStatus, metaErrorCode } = error.diagnostics
            if (metaErrorCode === 190) problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reauthorize Instagram to load stories.')
            if (httpStatus === 403 || metaErrorCode === 10 || metaErrorCode === 200) {
              problem(403, 'INSTAGRAM_STORY_PERMISSION', 'Instagram denied story access. Check the connected account’s permissions.')
            }
            problem(502, 'INSTAGRAM_STORIES_UNAVAILABLE', 'Instagram could not load stories. Try again.')
          }
        }
        if (connection?.status.state !== 'ACTIVE' || connection.status.requiresReauthorization || !connection.encryptedToken) {
          problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Connect or reauthorize Instagram to load posts and Reels.')
        }
        if (!connection.status.grantedScopes.includes('instagram_basic')) {
          problem(403, 'INSTAGRAM_MEDIA_PERMISSION', 'Grant Instagram media access to load posts and Reels.')
        }
        if (url.searchParams.get('kind') === 'cover') {
          const mediaId = url.searchParams.get('id') ?? ''
          if (!igId.test(mediaId)) problem(422, 'INVALID_MEDIA_ID', 'Select a valid Instagram post or Reel.')
          try {
            const cover = await options.meta.getMediaCover(connection.status.externalAccountId, mediaId,
              decryptAccessToken(connection.encryptedToken, options.encryptionKey))
            if (!cover) problem(404, 'MEDIA_UNAVAILABLE', 'The selected media is unavailable.')
            return cover
          } catch (error) {
            if (!(error instanceof MetaProviderError)) throw error
            problem(502, 'INSTAGRAM_MEDIA_UNAVAILABLE', 'Instagram could not load the selected post or Reel.')
          }
        }
        let remote: Awaited<ReturnType<typeof options.meta.getBusinessProfile>>
        try {
          remote = await options.meta.getBusinessProfile(connection.status.externalAccountId,
            decryptAccessToken(connection.encryptedToken, options.encryptionKey))
        } catch (error) {
          if (!(error instanceof MetaProviderError)) throw error
          const { httpStatus, metaErrorCode } = error.diagnostics
          if (metaErrorCode === 190) problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reauthorize Instagram to load posts and Reels.')
          if (httpStatus === 403 || metaErrorCode === 10 || metaErrorCode === 200) {
            problem(403, 'INSTAGRAM_MEDIA_PERMISSION', 'Instagram denied media access. Check the connected account’s permissions.')
          }
          problem(502, 'INSTAGRAM_MEDIA_UNAVAILABLE', 'Instagram could not load posts and Reels. Try again.')
        }
        const saved = await db.query<{id: string; products: string[]}>(`select m.external_media_id as id,array_agg(mp.product_id) as products
          from media_products mp join media_items m on (m.workspace_id,m.id)=(mp.workspace_id,mp.media_id)
          join channel_connections c on (c.workspace_id,c.id)=(m.workspace_id,m.connection_id)
          join catalog_products p on (p.workspace_id,p.id)=(mp.workspace_id,mp.product_id)
          where m.workspace_id=$1 and c.external_account_id=$2 and mp.account_id=$2 and p.archived_at is null group by m.external_media_id`,
        [workspace, connection?.status.externalAccountId ?? null])
        return remote.recentMedia.map(item => ({ ...item, products: saved.rows.find(row => row.id === item.id)?.products ?? [] }))
      }
      if (path === 'automation') {
        await authorize('POLICY_READ')
        return readiness(workspace)
      }
      if (path === 'chat-automations' || path === 'automations') {
        await authorize('METRICS_READ')
        return publishedAutomations(db, workspace, options.accounts, metricCutoff(url.searchParams.get('range')).cutoff)
      }
      const mediaRule = /^(comment|story)-automations\/([^/]+)$/.exec(path)
      if (mediaRule) {
        await authorize('POLICY_READ')
        return getMediaAutomation(db, workspace, mediaRule[2], mediaRule[1] === 'story' ? 'STORY_REPLY' : 'COMMENT_TO_DM')
      }
      if (path === 'chat-automations/draft') {
        await authorize('POLICY_READ')
        return latestDraft(db, workspace)
      }
      const chatAutomation = /^chat-automations\/([^/]+)$/.exec(path)
      if (chatAutomation) {
        await authorize('POLICY_READ')
        return getChatAutomation(db, workspace, chatAutomation[1])
      }
      if (path === 'queue') {
        await authorize('METRICS_READ')
        const { rows: [totals] } = await db.query<QueueTotals>(`select ${queueColumns}`, [workspace])
        return queueStatus(totals)
      }
      if (path === 'summary') {
        await authorize('METRICS_READ')
        const { range, cutoff } = metricCutoff(url.searchParams.get('range'))
        const chart = url.searchParams.get('activity') === '1'
        const timeZone = url.searchParams.get('timeZone') || 'UTC'
        const showPeak = !chart && url.searchParams.has('timeZone')
        if (chart || showPeak) {
          try { new Intl.DateTimeFormat('en', { timeZone }) } catch {
            problem(422, 'INVALID_TIME_ZONE', 'Select a valid time zone for activity.')
          }
        }
        type Live = QueueTotals & { attention: number; missingKnowledge: number; peakActivityHour?: number | null }
        const historical = `
          (select count(*)::int from reply_actions a where a.workspace_id=$1 and a.state='SENT' and a.inquiry_id is not null
            and ($2::timestamptz is null or a.sent_at >= $2)) as handled,
          (select count(*)::int from reply_actions a where a.workspace_id=$1 and a.state='SENT' and a.inquiry_id is not null
            and a.final_text like '%https://%' and ($2::timestamptz is null or a.sent_at >= $2)) as links,
          (select count(distinct i.id)::int from reply_actions a join sales_inquiries i
            on (i.workspace_id,i.id)=(a.workspace_id,a.inquiry_id)
            where a.workspace_id=$1 and a.state='SENT' and i.kind='COMMENT'
            and ($2::timestamptz is null or a.sent_at >= $2)) as "commentReplies",
          ${chart ? activityColumns : activityTotals},
          (select count(*)::int from reply_actions a where a.workspace_id=$1 and a.state='SENT'
            and ($2::timestamptz is null or a.sent_at >= $2) and exists (
              select 1 from sales_tracked_links l where (l.workspace_id,l.action_id)=(a.workspace_id,a.id))) as "trackedMessages",
          (select count(distinct a.id)::int from sales_link_opens o join sales_tracked_links l on l.id=o.link_id
            join reply_actions a on (a.workspace_id,a.id)=(l.workspace_id,l.action_id)
            where l.workspace_id=$1 and a.state='SENT' and ($2::timestamptz is null or (o.opened_at >= $2 and a.sent_at >= $2))) as "clickedMessages",
          (select coalesce(sum(case a.type when 'PRIVATE_REPLY' then 2 when 'DM_REPLY' then 3 else 0 end),0)::int from reply_actions a
            where a.workspace_id=$1 and a.state='SENT' and a.inquiry_id is not null and a.actor_clerk_user_id is null
            and ($2::timestamptz is null or a.sent_at >= $2)) as "timeSavedMinutes",
          (select count(*)::int from contacts where workspace_id=$1
            and ($2::timestamptz is null or first_seen_at >= $2)) as "newContacts",
          (select coalesce(sum(ai_calls),0)::int from sales_inquiries where workspace_id=$1
            and ($2::timestamptz is null or occurred_at >= $2)) as "aiCalls",
          (select coalesce(sum(ai_tokens),0)::int from sales_inquiries where workspace_id=$1
            and ($2::timestamptz is null or occurred_at >= $2)) as "aiTokens"`
        const live = `
          ${showPeak ? peakActivityHour + ',' : ''}
          (select count(*)::int from sales_conversations where workspace_id=$1 and state in ('MERCHANT_REVIEW_REQUIRED','DELIVERY_FAILED','HUMAN_HANDLING')) as attention,
          (select count(*)::int from sales_inquiries where workspace_id=$1 and state='REVIEW' and
            decision->>'reason_code' in ('MISSING_POLICY','MISSING_VERIFIED_FACT','VARIANT_NOT_VERIFIED','CATALOG_FACTS_STALE')
            and ($2::timestamptz is null or occurred_at >= $2)) as "missingKnowledge",
          ${queueColumns}`
        const params = [workspace, cutoff]
        // Chart totals and bars must come from the same snapshot. The shared
        // counts cache only holds period totals, independent of time zone.
        const loadTotals = async () => {
          if (chart) {
            type ChartRow = Omit<Counts, 'directMessages' | 'linkOpens'> & Live & { activity: MessageActivity[] }
            const { rows: [row] } = await db.query<ChartRow>(`select ${historical}, ${live}`, [...params, timeZone, range === '24h'])
            return {
              ...row,
              directMessages: row.activity.reduce((sum, point) => sum + point.directMessages, 0),
              linkOpens: row.activity.reduce((sum, point) => sum + point.linkOpens, 0),
            }
          }
          const liveParams = showPeak ? [...params, timeZone] : params
          if (!options.counts) return (await db.query<Counts & Live>(`select ${historical}, ${live}`, liveParams)).rows[0]
          const [counts, result] = await Promise.all([
            options.counts(workspace, range, async () => (await db.query<Counts>(`select ${historical}`, params)).rows[0]),
            db.query<Live>(`select ${live}`, liveParams),
          ])
          return { ...counts, ...result.rows[0] }
        }
        const [summary, automations, status] = await Promise.all([
          loadTotals(),
          url.searchParams.get('include') === 'automations' ? publishedAutomations(db, workspace, options.accounts, cutoff) : undefined,
          readiness(workspace),
        ])
        return {
          ...summary,
          automations,
          range,
          timeSavedFormula: '2 minutes per automated private reply to a comment + 3 minutes per automated direct message accepted by Meta',
          clickRate: summary.trackedMessages ? 100 * summary.clickedMessages / summary.trackedMessages : null,
          ...queueStatus(summary),
          readiness: status,
        }
      }
      const picture = /^contacts\/([^/]+)\/picture$/.exec(path)
      if (picture && uuid.test(picture[1])) {
        await authorize('INBOX_READ')
        return { profilePictureUrl: await contactPicture(workspace, picture[1]) }
      }
      if (path === 'contacts') {
        await authorize('INBOX_READ')
        return instagramContacts(db, workspace)
      }
      if (path === 'conversations') {
        await authorize('INBOX_READ')
        const state = url.searchParams.get('state')?.slice(0, 50) ?? ''
        const { rows } = await db.query(`select s.id,s.state,s.paused,s.last_inbound_at,c.username_snapshot as customer,p.name as product
          from sales_conversations s join contacts c on (c.workspace_id,c.id)=(s.workspace_id,s.contact_id)
          left join catalog_products p on (p.workspace_id,p.id)=(s.workspace_id,s.product_id)
          where s.workspace_id=$1 and ($2='' or s.state=$2) order by s.last_inbound_at desc,s.id limit 50 offset $3`, [workspace, state, page])
        return rows
      }
      const thread = /^conversations\/([^/]+)$/.exec(path)
      if (thread && uuid.test(thread[1])) {
        await authorize('INBOX_READ')
        const { rows: [conversation] } = await db.query(`select s.id,s.state,s.paused,c.username_snapshot as customer,p.name as product
          from sales_conversations s join contacts c on (c.workspace_id,c.id)=(s.workspace_id,s.contact_id)
          left join catalog_products p on (p.workspace_id,p.id)=(s.workspace_id,s.product_id)
          where s.workspace_id=$1 and s.id=$2`, [workspace, thread[1]])
        if (!conversation) problem(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.')
        const { rows } = await db.query(`select i.id,i.kind,i.body,i.occurred_at,i.state,i.decision,
          array(select json_build_object('delivery_type',a.type,'delivery',a.state,'error',a.last_error_code,
            'outbound',a.final_text,'attempts',a.attempts,'sent_at',a.sent_at,'provider_reply_id',a.provider_reply_id)
            from reply_actions a where (a.workspace_id,a.inquiry_id)=(i.workspace_id,i.id)
            order by a.type='PUBLIC_REPLY',a.created_at) as deliveries
          from sales_inquiries i
          where i.workspace_id=$1 and i.conversation_id=$2 order by i.occurred_at desc,i.id desc limit 51 offset $3`, [workspace, thread[1], page])
        const messages = rows.slice(0, 50)
        const olderOffset = rows.length > 50 && page < 1000 ? page + 50 : null
        const evidence = await db.query(`select id,name,sku,version,verified_at,facts from catalog_products
          where workspace_id=$1 and id=any($2::uuid[])`, [workspace, [...new Set(messages.flatMap(message => message.decision?.product_ids ?? []))]])
        // Keep the original single-delivery fields for older inbox clients.
        return { ...conversation, olderOffset, messages: messages.reverse().map(message => ({ ...message, ...message.deliveries[0] })), evidence: evidence.rows }
      }
    }
    if (request.method === 'POST') {
      if (path === 'website/approve' || path === 'website/disconnect') return command('KNOWLEDGE_MANAGE',
        (client, body, actor) => reviewWebsite(client,workspace,body,actor,path === 'website/disconnect'))
      if (path === 'catalog/website-preview' || path === 'catalog/feed-sync' || path === 'website/connect') {
        const session = await authorize('KNOWLEDGE_MANAGE')
        const value = decodeJson(await readBody(request, 4096))
        const now = Date.now()
        for (const [id, expires] of websiteRequests) if (expires <= now) websiteRequests.delete(id)
        if (websiteRequests.has(workspace) || websiteRequests.size >= 200 || websiteActive >= 3) {
          problem(429, 'WEBSITE_PREVIEW_RATE_LIMIT', 'Wait a moment before scanning another website.')
        }
        websiteRequests.set(workspace, now + 30_000)
        websiteActive++
        try {
          if (path === 'website/connect') return await connectWebsite(db,workspace,value,session.clerkUserId,requestId,{
            read: options.websiteReader, model: options.websiteModel,
            media: async () => {
              const connection = await options.connections.get(workspace)
              if (!connection?.encryptedToken || connection.status.state !== 'ACTIVE' || connection.status.requiresReauthorization ||
                !connection.status.grantedScopes.includes('instagram_basic')) return null
              const accountId = connection.status.externalAccountId
              const profile = await options.meta.getBusinessProfile(accountId, decryptAccessToken(connection.encryptedToken,options.encryptionKey))
              return { accountId, items: profile.recentMedia }
            },
          })
          if (path === 'catalog/website-preview') {
            const preview = await previewWebsiteCatalog(value, options.websiteReader)
            const existing = await db.query<{sku:string}>('select sku from catalog_products where workspace_id=$1 and sku=any($2::text[])',
              [workspace, preview.products.map(item => item.sku)])
            return { ...preview, existingSkus: existing.rows.map(row => row.sku) }
          }
          const snapshot = await readCatalogFeed(value, options.websiteReader)
          return await transaction(db, async client => {
            await client.query('select id from workspaces where id=$1 for no key update', [workspace])
            const result = await applyCatalogFeed(client, workspace, snapshot)
            await audit(client, workspace, session.clerkUserId, 'sales.catalog.feed-sync', workspace, requestId)
            return result
          })
        }
        finally { websiteActive-- }
      }
      if (path === 'comment-automations/publish' || path === 'story-automations/publish') return command('AUTOMATION_MANAGE', (client, body, actor) =>
        publishMediaAutomation(client, workspace, actor, body, options, path === 'story-automations/publish' ? 'STORY_REPLY' : 'COMMENT_TO_DM'))
      const mediaState = /^(comment|story)-automations\/([^/]+)\/(pause|resume)$/.exec(path)
      if (mediaState) return command('AUTOMATION_MANAGE', client =>
        changeMediaStatus(client, workspace, mediaState[2], mediaState[3] === 'resume', options, mediaState[1] === 'story' ? 'STORY_REPLY' : 'COMMENT_TO_DM'))
      if (path === 'chat-automations') return command('AUTOMATION_MANAGE', (client, body, actor) =>
        saveChatAutomation(client, workspace, actor, body))
      const chatUpdate = /^chat-automations\/([^/]+)$/.exec(path)
      if (chatUpdate) return command('AUTOMATION_MANAGE', (client, body, actor) =>
        saveChatAutomation(client, workspace, actor, body, chatUpdate[1]))
      const chatPublish = /^chat-automations\/([^/]+)\/publish$/.exec(path)
      if (chatPublish) return command('AUTOMATION_MANAGE', async (client, body) => {
        const rule = await publishChatAutomation(client, workspace, chatPublish[1], object(body).version, options.accounts)
        await subscribeMessages(workspace, rule.accountId)
        return rule
      })
      const chatState = /^chat-automations\/([^/]+)\/(pause|resume)$/.exec(path)
      if (chatState) return command('AUTOMATION_MANAGE', async client => {
        const rule = await setChatAutomationStatus(client, workspace, chatState[1], chatState[2] === 'pause' ? 'PAUSED' : 'PUBLISHED', options.accounts)
        if (chatState[2] === 'resume') await subscribeMessages(workspace, rule.accountId)
        return rule
      })
      const chatTest = /^chat-automations\/([^/]+)\/test$/.exec(path)
      if (chatTest) {
        await authorize('POLICY_READ')
        const automation = await getChatAutomation(db, workspace, chatTest[1])
        return simulateChatAutomation(automation, decodeJson(await readBody(request, 8000)))
      }
      const removal = /^(chat|comment|story)-automations\/([^/]+)\/delete$/.exec(path)
      if (removal) return command('AUTOMATION_MANAGE', async (client, body) => {
        if (object(body).confirmed !== true) problem(422, 'CONFIRM_DELETE', 'Confirm deletion of this automation.')
        await deleteAutomation(client, workspace, removal[2], removal[1] === 'story' ? 'STORY_REPLY' : removal[1] === 'comment' ? 'COMMENT_TO_DM' : 'INCOMING_MESSAGE')
        return null
      })
      const chatDuplicate = /^chat-automations\/([^/]+)\/duplicate$/.exec(path)
      if (chatDuplicate) return command('AUTOMATION_MANAGE', (client, _body, actor) =>
        duplicateChatAutomation(client, workspace, actor, chatDuplicate[1]))
      if (path === 'catalog') return command('KNOWLEDGE_MANAGE', (client, body) => saveProduct(client, workspace, body))
      if (path === 'catalog/import') return command('KNOWLEDGE_MANAGE', async (client, value) => {
        if (!Array.isArray(value) || !value.length || value.length > 50) problem(422, 'INVALID_IMPORT', 'Import between one and fifty products.')
        const items = []
        for (const item of value) items.push(await saveProduct(client, workspace, item))
        return { imported: items.length }
      })
      const update = /^catalog\/([^/]+)(\/archive)?$/.exec(path)
      if (update && uuid.test(update[1])) return command('KNOWLEDGE_MANAGE', async (client, body) => {
        if (!update[2]) return saveProduct(client, workspace, body, update[1])
        const archived = await client.query(`update catalog_products set archived_at=now(),updated_at=now(),version=version+1
          where workspace_id=$1 and id=$2 and archived_at is null`, [workspace, update[1]])
        if (!archived.rowCount) problem(404, 'PRODUCT_NOT_FOUND', 'Active product not found.')
        return null
      })
      if (path === 'knowledge') return command('KNOWLEDGE_MANAGE', async (client, value, actor) => {
        await saveKnowledge(client, workspace, actor, value)
        return knowledge(client, workspace)
      })
      if (path === 'media/mapping') {
        await authorize('KNOWLEDGE_MANAGE')
        // Verify ownership with the connected account before acquiring the transaction lock.
        const connection = await options.connections.get(workspace)
        const profile = connection?.status.state === 'ACTIVE' && !connection.status.requiresReauthorization && connection.encryptedToken
          ? await options.meta.getBusinessProfile(connection.status.externalAccountId, decryptAccessToken(connection.encryptedToken, options.encryptionKey)) : null
        return command('KNOWLEDGE_MANAGE', async (client, value, actor) => {
          const { mediaId, productIds } = object(value)
          if (typeof mediaId !== 'string' || !igId.test(mediaId) || !Array.isArray(productIds) ||
            productIds.length > 20 || !productIds.every(id => typeof id === 'string' && uuid.test(id)) ||
            new Set(productIds).size !== productIds.length) problem(422, 'INVALID_MAPPING', 'Select a valid post and up to twenty products.')
          const item = profile?.recentMedia.find(item => item.id === mediaId)
          const owned = await client.query<{id:string}>(`select id from channel_connections where workspace_id=$1 and state='ACTIVE' and external_account_id=$2`,
            [workspace, connection?.status.externalAccountId ?? null])
          if (!item || !owned.rows[0]) problem(404, 'MEDIA_NOT_FOUND', 'Select media from the connected Instagram account.')
          const media = await client.query<{id:string}>(`insert into media_items (workspace_id,connection_id,external_media_id,media_type,permalink,caption_excerpt,published_at)
            values ($1,$2,$3,$4,$5,$6,$7) on conflict (connection_id,external_media_id) do update set
            permalink=excluded.permalink,caption_excerpt=excluded.caption_excerpt,published_at=excluded.published_at returning id`,
          [workspace, owned.rows[0].id, mediaId, item.mediaType, item.permalink, item.caption, item.publishedAt])
          const products = await client.query(`select id from catalog_products where workspace_id=$1 and id=any($2::uuid[]) and archived_at is null`, [workspace, productIds])
          if (products.rowCount !== productIds.length) problem(404, 'PRODUCT_NOT_FOUND', 'One or more products are unavailable.')
          await client.query('delete from media_products where workspace_id=$1 and media_id=$2', [workspace, media.rows[0].id])
          await client.query(`insert into media_products (workspace_id,media_id,product_id,confirmed_by,account_id)
            select $1,$2,unnest($3::uuid[]),$4,$5`, [workspace, media.rows[0].id, productIds, actor, connection?.status.externalAccountId])
          return { mediaId, productIds }
        })
      }
      if (path === 'automation') return command('AUTOMATION_MANAGE', async (client, body) => {
        const enabled = object(body).enabled
        if (typeof enabled !== 'boolean') problem(422, 'INVALID_INPUT', 'Expected an enabled setting.')
        if (enabled && !(await readiness(workspace)).ready) problem(409, 'SALES_NOT_READY', 'Resolve the account readiness checks first.')
        if (enabled) await subscribeMessages(workspace)
        await client.query('update workspaces set is_automation_enabled=$2,version=version+1,updated_at=now() where id=$1', [workspace, enabled])
        return { enabled }
      })
      if (path === 'preview' || path === 'preview/ai') {
        await authorize(path === 'preview/ai' ? 'KNOWLEDGE_MANAGE' : 'DRAFT_CREATE')
        const value = object(decodeJson(await readBody(request, 8000)))
        const text = inputText(value.text, 'inquiry', 2500, true)
        const media = value.mediaId === undefined || value.mediaId === '' ? null : inputText(value.mediaId, 'media ID', 30, true)
        if (media && !igId.test(media)) problem(422, 'INVALID_INPUT', 'Enter a valid Instagram media ID.')
        const input = { ...await loadSalesInput(db, workspace, text, media), directMessage: !media }
        if (path === 'preview') return decide(input)
        if (!options.model) problem(409, 'MODEL_NOT_CONFIGURED', 'The AI provider is not configured. Use the free catalog preview instead.')
        if (value.confirmed !== true) problem(422, 'AI_TEST_CONFIRMATION', 'Confirm this limited test may call the configured AI provider.')
        const now = Date.now()
        for (const [id, expiry] of modelTests) if (expiry <= now) modelTests.delete(id)
        // Small bounded, operator-initiated diagnostic budget, independent of
        // live automation. The actual decision code may skip the paid call.
        if (modelTests.has(workspace) || modelTests.size >= 20) problem(429, 'AI_PREVIEW_RATE_LIMIT', 'Wait before running another AI provider test.')
        modelTests.set(workspace, now + 3_600_000)
        const generated = await generateDecision(input, options.model)
        if (!generated.calls) modelTests.delete(workspace)
        return generated
      }
      const control = /^conversations\/([^/]+)\/control$/.exec(path)
      if (control && uuid.test(control[1])) return command('THREAD_AUTOMATION_PAUSE', async (client, body) => {
        const action = object(body).action
        if (action !== 'pause' && action !== 'resume' && action !== 'resolve') problem(422, 'INVALID_INPUT', 'Select a valid conversation action.')
        const result = await client.query(`update sales_conversations set paused=$3,state=$4,updated_at=now() where workspace_id=$1 and id=$2`,
          [workspace, control[1], action !== 'resume', action === 'pause' ? 'HUMAN_HANDLING' : action === 'resolve' ? 'RESOLVED' : 'AI_HANDLING'])
        if (!result.rowCount) problem(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.')
        if (action !== 'resume') {
          await client.query(`update automation_executions e set status='FAILED',error_code='MERCHANT_PAUSED',completed_at=now(),updated_at=now()
            from sales_inquiries i where i.workspace_id=$1 and i.conversation_id=$2 and i.state='READY'
            and i.decision->>'reason_code'='PUBLISHED_COMMENT_AUTOMATION' and e.workspace_id=i.workspace_id
            and e.current_step_id=i.id::text and e.automation_id::text=i.decision->>'automation_id' and e.status='RUNNING'`, [workspace, control[1]])
          await client.query(`update sales_inquiries set state=case when decision->>'reason_code'='PUBLISHED_COMMENT_AUTOMATION'
            then 'IGNORED' else 'REVIEW' end,updated_at=now()
            where workspace_id=$1 and conversation_id=$2 and state='READY'`, [workspace, control[1]])
          await client.query(`update reply_actions a set state='CANCELLED',last_error_code='MERCHANT_PAUSED',updated_at=now()
            from sales_inquiries i where (i.workspace_id,i.id)=(a.workspace_id,a.inquiry_id)
            and i.workspace_id=$1 and i.conversation_id=$2 and a.state in ('PENDING','RETRYABLE_FAILURE','CLAIMED')`, [workspace, control[1]])
        }
        return null
      })
      const deletion = /^conversations\/([^/]+)\/delete$/.exec(path)
      if (deletion && uuid.test(deletion[1])) return command('DATA_DELETE', async (client, body) => {
        if (object(body).confirmed !== true) problem(422, 'CONFIRM_DELETE', 'Confirm deletion of this conversation.')
        const { rows: [thread] } = await client.query<{contact_id:string}>(`select contact_id from sales_conversations
          where workspace_id=$1 and id=$2 for update`, [workspace, deletion[1]])
        if (!thread) problem(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.')
        await client.query(`update webhook_receipts r set encrypted_body='',expires_at=now(),external_event_id=null
          from sales_inquiries i where (r.workspace_id,r.id)=(i.workspace_id,i.receipt_id) and i.workspace_id=$1 and i.conversation_id=$2`,
        [workspace, deletion[1]])
        await client.query('delete from sales_conversations where workspace_id=$1 and id=$2', [workspace, deletion[1]])
        await client.query(`delete from contacts c where c.workspace_id=$1 and c.id=$2
          and not exists (select 1 from sales_conversations where workspace_id=$1 and contact_id=$2)
          and not exists (select 1 from comment_threads where workspace_id=$1 and contact_id=$2)
          and not exists (select 1 from comments where workspace_id=$1 and contact_id=$2)`, [workspace, thread.contact_id])
        return null
      })
      const review = /^inquiries\/([^/]+)\/review$/.exec(path)
      if (review && uuid.test(review[1])) return command('DRAFT_APPROVE', async (client, value, actor) => {
        const { action, text } = object(value)
        if (action !== 'reject' && action !== 'approve') problem(422, 'INVALID_INPUT', 'Choose approve or reject.')
        const { rows: [inquiry] } = await client.query<{id:string;workspace_id:string;kind:'COMMENT'|'DM';decision:SalesDecision;paused:boolean;account_id:string}>(
          `select i.id,i.workspace_id,i.kind,i.decision,s.paused,s.account_id from sales_inquiries i join sales_conversations s
          on (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id) where i.workspace_id=$1 and i.id=$2 and i.state='REVIEW' for update of i,s`, [workspace, review[1]])
        if (!inquiry) problem(409, 'REVIEW_UNAVAILABLE', 'Refresh the inbox to see the latest status.')
        if (action === 'approve') {
          if (inquiry.paused || !options.accounts.has(inquiry.account_id)) problem(409, 'SENDING_PAUSED', 'Resume the conversation and verify sending readiness.')
          if (typeof text !== 'string' || !validEditedReply(text, inquiry.decision?.reply_text ?? '')) problem(422, 'UNVERIFIED_EDIT', 'Keep verified content intact. You can add an approved greeting.')
          const existing = await client.query('select 1 from reply_actions where workspace_id=$1 and inquiry_id=$2', [workspace, inquiry.id])
          if (existing.rowCount) problem(409, 'REVIEW_UNAVAILABLE', 'This inquiry already has a recorded delivery action.')
          await queueSalesReply(client, inquiry, text, actor)
        }
        await client.query('update sales_inquiries set state=$3,updated_at=now() where workspace_id=$1 and id=$2',
          [workspace, inquiry.id, action === 'approve' ? 'READY' : 'REJECTED'])
        return action === 'approve' ? inquiry.kind : null
      }).then(channel => {
        if (channel === 'DM' || channel === 'COMMENT') options.wake?.[channel].notify()
        return null
      })
    }
    return problem(404, 'NOT_FOUND', 'Not found.')
  }
}
