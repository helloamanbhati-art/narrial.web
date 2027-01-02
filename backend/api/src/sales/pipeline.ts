import type { CatalogProduct, SalesDecision, StoryAutomation } from '@narrial/contracts'
import type { createMetaClient, SalesSendResult } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import { fresh, freshnessMs, knowledge } from './catalog.js'
import { hasNewerMessage, transaction, uuid, type Database, type Db } from './db.js'
import { generateDecision, type SalesModel } from './model.js'
import { salesPromptVersion } from './instructions.js'
import { salesUrls, trackReplyLinks } from './tracked-links.js'
import { storySteps } from '../automations/media-automations.js'
import { checkCommentSend, queueCommentAction } from '../automations/comment-execution.js'
import { parseChatAutomationConfig, salesScopes } from '../automations/chat-automations.js'

type MetaDelivery = Pick<ReturnType<typeof createMetaClient>, 'getSalesComment' | 'sendSalesMessage'>
type Inquiry = { id: string; workspace_id: string; conversation_id: string; receipt_id: string; kind: 'COMMENT' | 'DM';
  provider_id: string; media_id: string | null; body: string; occurred_at: Date; state: string
  decision: (SalesDecision & { automation_id?: string; automation_version?: number; story_prompt?: boolean }) | null }
type Conversation = { id: string; account_id: string; connection_id: string; product_id: string | null; variant: SalesDecision['variant'];
  paused: boolean; state: string; last_inbound_at: Date }
const hour = 3_600_000

export function allowedAccounts(env: NodeJS.ProcessEnv) {
  return new Set((env.NARRIAL_SALES_SEND_ACCOUNTS ?? '').split(',').map(id => id.trim()).filter(Boolean))
}

export async function loadSalesInput(db: Db, workspace: string, text: string, media: string | null, conversation?: Conversation, history: string[] = [], lastReply?: SalesDecision) {
  const account = conversation?.account_id ?? null
  const connection = conversation?.connection_id ?? null
  const previous = conversation?.product_id ?? null
  const mapped = media ? await db.query<{product_id: string | null; caption: string | null}>(`select mp.product_id,m.caption_excerpt as caption
    from media_items m join channel_connections c on (c.workspace_id,c.id)=(m.workspace_id,m.connection_id)
    left join media_products mp on (mp.workspace_id,mp.media_id)=(m.workspace_id,m.id) and mp.account_id=c.external_account_id
    where m.workspace_id=$1 and m.external_media_id=$2 and ($3::uuid is null or m.connection_id=$3)
    and ($4::text is null or c.external_account_id=$4) order by mp.product_id limit 20`, [workspace, media, connection, account]) : { rows: [] }
  const mappings = mapped.rows.flatMap(row => row.product_id ? [row.product_id] : [])
  const words = (text + ' ' + (mapped.rows[0]?.caption ?? '')).toLowerCase().match(/[\p{L}\p{N}-]{3,}/gu)?.slice(0, 24) ?? []
  const { rows } = await db.query<CatalogProduct & { facts: CatalogProduct }>(`select id,sku,name,category,version,verified_at,archived_at,facts
    from catalog_products where workspace_id=$1 and (archived_at is null or id=any($2::uuid[]))
    order by (id=any($2::uuid[])) desc,(id=$3::uuid) desc nulls last,(id=any($7::uuid[])) desc,
    (sku=any($4::text[]) or strpos($5, facts->>'url')>0) desc,
    (select count(*) from unnest($6::text[]) t(word) where strpos(lower(name || ' ' || category || ' ' ||
      coalesce(facts->>'description','') || ' ' || coalesce(facts->>'attributes','')),t.word)>0) desc,
    verified_at desc nulls last,id limit 100`, [workspace, mappings, previous, words.map(word => word.toUpperCase()), text, words, lastReply?.product_ids ?? []])
  return {
    text, catalog: rows.map(({ facts, ...row }) => ({ ...facts, ...row })), mapped: mappings,
    previous, priorVariant: conversation?.variant, history, lastReply, hasMedia: Boolean(media), caption: mapped.rows[0]?.caption ?? undefined,
    knowledge: await knowledge(db, workspace, true),
  }
}

