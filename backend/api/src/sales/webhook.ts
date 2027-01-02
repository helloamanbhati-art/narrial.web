import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { MetaConfig } from '../meta/config.js'
import { encryptAccessToken } from '../meta/token-encryption.js'
import { hasNewerMessage, igId, object, problem, transaction, type Database } from './db.js'
import { executePublishedChatAutomation } from '../automations/chat-execution.js'
import { executePublishedComment } from '../automations/comment-execution.js'

export type QueueSignals = Record<'DM' | 'COMMENT', { notify(): void }>

type InstagramEvent = {
  account: string
  customer: string
  username: string | null
  id: string
  kind: 'COMMENT' | 'DM' | 'ECHO'
  media: string | null
  mediaType?: string
  storyId?: string
  body: string
  time: Date
}

function list(value: unknown): unknown[] { return Array.isArray(value) ? value : [] }
function id(value: unknown): string | null { return typeof value === 'string' && igId.test(value) ? value : null }
function username(value: unknown): string | null { return typeof value === 'string' && /^[\w.]{1,100}$/.test(value) ? value : null }
function timestamp(value: unknown, multiply: number, now: number): Date | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value * multiply < 1 ||
      value * multiply > now + 60_000 || value * multiply < now - 8 * 86_400_000) return null
  return new Date(value * multiply)
}
function body(value: unknown): string | null {
  if (typeof value !== 'string' || value.includes('\u0000')) return null
  return value.trim().slice(0, 2500) || null
}

// Unified Login notification examples: developers.facebook.com/documentation/instagram-platform/webhooks/examples
export function normalizeInstagram(payload: unknown, now = Date.now()): InstagramEvent[] {
  const events: InstagramEvent[] = []
  for (const envelope of Array.isArray(payload) ? payload : [payload]) {
    if (object(envelope).object !== 'instagram') continue
    for (const raw of list(object(envelope).entry)) {
      const entry = object(raw)
      const account = id(entry.id)
      if (!account) continue
      const commentTime = timestamp(entry.time, 1000, now) ?? timestamp(entry.time, 1, now)
      const changes = list(entry.changes).map(object)
      for (const change of changes) {
        const value = object(change.value)
        const from = object(value.from)
        const media = object(value.media)
        const author = id(from.id)
        const comment = id(value.comment_id ?? value.id)
        const mediaId = id(media.id)
        const text = body(value.text)
        if (change.field !== 'comments' || !commentTime || !author || author === account || author === value.self_ig_scoped_id || value.parent_id ||
            !comment || !mediaId || !text || media.ad_id || value.is_deleted === true || value.is_echo === true ||
            (value.verb !== undefined && value.verb !== 'add') ||
            (media.media_product_type && !['REELS', 'FEED'].includes(String(media.media_product_type)))) continue
        events.push({ account, customer: author, username: username(from.username),
          id: comment, kind: 'COMMENT', media: mediaId, mediaType: media.media_product_type === 'REELS' ? 'REELS' : 'POST', body: text, time: commentTime })
      }
      for (const rawMessage of [...list(entry.messaging), ...changes.filter(change => change.field === 'messages').map(change => change.value)]) {
        const value = object(rawMessage)
        const message = object(value.message)
        const sender = id(object(value.sender).id)
        const recipient = id(object(value.recipient).id)
        const time = timestamp(value.timestamp, 1, now)
        const text = body(message.text)
        const echo = sender === account && recipient !== account
        const messageId = message.mid
        if (!sender || !recipient || !time || !text || typeof messageId !== 'string' || !/^[\w.+=:/-]{1,240}$/.test(messageId) ||
          message.is_self || message.is_deleted || message.is_unsupported || message.admin_text ||
          (!echo && (recipient !== account || sender === account || message.is_echo))) continue
        const storyId = !echo && id(object(object(message.reply_to).story).id)
        const media = storyId || list(message.attachments).map(item => id(object(object(item).payload).ig_post_media_id)).find(Boolean) || null
        events.push({ account, customer: echo ? recipient : sender, username: echo ? null : username(object(value.sender).username),
          id: messageId, kind: echo ? 'ECHO' : 'DM', media, ...(storyId ? { storyId } : {}), body: text, time })
      }
    }
  }
  if (events.length > 1000) problem(413, 'TOO_MANY_EVENTS', 'Webhook batch exceeds the limit.')
  return events
}

