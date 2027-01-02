import { matchesComment, type MediaAutomation, type SavedMediaAutomation, type StoryAutomation } from '@narrial/contracts'
import { MetaProviderError, type createMetaClient } from '../meta/meta-client.js'
import { decryptAccessToken } from '../meta/token-encryption.js'
import { inputText, purchaseUrl } from '../sales/catalog.js'
import { igId, object, problem, uuid, type Db } from '../sales/db.js'
import { salesUrls } from '../sales/tracked-links.js'
import { canSend, type ChatStep, type SendingAccount } from './chat-automations.js'
import { cancelQueuedReplies } from './automation-actions.js'

type DeliveryOptions = {
  accounts: ReadonlySet<string>
  encryptionKey: Uint8Array
  meta: Pick<ReturnType<typeof createMetaClient>, 'prepareCommentAutomation' | 'getActiveStories'>
}

export async function matchMediaAutomation<T extends MediaAutomation['type']>(db: Db, type: T, input: {
  workspace: string; connection: string; time: Date; account: string; media: string; body: string
}) {
  const { rows } = await db.query<{ id: string; published_version: number; published_config: Extract<MediaAutomation, { type: T }> }>(
    `select id,published_version,published_config from automations
     where workspace_id=$1 and connection_id=$2 and status='PUBLISHED' and trigger_type=$6
       and published_version>0 and date_trunc('second',greatest(published_at,updated_at))<=$3
       and published_config->>'accountId'=$4
       and (published_config->>'mediaSelectionMode'='any' or published_config->>'selectedMediaId'=$5)
     order by (published_config->>'mediaSelectionMode'='specific') desc,
       (published_config->>'keywordMode'='keywords') desc,(published_config->>'keywordMatch'='exact') desc,
       published_at desc,id`, [input.workspace, input.connection, input.time, input.account, input.media, type])
  return rows.find(row => matchesComment(input.body, row.published_config))
}

export function privateMessage(config: MediaAutomation) {
  const { text, buttons } = config.directMessage
  return [text, ...buttons.map(button => `${button.label}: ${button.url}`)].join('\n')
}

export function storySteps(config: StoryAutomation): ChatStep[] {
  const { quickReplies, quickReplyActions } = config.directMessage
  const choices = quickReplies.map((label, index) => ({
    id: String(index), label, action: 'next_step' as const, target: `follow-up-${index}`,
  }))
  const prompt = choices.length ? '\n\nReply with: ' + quickReplies.join(' · ') : ''
  return [
    { id: 'story', type: 'text', text: privateMessage(config) + prompt, choices },
    ...choices.map(choice => ({
      id: choice.target, type: 'text' as const, text: quickReplyActions[`reply:${choice.label}`], choices: [],
    })),
  ]
}

function storyChoices(dm: Record<string, unknown>) {
  const raw = dm.quickReplies ?? []
  if (!Array.isArray(raw) || raw.length > 13) invalid('Add up to 13 quick replies.')
  const quickReplies = raw.map(label => inputText(label, 'quick reply', 20, true))
  if (new Set(quickReplies.map(label => label.toLowerCase())).size !== quickReplies.length) invalid('Use distinct quick replies.')
  const actions = object(dm.quickReplyActions)
  const quickReplyActions = Object.fromEntries(quickReplies.map(label => {
    const key = `reply:${label}`
    return [key, inputText(actions[key], 'quick reply follow-up', 1000, true)]
  }))
  return { quickReplies, quickReplyActions }
}

function invalid(message: string): never {
  return problem(422, 'INVALID_AUTOMATION', message)
}