export async function processSalesInquiry(db: Database, model?: SalesModel, dmAccounts?: ReadonlySet<string>): Promise<boolean> {
  return transaction(db, async client => {
    const { rows: [event] } = await client.query<Inquiry>(`select i.* from sales_inquiries i
      where i.state='QUEUED' and ($1::text[] is null or (i.kind='DM' and exists (
        select 1 from sales_conversations s where (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id) and s.account_id=any($1))))
      and not exists (select 1 from sales_inquiries older where older.conversation_id=i.conversation_id
      and ($1::text[] is null or older.kind='DM')
      and older.state='QUEUED' and (older.occurred_at,older.id)<(i.occurred_at,i.id))
      order by i.created_at limit 1 for update of i skip locked`, [dmAccounts ? [...dmAccounts] : null])
    if (!event) return false
    const workspace = event.workspace_id
    const { rows: [settings] } = await client.query<{is_automation_enabled: boolean}>(`select is_automation_enabled from workspaces where id=$1 for no key update`, [workspace])
    const { rows: [conversation] } = await client.query<Conversation>(`select * from sales_conversations where workspace_id=$1 and id=$2 for update`, [workspace, event.conversation_id])
    // A newer message supersedes this one. Preserve its text for the next turn
    // without ranking the entire catalog or consulting the model for this turn.
    if (await superseded(client, event, conversation)
      || (event.kind === 'DM' && Date.now() - +new Date(event.occurred_at) >= 24 * hour)) {
      await recordDecision(client, event, 'IGNORED', { intent: 'unrelated', action: 'no_reply', product_ids: [], fact_references: [],
        reply_text: '', reason_code: 'SUPERSEDED_EVENT', evidence: salesPromptVersion }, 0, 0)
      return true
    }
    const previous = await client.query<{body: string; kind: string; reply: string | null; decision: SalesDecision | null; occurred_at: Date; media_id: string | null}>(`select i.body,i.kind,i.decision,i.occurred_at,i.media_id,a.final_text as reply
      from sales_inquiries i left join reply_actions a on (a.workspace_id,a.inquiry_id)=(i.workspace_id,i.id) and a.state='SENT' and a.type<>'PUBLIC_REPLY'
      where i.workspace_id=$1 and i.conversation_id=$2 and i.occurred_at<$3 and i.occurred_at >= $3::timestamptz-interval '24 hours'
      order by i.occurred_at desc limit 6`, [workspace, conversation.id, event.occurred_at])
    const turns = event.media_id ? [] : previous.rows
    // If several DMs arrived before processing, answer the fragments together once.
    const fragments = [event.body]
    while (event.kind === 'DM' && turns[0]?.kind === 'DM' && !turns[0].media_id &&
      turns[0].decision?.reason_code === 'SUPERSEDED_EVENT' && +new Date(event.occurred_at) - +new Date(turns[0].occurred_at) < 30_000) {
      fragments.unshift(turns.shift()!.body)
    }
    const lastTurn = turns.find(row => row.reply || row.kind === 'HUMAN' || row.media_id)
    const lastReply = lastTurn?.reply ? lastTurn.decision ?? undefined : undefined
    const input = await loadSalesInput(client, workspace, fragments.join('\n'), event.media_id,
      turns.length ? conversation : { ...conversation, product_id: null, variant: undefined },
      turns.reverse().flatMap(row => [`${row.kind === 'HUMAN' ? 'Merchant' : 'Customer'}: ${row.body}`, ...(row.reply ? [`Assistant: ${row.reply}`] : [])]), lastReply)
    const withinBudget = async () => {
      const { rows: [usage] } = await client.query<{ calls: number; tokens: number }>(`select coalesce(sum(ai_calls),0)::int as calls,
        coalesce(sum(ai_tokens),0)::int as tokens from sales_inquiries where workspace_id=$1 and created_at>now()-interval '1 day'`, [workspace])
      return usage.calls < 100 && usage.tokens < 150_000
    }
    const generated = await generateDecision({ ...input, directMessage: event.kind === 'DM' },
      !conversation.paused && settings.is_automation_enabled ? model : undefined, withinBudget)
    const decision = { ...generated.decision, evidence: salesPromptVersion, ...(event.media_id ? { media_mapping: input.mapped } : {}) }
    const tooLong = Buffer.byteLength(decision.reply_text) > 1000
    const approval = input.knowledge.business.approvalRequired || !settings.is_automation_enabled || conversation.paused
    const sending = !tooLong && ['reply', 'recommend', 'clarify'].includes(decision.action) && Boolean(decision.reply_text)
    const state = decision.action === 'no_reply' ? 'IGNORED' : !sending || approval ? 'REVIEW' : 'READY'
    await recordDecision(client, event, state,
      tooLong ? { ...decision, action: 'handoff', reason_code: 'REPLY_TOO_LONG', reply_text: '' } : decision,
      generated.calls, generated.tokens)
    if (state !== 'IGNORED') {
      const product = decision.product_ids[0]
      // Remember a confirmed item across follow-ups. A new Reel never inherits an unrelated item.
      const remember = product && decision.product_ids.length === 1 && (['reply','handoff'].includes(decision.action) || decision.reason_code === 'VARIANT_CLARIFICATION') &&
        input.catalog.some(item => item.id === product)
      await client.query(`update sales_conversations set product_id=case when $3 then $4::uuid when $5 then null else product_id end,
        variant=case when $3 then $6::jsonb when $5 then null else variant end,
        state=case when paused then state else $7 end,updated_at=now() where workspace_id=$1 and id=$2`,
      [workspace, conversation.id, Boolean(remember), product ?? null, !input.previous || decision.reason_code === 'PRODUCT_CLARIFICATION' || decision.action === 'recommend', JSON.stringify(decision.variant ?? null),
        state === 'REVIEW' ? 'MERCHANT_REVIEW_REQUIRED' : decision.action === 'clarify' ? 'AWAITING_CLARIFICATION' : 'AI_HANDLING'])
    }
    if (state === 'READY') await queueSalesReply(client, event, decision.reply_text)
    return true
  })
}

