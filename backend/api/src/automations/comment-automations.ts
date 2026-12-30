import type { CommentAutomation, SavedCommentAutomation } from '@narrial/contracts'
import { MetaProviderError, type createMetaClient } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import { inputText, purchaseUrl } from '../sales/catalog.js'
import { igId, object, problem, uuid, type Db } from '../sales/db.js'
import { salesUrls } from '../sales/tracked-links.js'
import { canSend, type SendingAccount } from './chat-automations.js'

type DeliveryOptions = {
  accounts: ReadonlySet<string>
  encryptionKey: Uint8Array
  meta: Pick<ReturnType<typeof createMetaClient>, 'prepareCommentAutomation'>
}

export function privateMessage(config: CommentAutomation) {
  const { text, buttons } = config.directMessage
  return [text, ...buttons.map(button => `${button.label}: ${button.url}`)].join('\n')
}

function invalid(message: string): never {
  return problem(422, 'INVALID_COMMENT_AUTOMATION', message)
}

function websiteUrl(value: unknown) {
  const address = inputText(value, 'website address', 650, true)
  const destination = address.replace(/^https?:\/\//i, '')
  if (!/^[^:/?#]+\./.test(destination)) invalid('Enter a public website address.')
  return purchaseUrl('https://' + destination)
}

export function parseCommentAutomation(input: unknown): CommentAutomation {
  const value = object(input)
  const { accountId, mediaSelectionMode, keywordMode, keywordMatch } = value
  if (value.type !== 'COMMENT_TO_DM' || typeof accountId !== 'string' || !igId.test(accountId)) invalid('Choose a connected Instagram account.')
  if (mediaSelectionMode !== 'specific' && mediaSelectionMode !== 'any') invalid('Choose a specific post or all posts.')
  const selectedMediaId = mediaSelectionMode === 'specific' ? inputText(value.selectedMediaId, 'media ID', 30, true) : null
  if (selectedMediaId !== null && !igId.test(selectedMediaId)) invalid('Select a valid Instagram post or Reel.')
  if (keywordMode !== 'keywords' && keywordMode !== 'any') invalid('Choose how comments should match.')
  if (keywordMatch !== 'contains' && keywordMatch !== 'exact') invalid('Choose a keyword matching rule.')
  const raw = keywordMode === 'keywords' ? value.keywords : []
  if (!Array.isArray(raw) || raw.length > 50 || (keywordMode === 'keywords' && !raw.length)) invalid('Add between one and 50 keywords.')
  const keywords = [...new Set(raw.map(item => inputText(item, 'keyword', 80, true).toLowerCase()))]
  const reply = object(value.publicReply)
  const dm = object(value.directMessage)
  const delay = object(value.delay)
  if (typeof reply.enabled !== 'boolean' || typeof dm.enabled !== 'boolean' || (!reply.enabled && !dm.enabled)) invalid('Enable a public reply or a direct message.')
  if (reply.enabled && reply.mode !== 'manual') invalid('Choose a manual public reply.')
  const variations = reply.enabled ? reply.replies : []
  if (!Array.isArray(variations) || variations.length > 20) invalid('Add up to 20 public replies.')
  const replies = variations.map(item => inputText(item, 'public reply', 1000)).filter(Boolean)
  if (reply.enabled && !replies.length) invalid('Add a public reply.')
  if (replies.some(text => Buffer.byteLength(text) > 1000)) invalid('Keep each public reply within 1,000 bytes.')
  if (typeof delay.enabled !== 'boolean' || (delay.unit !== 'minutes' && delay.unit !== 'seconds')) invalid('Choose a valid delay.')
  const duration = delay.enabled ? Number(delay.duration) : 5
  if (!Number.isInteger(duration) || duration < 1 || duration > (delay.unit === 'minutes' ? 15 : 900)) invalid('Choose a delay of up to 15 minutes.')
  if (Array.isArray(value.steps) && value.steps.length) invalid('Remove follow-up steps. Instagram allows one private reply per comment.')
  if (dm.enabled && Array.isArray(dm.quickReplies) && dm.quickReplies.length) invalid('Remove quick replies before publishing a comment automation.')
  const links = dm.enabled ? dm.buttons : []
  if (!Array.isArray(links) || links.length > 3) invalid('Add up to three links.')
  const buttons = links.map(item => {
    const link = object(item)
    return { id: inputText(link.id, 'link ID', 100, true), label: inputText(link.label, 'link label', 20, true), url: websiteUrl(link.url) }
  })
  const config: CommentAutomation = {
    name: inputText(value.name, 'automation name', 80, true), type: 'COMMENT_TO_DM', accountId,
    mediaSelectionMode, selectedMediaId, keywordMode, keywordMatch, keywords,
    publicReply: { enabled: reply.enabled, mode: 'manual', replies },
    directMessage: { enabled: dm.enabled, text: dm.enabled ? inputText(dm.text, 'direct message', 1000, true) : '', buttons },
    delay: { enabled: delay.enabled, duration, unit: delay.unit },
  }
  const text = privateMessage(config)
  if (Buffer.byteLength(text) > 1000) invalid('Keep the message and its links within 1,000 bytes.')
  for (const [url] of text.matchAll(salesUrls)) purchaseUrl(url)
  return config
}

async function prepare(db: Db, workspace: string, config: CommentAutomation, options: DeliveryOptions) {
  const { rows: [row] } = await db.query<SendingAccount & { id: string; encrypted_access_token: string; initialization_vector: string;
    authentication_tag: string; encryption_key_version: number }>(`select c.id,c.state,c.external_account_id,c.expires_at,c.granted_scopes,
      true as credentials,k.encrypted_access_token,k.initialization_vector,k.authentication_tag,k.encryption_key_version
    from channel_connections c join instagram_connection_credentials k on k.connection_id=c.id
    where c.workspace_id=$1 and c.provider='INSTAGRAM' and c.external_account_id=$2 for share of c,k`, [workspace, config.accountId])
  if (row && !options.accounts.has(config.accountId)) problem(409, 'SENDING_PAUSED',
    `Sending is disabled. Ask your administrator to add this approved Instagram account (${config.accountId}) to NARRIAL_SALES_SEND_ACCOUNTS on the API and any sales worker.`)
  if (!row || !canSend(row, config.accountId, options.accounts) || row.encryption_key_version !== 1) {
    problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram and grant profile, comment and messaging permissions.')
  }
  const migration = await db.query(`select 1 from pg_constraint where conrelid='reply_actions'::regclass
    and conname='reply_actions_inquiry_type_unique'`)
  if (!migration.rows.length) problem(409, 'MIGRATION_REQUIRED', 'Your server needs the Instagram comment replies database migration. Ask your administrator to run npm run db:migrate.')
  try {
    const token = decryptAccessToken({ ciphertext: row.encrypted_access_token, initializationVector: row.initialization_vector,
      authenticationTag: row.authentication_tag, keyVersion: 1 }, options.encryptionKey)
    await options.meta.prepareCommentAutomation(config.accountId, config.selectedMediaId, token)
  } catch (error) {
    if (!(error instanceof MetaProviderError) || error.diagnostics.metaErrorCode === 190) {
      problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram to refresh account access.')
    }
    if (error.diagnostics.stage === 'comment_media') problem(409, 'MEDIA_UNAVAILABLE', 'Instagram could not verify this post or Reel. Refresh your media and select it again.')
    problem(502, 'SUBSCRIPTION_FAILED', 'Instagram could not enable comment notifications. Check the Meta webhook configuration and try again.')
  }
  return row.id
}

export async function getCommentAutomation(db: Db, workspace: string, id: string): Promise<SavedCommentAutomation> {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Comment automation not found.')
  const { rows: [row] } = await db.query<{published_config: CommentAutomation; published_at: Date; version: number}>(
    `select published_config,published_at,version from automations where workspace_id=$1 and id=$2
      and trigger_type='COMMENT_TO_DM' and status in ('PUBLISHED','PAUSED') and published_version>0`, [workspace, id])
  if (!row) problem(404, 'AUTOMATION_NOT_FOUND', 'Comment automation not found.')
  return { ...row.published_config, id, version: row.version, publishedAt: row.published_at.toISOString() }
}

export async function publishCommentAutomation(db: Db, workspace: string, actor: string, input: unknown, options: DeliveryOptions) {
  const value = object(input)
  const config = parseCommentAutomation(input)
  const { id, version } = value
  if (typeof id !== 'string' || !uuid.test(id) || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) invalid('Reload the automation and try again.')
  const connection = await prepare(db, workspace, config, options)
  const trigger = { mode: config.keywordMode === 'any' ? 'any' : config.keywordMatch, keywords: config.keywords, mediaId: config.selectedMediaId }
  const args = [workspace, id, connection, config.name, JSON.stringify(trigger), JSON.stringify(config)]
  const result = version === 0
    ? await db.query(`insert into automations (workspace_id,id,connection_id,name,trigger_config,draft_config,published_config,created_by,
        trigger_type,status,published_version,published_at) values ($1,$2,$3,$4,$5,$6,$6,$7,'COMMENT_TO_DM','PUBLISHED',1,now())
        on conflict (id) do nothing returning id`, [...args, actor])
    : await db.query(`update automations set name=$4,trigger_config=$5,draft_config=$6,published_config=$6,status='PUBLISHED',
        published_version=published_version+1,version=version+1,published_at=now(),updated_at=now()
        where workspace_id=$1 and id=$2 and connection_id=$3 and trigger_type='COMMENT_TO_DM' and version=$7 returning id`, [...args, version])
  if (!result.rows.length) problem(409, 'AUTOMATION_VERSION_CONFLICT', 'This automation has already changed. Reopen it from Automations.')
  if (version > 0) await cancelCommentReplies(db, workspace, id)
  return getCommentAutomation(db, workspace, id)
}

export async function changeCommentStatus(db: Db, workspace: string, id: string, resume: boolean, options: DeliveryOptions) {
  const automation = await getCommentAutomation(db, workspace, id)
  if (resume) await prepare(db, workspace, automation, options)
  await db.query(`update automations set status=$3,version=version+1,updated_at=now() where workspace_id=$1 and id=$2`,
    [workspace, id, resume ? 'PUBLISHED' : 'PAUSED'])
  if (!resume) await cancelCommentReplies(db, workspace, id)
  return { id, status: resume ? 'PUBLISHED' : 'PAUSED' }
}

export async function cancelCommentReplies(db: Db, workspace: string, id: string) {
  await db.query(`with cancelled as (
    update reply_actions r set state='CANCELLED',last_error_code='AUTOMATION_CHANGED',updated_at=now()
    from sales_inquiries i where (r.workspace_id,r.inquiry_id)=(i.workspace_id,i.id)
    and i.workspace_id=$1 and i.decision->>'automation_id'=$2 and i.decision->>'reason_code'='PUBLISHED_COMMENT_AUTOMATION'
    and r.state in ('PENDING','RETRYABLE_FAILURE','CLAIMED') returning r.inquiry_id
  ) update sales_inquiries set state='IGNORED',updated_at=now() where workspace_id=$1 and id in (select inquiry_id from cancelled)`, [workspace,id])
  await db.query(`update automation_executions set status='FAILED',error_code='AUTOMATION_CHANGED',completed_at=now(),updated_at=now()
    where workspace_id=$1 and automation_id=$2 and status='RUNNING'`, [workspace,id])
}