function websiteUrl(value: unknown) {
  const address = inputText(value, 'website address', 650, true)
  const destination = address.replace(/^https?:\/\//i, '')
  if (!/^[^:/?#]+\./.test(destination)) invalid('Enter a public website address.')
  return purchaseUrl('https://' + destination)
}

function parseMediaAutomation(input: unknown, type: MediaAutomation['type']): MediaAutomation {
  const value = object(input)
  const { accountId, mediaSelectionMode, keywordMode, keywordMatch } = value
  const story = type === 'STORY_REPLY'
  if (value.type !== type || typeof accountId !== 'string' || !igId.test(accountId)) invalid('Choose a connected Instagram account.')
  if (mediaSelectionMode !== 'specific' && mediaSelectionMode !== 'any') invalid('Choose a media selection mode.')
  const selectedMediaId = mediaSelectionMode === 'specific' ? inputText(value.selectedMediaId, 'media ID', 30, true) : null
  if (selectedMediaId !== null && !igId.test(selectedMediaId)) invalid('Select valid Instagram media.')
  if (keywordMode !== 'keywords' && keywordMode !== 'any') invalid('Choose a trigger mode.')
  if (keywordMatch !== 'contains' && keywordMatch !== 'exact') invalid('Choose a keyword matching rule.')
  const raw = keywordMode === 'keywords' ? value.keywords : []
  if (!Array.isArray(raw) || raw.length > 50 || (keywordMode === 'keywords' && !raw.length)) invalid('Add between one and 50 keywords.')
  const keywords = [...new Set(raw.map(item => inputText(item, 'keyword', 80, true).toLowerCase()))]
  const reply = object(value.publicReply)
  const dm = object(value.directMessage)
  const delay = object(value.delay)
  if (story && (reply.enabled !== false || dm.enabled !== true)) invalid('Story replies require a direct message only.')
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
  if (Array.isArray(value.steps) && value.steps.length) invalid(story ? 'Remove draft steps or move them to quick reply follow-ups.' : 'Remove follow-up steps. Instagram allows one private reply per comment.')
  if (!story && dm.enabled && Array.isArray(dm.quickReplies) && dm.quickReplies.length) invalid('Remove quick replies before publishing a comment automation.')
  const links = dm.enabled ? dm.buttons : []
  if (!Array.isArray(links) || links.length > 3) invalid('Add up to three links.')
  const buttons = links.map(item => {
    const link = object(item)
    return { id: inputText(link.id, 'link ID', 100, true), label: inputText(link.label, 'link label', 20, true), url: websiteUrl(link.url) }
  })
  const directMessage = { enabled: dm.enabled, text: dm.enabled ? inputText(dm.text, 'direct message', 1000, true) : '', buttons }
  const config: MediaAutomation = {
    name: inputText(value.name, 'automation name', 80, true), accountId,
    mediaSelectionMode, selectedMediaId, keywordMode, keywordMatch, keywords,
    publicReply: { enabled: reply.enabled, mode: 'manual', replies },
    ...(story ? { type, directMessage: { ...directMessage, ...storyChoices(dm) } } : { type, directMessage }),
    delay: { enabled: delay.enabled, duration, unit: delay.unit },
  }
  const messages = config.type === 'STORY_REPLY' ? storySteps(config).map(step => step.text) : [privateMessage(config)]
  for (const text of messages) {
    if (Buffer.byteLength(text) > 1000) invalid('Keep each message including links and choices within 1,000 bytes.')
    for (const [url] of text.matchAll(salesUrls)) purchaseUrl(url)
  }
  return config
}

async function prepare(db: Db, workspace: string, config: MediaAutomation, options: DeliveryOptions) {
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
  let token: string
  try {
    token = decryptAccessToken({ ciphertext: row.encrypted_access_token, initializationVector: row.initialization_vector,
      authenticationTag: row.authentication_tag, keyVersion: 1 }, options.encryptionKey)
  } catch {
    problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram to refresh account access.')
  }
  try {
    if (config.type === 'STORY_REPLY' && config.selectedMediaId) {
      let after: string | undefined
      const cursors = new Set<string>()
      while (true) {
        const page = await options.meta.getActiveStories(config.accountId, token, after)
        if (page.items.some(item => item.id === config.selectedMediaId && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()))) break
        if (!page.nextCursor || cursors.has(page.nextCursor) || cursors.size >= 10) problem(409, 'MEDIA_UNAVAILABLE', 'Select an active story from this Instagram account.')
        after = page.nextCursor
        cursors.add(after)
      }
    }
    await options.meta.prepareCommentAutomation(config.accountId, config.type === 'STORY_REPLY' ? null : config.selectedMediaId, token)
  } catch (error) {
    if (!(error instanceof MetaProviderError)) throw error
    if (error.diagnostics.metaErrorCode === 190) {
      problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram to refresh account access.')
    }
    if (error.diagnostics.stage === 'comment_media') problem(409, 'MEDIA_UNAVAILABLE', 'Instagram could not verify this post or Reel. Refresh your media and select it again.')
    if (error.diagnostics.stage === 'stories') problem(502, 'INSTAGRAM_STORIES_UNAVAILABLE', 'Instagram could not verify the story. Refresh stories and try again.')
    problem(502, 'SUBSCRIPTION_FAILED', 'Instagram could not enable notifications. Check the Meta webhook configuration and try again.')
  }
  return row.id
}

export async function getMediaAutomation(db: Db, workspace: string, id: string, type: MediaAutomation['type']): Promise<SavedMediaAutomation> {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  const { rows: [row] } = await db.query<{published_config: MediaAutomation; published_at: Date; version: number}>(
    `select published_config,published_at,version from automations where workspace_id=$1 and id=$2
      and trigger_type=$3 and status in ('PUBLISHED','PAUSED') and published_version>0`, [workspace, id, type])
  if (!row) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  return { ...row.published_config, id, version: row.version, publishedAt: row.published_at.toISOString() }
}

export async function publishMediaAutomation(db: Db, workspace: string, actor: string, input: unknown, options: DeliveryOptions, type: MediaAutomation['type']) {
  const value = object(input)
  const config = parseMediaAutomation(input, type)
  const { id, version } = value
  if (typeof id !== 'string' || !uuid.test(id) || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) invalid('Reload the automation and try again.')
  const connection = await prepare(db, workspace, config, options)
  const trigger = { mode: config.keywordMode === 'any' ? 'any' : config.keywordMatch, keywords: config.keywords, mediaId: config.selectedMediaId }
  const args = [workspace, id, connection, config.name, JSON.stringify(trigger), JSON.stringify(config), type]
  const result = version === 0
    ? await db.query(`insert into automations (workspace_id,id,connection_id,name,trigger_config,draft_config,published_config,created_by,
        trigger_type,status,published_version,published_at) values ($1,$2,$3,$4,$5,$6,$6,$8,$7,'PUBLISHED',1,now())
        on conflict (id) do nothing returning id`, [...args, actor])
    : await db.query(`update automations set name=$4,trigger_config=$5,draft_config=$6,published_config=$6,status='PUBLISHED',
        published_version=published_version+1,version=version+1,published_at=now(),updated_at=now()
        where workspace_id=$1 and id=$2 and connection_id=$3 and trigger_type=$7 and version=$8 returning id`, [...args, version])
  if (!result.rows.length) problem(409, 'AUTOMATION_VERSION_CONFLICT', 'This automation has already changed. Reopen it from Automations.')
  if (version > 0) await cancelMediaReplies(db, workspace, id, type)
  return getMediaAutomation(db, workspace, id, type)
}

export async function changeMediaStatus(db: Db, workspace: string, id: string, resume: boolean, options: DeliveryOptions, type: MediaAutomation['type']) {
  const automation = await getMediaAutomation(db, workspace, id, type)
  if (resume) await prepare(db, workspace, automation, options)
  await db.query(`update automations set status=$3,version=version+1,updated_at=now() where workspace_id=$1 and id=$2`,
    [workspace, id, resume ? 'PUBLISHED' : 'PAUSED'])
  if (!resume) await cancelMediaReplies(db, workspace, id, type)
  return { id, status: resume ? 'PUBLISHED' : 'PAUSED' }
}

async function cancelMediaReplies(db: Db, workspace: string, id: string, type: MediaAutomation['type']) {
  await cancelQueuedReplies(db, workspace, id, type, 'AUTOMATION_CHANGED')
  await db.query(`update automation_executions set status='FAILED',error_code='AUTOMATION_CHANGED',completed_at=now(),updated_at=now()
    where workspace_id=$1 and automation_id=$2 and status in ('RUNNING','WAITING')`, [workspace,id])
}