async function recordDecision(client: Db, event: Inquiry, state: string, decision: SalesDecision, calls: number, tokens: number) {
  await client.query(`update sales_inquiries set state=$3,decision=$4,ai_calls=$5,ai_tokens=$6,updated_at=now()
    where workspace_id=$1 and id=$2`, [event.workspace_id, event.id, state, JSON.stringify(decision), calls, tokens])
  await client.query(`update webhook_receipts set processing_state='PROCESSED',processed_at=now() where workspace_id=$1 and id=$2`,
    [event.workspace_id, event.receipt_id])
}

export async function queueSalesReply(db: Db, event: Pick<Inquiry, 'id' | 'workspace_id' | 'kind'>, text: string, actor?: string) {
  await db.query(`insert into reply_actions (workspace_id,inquiry_id,type,final_text,idempotency_key,actor_clerk_user_id,approved_at)
    values ($1,$2::uuid,$3,$4,$2::uuid::text,$5,case when $5::text is not null then now() end)
    on conflict (inquiry_id,type) do nothing`, [event.workspace_id, event.id, event.kind === 'COMMENT' ? 'PRIVATE_REPLY' : 'DM_REPLY', text, actor ?? null])
}

type Claim = { id: string; workspace_id: string; inquiry_id: string; type: string; final_text: string; attempts: number; actor_clerk_user_id: string | null
  created_at: Date; claimed_at: Date; next_attempt_at: Date | null }
type Connection = { external_account_id: string; state: string; granted_scopes: string[]; expires_at: Date | null;
  encrypted_access_token: string; initialization_vector: string; authentication_tag: string; encryption_key_version: number }