export function matchesSecret(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function webhookChallenge(params: URLSearchParams, config: MetaConfig) {
  const challenge = params.get('hub.challenge') ?? ''
  const token = params.get('hub.verify_token') ?? ''
  return params.get('hub.mode') === 'subscribe' && /^\d{1,30}$/.test(challenge) &&
    matchesSecret(token, config.webhookVerifyToken) ? challenge : null
}

export async function readBody(request: IncomingMessage, maximum = 256_000): Promise<Buffer> {
  const parts: Buffer[] = []
  let length = 0
  // Prevent terminating the socket before the HTTP handler can return its error.
  const input = request.iterator({ destroyOnReturn: false })
  for await (const part of input) {
    const chunk = Buffer.isBuffer(part) ? part : Buffer.from(part)
    length += chunk.length
    if (length > maximum) {
      request.resume()
      problem(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.')
    }
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}

export function decodeJson(bytes: Buffer): unknown {
  try { return JSON.parse(bytes.toString('utf8')) as unknown } catch { return problem(422, 'INVALID_JSON', 'Expected JSON.') }
}

export async function acceptWebhook(db: Database, config: MetaConfig, signature: unknown, bytes: Buffer, wake?: QueueSignals) {
  const expected = 'sha256=' + createHmac('sha256', config.appSecret).update(bytes).digest('hex')
  if (typeof signature !== 'string' || !matchesSecret(signature, expected)) {
    problem(403, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature did not match.')
  }
  const events = normalizeInstagram(decodeJson(bytes))
  const { matched, dms } = await storeInstagramEvents(db, config.tokenEncryptionKey, events, undefined, wake)
  console.info(JSON.stringify({ event: 'instagram_webhook', accepted: events.length, dms,
    comments: events.filter(e => e.kind === 'COMMENT').length, matched }))
}

// Only called with authenticated Graph reads. Reuse the receipt key, but
// record the true source and never pass a fetched comment to catalog automation.
export async function storeGraphComments(db: Database, key: Uint8Array, account: string, connection: string,
  comments: { time: number; id: unknown; from: unknown; text: unknown; media: unknown }[], wake?: QueueSignals['COMMENT']) {
  const now = Date.now()
  const entry = comments.filter(row => row.time >= now - 5 * 60_000 && row.time <= now).map(row => ({
    id: account, time: row.time, changes: [{ field: 'comments', value: row }],
  }))
  return (await storeInstagramEvents(db, key, normalizeInstagram({ object: 'instagram', entry }, now), connection, { COMMENT: wake })).matched
}

// Graph reads and signed notifications share a receipt key. Never import older
// conversation history or leave unmatched Graph messages for the catalog worker.
export async function storeGraphMessages(db: Database, key: Uint8Array, account: string, connection: string, messaging: unknown[], wake?: QueueSignals['DM']) {
  const now = Date.now()
  const events = normalizeInstagram({ object: 'instagram', entry: [{ id: account, messaging }] }, now)
    .filter(event => event.kind === 'DM' && +event.time >= now - 5 * 60_000 && +event.time <= now)
  return (await storeInstagramEvents(db, key, events, connection, { DM: wake })).dms
}

const skipRecovery = Symbol('event no longer eligible')

async function storeInstagramEvents(db: Database, encryptionKey: Uint8Array, events: InstagramEvent[], graphConnection?: string, wake?: Partial<QueueSignals>) {
  let matched = 0
  let dms = 0
  for (const event of events) {
    const queued = await transaction(db, async client => {
      const { rows: [connection] } = await client.query<{ id: string; workspace_id: string; retention_days: number; account_username: string | null }>(
        `select c.id,c.workspace_id,w.retention_days,c.account_username from channel_connections c join workspaces w on w.id=c.workspace_id
         where provider='INSTAGRAM' and external_account_id=$1 and state='ACTIVE' for share of c`, [event.account])
      if (!connection || (graphConnection && connection.id !== graphConnection) ||
          (event.username && event.username.toLowerCase() === connection.account_username?.toLowerCase())) return
      const workspace = connection.workspace_id
      const key = createHash('sha256').update(JSON.stringify([connection.id, event.account, event.kind, event.id])).digest('hex')
      if (event.kind === 'ECHO') {
        // The delivery transaction locks the conversation until the provider result is recorded.
        await client.query('select id from workspaces where id=$1 for no key update', [workspace])
        const existing = await client.query<{id: string}>(`select s.id from sales_conversations s join contacts c
          on (c.workspace_id,c.id)=(s.workspace_id,s.contact_id)
          where s.workspace_id=$1 and s.connection_id=$2 and s.account_id=$3 and c.external_user_id=$4 for update of s`,
        [workspace, connection.id, event.account, event.customer])
        if (!existing.rows[0]) return
        const ours = await client.query('select 1 from reply_actions where workspace_id=$1 and provider_reply_id=$2', [workspace, event.id])
        if (ours.rowCount) return
        const received = await client.query<{id:string}>(`insert into webhook_receipts
          (workspace_id,provider,deduplication_key,external_event_id,signature_valid,encrypted_body,expires_at,processing_state,processed_at)
          values ($1,'INSTAGRAM',$2,$3,true,$4,now()+make_interval(days=>$5),'PROCESSED',now())
          on conflict (provider,deduplication_key) do nothing returning id`,
        [workspace, key, event.id,
          JSON.stringify(encryptAccessToken(JSON.stringify(event), encryptionKey)), connection.retention_days])
        if (!received.rows[0]) return
        await client.query(`insert into sales_inquiries (workspace_id,conversation_id,receipt_id,kind,provider_id,body,occurred_at,state)
          values ($1,$2,$3,'HUMAN',$4,$5,$6,'HUMAN')`, [workspace, existing.rows[0].id, received.rows[0].id, event.id, event.body, event.time])
        await client.query(`update sales_conversations set paused=true,state='HUMAN_HANDLING',updated_at=now()
          where workspace_id=$1 and id=$2`, [workspace, existing.rows[0].id])
        return
      }
      const receipt = await client.query<{id: string}>(`insert into webhook_receipts
        (workspace_id,provider,deduplication_key,external_event_id,signature_valid,encrypted_body,expires_at)
        values ($1,'INSTAGRAM',$2,$3,$6,$4,now()+make_interval(days=>$5))
        on conflict (provider,deduplication_key) do nothing returning id`,
      [workspace, key, event.id, JSON.stringify(encryptAccessToken(JSON.stringify(event), encryptionKey)), connection.retention_days, !graphConnection])
      if (!receipt.rows[0]) return
      // Serialize queueing with publish and pause before locking the conversation.
      await client.query('select id from workspaces where id=$1 for no key update', [workspace])
      const contact = await client.query<{id: string; username_snapshot: string | null}>(`insert into contacts
        (workspace_id,connection_id,external_user_id,username_snapshot,first_seen_at,last_seen_at)
        values ($1,$2,$3,$4,$5,$5) on conflict (connection_id,external_user_id) do update
        set first_seen_at=least(contacts.first_seen_at,excluded.first_seen_at),
        last_seen_at=greatest(contacts.last_seen_at,excluded.last_seen_at),
        username_snapshot=case when contacts.username_snapshot is null or excluded.last_seen_at>=contacts.last_seen_at
          then coalesce(excluded.username_snapshot,contacts.username_snapshot) else contacts.username_snapshot end returning id,username_snapshot`,
      [workspace, connection.id, event.customer, event.username, event.time])
      const thread = await client.query<{id: string; paused: boolean; last_inbound_at: Date}>(`insert into sales_conversations
        (workspace_id,connection_id,account_id,contact_id,last_inbound_at) values ($1,$2,$3,$4,$5)
        on conflict (connection_id,account_id,contact_id) do update set
        last_inbound_at=greatest(sales_conversations.last_inbound_at,excluded.last_inbound_at),updated_at=now() returning id,paused,last_inbound_at`,
      [workspace, connection.id, event.account, contact.rows[0].id, event.time])
      if (graphConnection && event.kind === 'DM' && +thread.rows[0].last_inbound_at > +event.time &&
          await hasNewerMessage(client, workspace, thread.rows[0].id, event.time)) throw skipRecovery
      const inquiry = await client.query<{id: string}>(`insert into sales_inquiries
        (workspace_id,conversation_id,receipt_id,kind,provider_id,media_id,body,occurred_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [workspace, thread.rows[0].id, receipt.rows[0].id, event.kind, event.id, event.media, event.body, event.time])
      const chat = event.kind === 'DM' && !thread.rows[0].paused && await executePublishedChatAutomation(client, {
        workspaceId: workspace, connectionId: connection.id, conversationId: thread.rows[0].id,
        inquiryId: inquiry.rows[0].id, receiptId: receipt.rows[0].id, providerEventId: event.id,
        accountId: event.account, username: event.username ?? contact.rows[0].username_snapshot,
        body: event.body, storyId: event.storyId, occurredAt: event.time, recoveredMessageTime: graphConnection ? event.time : null,
      })
      const triggered = event.kind === 'COMMENT' && event.media && !thread.rows[0].paused && await executePublishedComment(client, {
        workspace, connection: connection.id, account: event.account, conversation: thread.rows[0].id,
        inquiry: inquiry.rows[0].id, receipt: receipt.rows[0].id, comment: event.id, media: event.media, body: event.body, time: event.time,
      })
      if (graphConnection && !triggered && !chat) throw skipRecovery
      if (event.kind === 'COMMENT') await client.query(`insert into media_items (workspace_id,connection_id,external_media_id,media_type)
        values ($1,$2,$3,$4) on conflict (connection_id,external_media_id) do nothing`, [workspace, connection.id, event.media, event.mediaType])
      return { kind: event.kind, triggered: Boolean(triggered) }
    }).catch(error => {
      if (error !== skipRecovery) throw error
    })
    // Wake after each commit, even if later events in the batch stall or fail.
    if (!queued) continue
    if (queued.kind === 'DM') dms++
    else if (queued.triggered) matched++
    // Unmatched comments can still require a standalone catalog decision.
    wake?.[queued.kind]?.notify()
  }
  return { matched, dms }
}