async function trustedReply(client: Db, event: Inquiry, claim: Claim, conversation: Conversation) {
  const decision = event.decision
  if (!decision || !['reply', 'clarify', 'recommend'].includes(decision.action) ||
      !validEditedReply(claim.final_text, decision.reply_text)) return false
  if (event.media_id) {
    const { rows } = await client.query<{product_id:string}>(`select mp.product_id from media_items m join media_products mp
      on (mp.workspace_id,mp.media_id)=(m.workspace_id,m.id) where m.workspace_id=$1 and m.connection_id=$2
      and mp.account_id=$3 and m.external_media_id=$4 order by mp.product_id limit 20`,
    [event.workspace_id, conversation.connection_id, conversation.account_id, event.media_id])
    if (JSON.stringify(rows.map(row => row.product_id)) !== JSON.stringify(decision.media_mapping)) return false
  }
  const urls = new Set<string>()
  const cutoff = new Date(Date.now() - freshnessMs)
  for (const ref of decision.fact_references) {
    const [id, version] = ref.split(':')
    const args = [event.workspace_id, id, Number(version)]
    if (decision.product_ids.includes(id)) {
      const { rows: [row] } = await client.query<{facts: CatalogProduct; verified_at: string}>(`select facts,verified_at from catalog_products
        where workspace_id=$1 and id=$2 and version=$3 and archived_at is null and verified_at>$4 for share`, [...args, cutoff])
      if (!row || !fresh({ ...row.facts, verified_at: row.verified_at, archived_at: null })) return false
      urls.add(row.facts.url)
      for (const variant of row.facts.variants) if (variant.url) urls.add(variant.url)
    } else {
      const { rowCount } = await client.query(`select 1 from knowledge_facts f join knowledge_sources s
        on (s.workspace_id,s.id)=(f.workspace_id,f.source_id) where f.workspace_id=$1 and f.id=$2 and f.version=$3
        and s.status='APPROVED' and f.status='APPROVED' and (f.valid_until is null or f.valid_until>now()) for share of f,s`, args)
      if (!rowCount) return false
    }
  }
  return [...claim.final_text.matchAll(salesUrls)].every(([url]) => urls.has(url))
}

export function validEditedReply(text: string, original: string) {
  return Boolean(original) && Buffer.byteLength(text) <= 1000 &&
    (text === original || ['Hi! ', 'Hello! ', 'Thanks for asking! ', 'नमस्ते! '].some(greeting => text === greeting + original))
}

async function superseded(client: Db, event: Inquiry, conversation: Conversation) {
  if (+new Date(event.occurred_at) >= +new Date(conversation.last_inbound_at)) return false
  return event.kind !== 'DM' || hasNewerMessage(client, event.workspace_id, event.conversation_id, event.occurred_at)
}

async function checkPublishedChatReply(client: Db, event: Inquiry, claim: Claim, conversation: Conversation) {
  const decision = event.decision
  if (event.kind !== 'DM' || !decision?.automation_id || !uuid.test(decision.automation_id)
    || !Number.isInteger(decision.automation_version)) return 'CHAT_AUTOMATION_INACTIVE'

  const { rows: [automation] } = await client.query<{ trigger_type: string; published_config: unknown }>(
    `select trigger_type,published_config from automations
     where workspace_id=$1 and id=$2 and connection_id=$3 and published_version=$4 and status='PUBLISHED' for share`,
    [event.workspace_id, decision.automation_id, conversation.connection_id, decision.automation_version])
  if (!automation) return 'CHAT_AUTOMATION_INACTIVE'

  if (claim.final_text !== decision.reply_text || !validEditedReply(claim.final_text, decision.reply_text)) return 'CHAT_REPLY_INVALID'
  if (automation.trigger_type === 'STORY_REPLY') {
    const story = automation.published_config as StoryAutomation
    if (story.accountId !== conversation.account_id) return 'CHAT_AUTOMATION_INACTIVE'
    return storySteps(story).some(step => step.text === claim.final_text) ? null : 'CHAT_REPLY_INVALID'
  }
  const config = parseChatAutomationConfig(automation.published_config)
  if (config.accountId !== conversation.account_id) return 'CHAT_AUTOMATION_INACTIVE'

  const urls = [...claim.final_text.matchAll(salesUrls)].map(([url]) => url)
  const approvedDestinations = config.steps.flatMap(step => step.choices
    .filter(choice => choice.action === 'website').map(choice => choice.target))
  return urls.every(url => approvedDestinations.includes(url)) ? null : 'CHAT_REPLY_LINK_NOT_APPROVED'
}

// The standalone worker handles all jobs. Embedded runners are account- and channel-scoped.
type DeliveryScope = 'all' | 'comment' | 'dm'
const claimScope = `($1::text[] is null or exists (select 1 from sales_inquiries i join sales_conversations s
  on (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id)
  where (i.workspace_id,i.id)=(q.workspace_id,q.inquiry_id) and s.account_id=any($1)
  and (($2='dm' and i.kind='DM') or ($2='comment' and i.kind='COMMENT'
    and i.decision->>'reason_code'='PUBLISHED_COMMENT_AUTOMATION'))))`

export async function deliverSalesReply(options: { db: Database; meta: MetaDelivery; encryptionKey: Uint8Array; accounts: ReadonlySet<string>; trackingOrigin: string }, scope: DeliveryScope = 'all'): Promise<boolean> {
  const { db, meta } = options
  // A crash after this durable claim is ambiguous. A stale claim is never sent again.
  const { rows: [claim] } = await db.query<Claim>(`update reply_actions a set state='CLAIMED',attempts=a.attempts+1,claimed_at=now(),updated_at=now()
    where a.id=(select q.id from reply_actions q where q.inquiry_id is not null and q.state in ('PENDING','RETRYABLE_FAILURE')
      and (q.next_attempt_at is null or q.next_attempt_at<=now())
      and ${claimScope}
      order by q.created_at limit 1 for update of q skip locked)
    returning id,workspace_id,inquiry_id,type,final_text,attempts,actor_clerk_user_id,created_at,claimed_at,next_attempt_at`, [scope === 'all' ? null : [...options.accounts], scope])
  if (!claim) return false

  await transaction(db, async client => {
    const { rows: [event] } = await client.query<Inquiry>(`select * from sales_inquiries where workspace_id=$1 and id=$2`, [claim.workspace_id, claim.inquiry_id])
    if (!event) return
    const scope = [claim.workspace_id, event.conversation_id]
    const { rows: [connection] } = await client.query<Connection>(`select c.external_account_id,c.state,c.granted_scopes,c.expires_at,
      k.encrypted_access_token,k.initialization_vector,k.authentication_tag,k.encryption_key_version
      from sales_conversations s join channel_connections c on (c.workspace_id,c.id)=(s.workspace_id,s.connection_id)
      join instagram_connection_credentials k on k.connection_id=c.id where s.workspace_id=$1 and s.id=$2 for share of c,k`, scope)
    const { rows: [workspace] } = await client.query<{is_automation_enabled: boolean}>(`select is_automation_enabled from workspaces where id=$1 for no key update`, [claim.workspace_id])
    const { rows: [current] } = await client.query<Conversation & { customer: string; approval_required: boolean }>(`select s.*,c.external_user_id as customer,
      coalesce((select approval_required from business_profiles where workspace_id=$1),true) as approval_required
      from sales_conversations s join contacts c on (c.workspace_id,c.id,c.connection_id)=(s.workspace_id,s.contact_id,s.connection_id)
      where s.workspace_id=$1 and s.id=$2 for update of s`, scope)
    const active = await client.query(`select 1 from reply_actions where workspace_id=$1 and id=$2 and state='CLAIMED' for update`, [claim.workspace_id, claim.id])
    if (!active.rowCount) return
    const fail = (code: string): SalesSendResult => ({ status: 'PERMANENT_FAILURE', code })
    let outcome: SalesSendResult
    const chatReply = event.decision?.reason_code === 'PUBLISHED_CHAT_AUTOMATION'
    const commentReply = event.decision?.reason_code === 'PUBLISHED_COMMENT_AUTOMATION'
    let nextPublicReply: string | null = null
    const manual = Boolean(claim.actor_clerk_user_id)
    if (!current || !connection || current.account_id !== connection.external_account_id || connection.state !== 'ACTIVE' ||
      (connection.expires_at && +connection.expires_at <= Date.now()) || !salesScopes.every(scope => connection.granted_scopes.includes(scope))) outcome = fail('CONNECTION_NOT_READY')
    else if (!options.accounts.has(current.account_id) || current.paused || (!chatReply && !commentReply && !manual && (!workspace.is_automation_enabled || current.approval_required))) outcome = fail('SENDING_PAUSED')
    else if (event.state !== 'READY' || (!commentReply && await superseded(client, event, current))) outcome = fail('SUPERSEDED_EVENT')
    else {
      const verified = commentReply ? await checkCommentSend(client, event, current, claim) : null
      nextPublicReply = verified?.next ?? null
      const rejection = commentReply ? verified ? null : 'COMMENT_AUTOMATION_INACTIVE'
        : claim.type === 'PUBLIC_REPLY' ? 'INVALID_PUBLIC_REPLY'
        : chatReply ? await checkPublishedChatReply(client, event, claim, current)
        : await trustedReply(client, event, claim, current) ? null : 'REPLY_FACTS_CHANGED'
      const quota = await client.query<{count: number}>(`select count(*)::int as count from reply_actions
        where workspace_id=$1 and inquiry_id is not null and claimed_at>now()-interval '1 hour' and state in ('CLAIMED','SENT','UNKNOWN')
        and id<>$2`, [claim.workspace_id, claim.id])
      if (rejection) outcome = fail(rejection)
      else if (quota.rows[0].count >= 100) outcome = fail('WORKSPACE_SEND_LIMIT')
      else {
        let token: string | undefined
        try {
          if (connection.encryption_key_version === 1) token = decryptAccessToken({
            ciphertext: connection.encrypted_access_token, initializationVector: connection.initialization_vector,
            authenticationTag: connection.authentication_tag, keyVersion: 1 }, options.encryptionKey)
        } catch { /* Missing or unreadable credentials are surfaced in the inbox. */ }
        // Published comment replies show the merchant's HTTPS links verbatim.
        const trackLinks = commentReply ? undefined
          : () => trackReplyLinks(client, event.workspace_id, claim.id, claim.final_text, options.trackingOrigin)
        outcome = token ? await sendEligible(meta, current, event, token, claim, trackLinks) : fail('META_REAUTH_REQUIRED')
      }
    }
    const status = outcome.status === 'RETRYABLE_FAILURE' && claim.attempts >= 3 ? 'PERMANENT_FAILURE' : outcome.status
    await client.query(`update reply_actions set state=$3::delivery_state,provider_reply_id=$4,last_error_code=$5,
      sent_at=case when $3='SENT' then now() end,next_attempt_at=case when $3='RETRYABLE_FAILURE'
        then now()+make_interval(secs=>$6) end,updated_at=now() where workspace_id=$1 and id=$2`,
    [claim.workspace_id, claim.id, status, outcome.status === 'SENT' ? outcome.messageId : null,
      outcome.status === 'SENT' ? null : outcome.code, Math.min(300, 30 * 2 ** (claim.attempts - 1))])
    if (chatReply || commentReply) {
      console.info(JSON.stringify({ event: 'instagram_reply_timing', type: claim.type, status,
        queueMs: Math.max(0, +claim.claimed_at - +(claim.next_attempt_at ?? claim.created_at)),
        deliveryMs: Math.max(0, Date.now() - +claim.claimed_at),
        totalMs: Math.max(0, Date.now() - +event.occurred_at) }))
    }
    if (status === 'SENT' && nextPublicReply) {
      await queueCommentAction(client, event.workspace_id, event.id, 'PUBLIC_REPLY', nextPublicReply)
      return
    }
    if (chatReply && event.decision?.story_prompt && status !== 'RETRYABLE_FAILURE') {
      await client.query(`update automation_executions set status=$3,error_code=$4,updated_at=now(),
        current_step_id='story',completed_at=case when $3='FAILED' then now() end
        where workspace_id=$1 and current_step_id=$2 and automation_id=$5 and status='RUNNING'`,
      [event.workspace_id, event.id, status === 'SENT' ? 'WAITING' : 'FAILED',
        outcome.status === 'SENT' ? null : outcome.code, event.decision.automation_id])
    }
    if (commentReply && status !== 'RETRYABLE_FAILURE') {
      if (outcome.status !== 'SENT') console.warn(JSON.stringify({ event: 'instagram_comment_delivery', type: claim.type, status, code: outcome.code }))
      await client.query(`update automation_executions set status=$3,error_code=$4,completed_at=now(),updated_at=now()
        where workspace_id=$1 and current_step_id=$2 and automation_id=$5 and status='RUNNING'`,
      [event.workspace_id, event.id, status === 'SENT' ? 'COMPLETED' : 'FAILED',
        outcome.status === 'SENT' ? null : outcome.code, event.decision?.automation_id])
    }
    if (status !== 'RETRYABLE_FAILURE') await client.query(`update sales_inquiries set state=$3,updated_at=now() where workspace_id=$1 and id=$2`,
      [claim.workspace_id, event.id, status === 'SENT' ? 'SENT' : 'FAILED'])
    await client.query(`update sales_conversations set state=case when paused then state else $3 end,updated_at=now() where workspace_id=$1 and id=$2`,
      [...scope, status === 'SENT' ? event.decision?.action === 'clarify' ? 'AWAITING_CLARIFICATION' : 'AWAITING_CUSTOMER'
        : status === 'RETRYABLE_FAILURE' ? 'AI_HANDLING' : 'DELIVERY_FAILED'])
  })
  return true
}

async function sendEligible(meta: MetaDelivery, current: Conversation & {customer: string}, event: Inquiry, token: string, claim: Claim, trackLinks?: () => Promise<string>): Promise<SalesSendResult> {
  if (event.kind === 'DM' && Date.now() - +new Date(event.occurred_at) >= 24 * hour) {
    return { status: 'PERMANENT_FAILURE', code: 'DM_WINDOW_CLOSED' }
  }
  if (event.kind === 'COMMENT') {
    try {
      const comment = await meta.getSalesComment(event.provider_id, token)
      if (comment.hidden || comment.parent || comment.id !== event.provider_id || comment.media !== event.media_id || comment.author !== current.customer ||
        typeof comment.text !== 'string' || comment.text.trim().slice(0, 2500) !== event.body ||
        !comment.time || Date.now() - +new Date(comment.time) >= 7 * 24 * hour ||
        +new Date(comment.time) > Date.now() + 60_000) return { status: 'PERMANENT_FAILURE', code: 'COMMENT_INELIGIBLE' }
    } catch { return { status: 'PERMANENT_FAILURE', code: 'COMMENT_UNVERIFIABLE' } }
  }
  const text = trackLinks ? await trackLinks() : claim.final_text
  return meta.sendSalesMessage({ account: current.account_id, customer: current.customer,
    recipient: event.kind === 'COMMENT' ? event.provider_id : current.customer, kind: claim.type === 'PUBLIC_REPLY' ? 'PUBLIC_REPLY' : event.kind, token, text })
}

export async function recoverSalesClaims(db: Db, accounts?: ReadonlySet<string>, scope: DeliveryScope = 'comment') {
  await db.query(`with expired as (
    update reply_actions set state='UNKNOWN',last_error_code='WORKER_INTERRUPTED',updated_at=now()
    where id in (select q.id from reply_actions q where q.inquiry_id is not null and q.state='CLAIMED'
      and ${claimScope}
      and q.claimed_at<now()-interval '2 minutes' for update of q skip locked)
    returning workspace_id,inquiry_id
  ), failed_executions as (
    update automation_executions x set status='FAILED',error_code='WORKER_INTERRUPTED',completed_at=now(),updated_at=now()
    from expired e where x.workspace_id=e.workspace_id and x.current_step_id=e.inquiry_id::text and x.status='RUNNING'
  ), inquiries as (
    update sales_inquiries i set state='FAILED',updated_at=now() from expired e
    where (i.workspace_id,i.id)=(e.workspace_id,e.inquiry_id) returning i.workspace_id,i.conversation_id
  )
  update sales_conversations s set state='DELIVERY_FAILED',updated_at=now() from inquiries i
  where (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id) and not s.paused`, [accounts ? [...accounts] : null, scope])
}
