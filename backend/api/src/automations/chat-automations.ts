import type { Db } from '../sales/db.js'
import { object, problem, uuid } from '../sales/db.js'
import { purchaseUrl } from '../sales/catalog.js'
import { salesUrls } from '../sales/tracked-links.js'

export const salesScopes = ['instagram_basic', 'instagram_manage_comments', 'instagram_manage_messages']

export type SendingAccount = {
  external_account_id: string
  state: string
  granted_scopes: string[]
  expires_at: Date | null
  credentials: boolean
}

export function canSend(row: SendingAccount, account: string, accounts: ReadonlySet<string>) {
  return row.external_account_id === account && row.state === 'ACTIVE' && row.credentials &&
    (!row.expires_at || +row.expires_at > Date.now()) && salesScopes.every(scope => row.granted_scopes.includes(scope)) &&
    accounts.has(account)
}

export type ChatTriggerMode = 'exact' | 'contains' | 'starts_with' | 'any'
export type ChatChoice = { id: string; label: string; action: 'next_step' | 'website' | 'automation' | 'handoff'; target: string | null }
export type ChatStep = { id: string; type: 'text'; text: string; choices: ChatChoice[] }
export type ChatAutomationConfig = {
  name: string
  accountId: string
  trigger: { mode: ChatTriggerMode; keywords: string[]; caseInsensitive: boolean }
  steps: ChatStep[]
}

const accountId = /^\d{1,30}$/
const stepId = /^[A-Za-z0-9_-]{1,100}$/

function text(value: unknown, label: string, maximum: number) {
  if (typeof value !== 'string' || !value.trim() || value.includes('\u0000') || value.length > maximum) {
    problem(422, 'INVALID_AUTOMATION', `${label} is invalid.`)
  }
  return value.trim()
}

function publicUrl(value: unknown) {
  if (typeof value !== 'string') problem(422, 'INVALID_AUTOMATION', 'Use a public HTTPS website address.')
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (url.protocol !== 'https:' || url.username || url.password || host === 'localhost' || host === '0.0.0.0' || host === '::1'
      || host === '127.0.0.1' || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) throw new Error()
    return url.toString()
  } catch { return problem(422, 'INVALID_AUTOMATION', 'Use a public HTTPS website address.') }
}

export function parseChatAutomationConfig(input: unknown): ChatAutomationConfig {
  const value = object(input)
  const trigger = object(value.trigger)
  const mode = trigger.mode
  if (!['exact', 'contains', 'starts_with', 'any'].includes(String(mode))) problem(422, 'INVALID_AUTOMATION', 'Choose a valid trigger match mode.')
  if (typeof value.accountId !== 'string' || !accountId.test(value.accountId)) problem(422, 'INVALID_AUTOMATION', 'Select a connected Instagram account.')
  const rawKeywords = trigger.keywords
  if (!Array.isArray(rawKeywords) || rawKeywords.length > 50 || !rawKeywords.every(item => typeof item === 'string' && item.trim() && item.length <= 80)) {
    problem(422, 'INVALID_AUTOMATION', 'Add up to fifty valid trigger keywords.')
  }
  const keywords = rawKeywords.map(item => String(item).trim())
  if (new Set(keywords.map(item => item.toLocaleLowerCase())).size !== keywords.length) problem(422, 'INVALID_AUTOMATION', 'Remove duplicate trigger keywords.')
  if (mode !== 'any' && !keywords.length) problem(422, 'INVALID_AUTOMATION', 'Add at least one trigger keyword.')
  const rawSteps = value.steps
  if (!Array.isArray(rawSteps) || !rawSteps.length || rawSteps.length > 50) problem(422, 'INVALID_AUTOMATION', 'Add between one and fifty message steps.')
  const ids = new Set<string>()
  const steps = rawSteps.map((raw, index): ChatStep => {
    const row = object(raw)
    if (typeof row.id !== 'string' || !stepId.test(row.id) || ids.has(row.id)) problem(422, 'INVALID_AUTOMATION', `Step ${index + 1} has an invalid or duplicate ID.`)
    ids.add(row.id)
    if (row.type !== 'text') problem(422, 'UNSUPPORTED_STEP', 'Only text message steps are currently executable for Instagram chat automations.')
    const message = text(row.text, `Message ${index + 1}`, 1000)
    if (Buffer.byteLength(message, 'utf8') > 1000) problem(422, 'INVALID_AUTOMATION', `Message ${index + 1} is longer than 1,000 bytes.`)
    if (!Array.isArray(row.choices) || row.choices.length > 13) problem(422, 'INVALID_AUTOMATION', 'Add no more than thirteen choices to a message.')
    const choiceIds = new Set<string>()
    const choices = row.choices.map((rawChoice): ChatChoice => {
      const choice = object(rawChoice)
      if (typeof choice.id !== 'string' || !stepId.test(choice.id) || choiceIds.has(choice.id)) problem(422, 'INVALID_AUTOMATION', 'Choice IDs must be unique.')
      choiceIds.add(choice.id)
      const label = text(choice.label, 'Choice label', 20)
      if (!['next_step', 'website', 'handoff'].includes(String(choice.action))) problem(422, 'UNSUPPORTED_CHOICE', 'That choice action is not executable for Instagram yet.')
      const action = choice.action as ChatChoice['action']
      const target = action === 'handoff' ? null : action === 'website' ? publicUrl(choice.target)
        : typeof choice.target === 'string' && stepId.test(choice.target) ? choice.target : problem(422, 'INVALID_AUTOMATION', 'Choose a valid choice destination.')
      return { id: choice.id, label, action, target }
    })
    return { id: row.id, type: 'text', text: message, choices }
  })
  for (const [index, step] of steps.entries()) {
    const rendered = step.choices.length ? `${step.text}\n\nReply with: ${step.choices.map(choice => choice.label).join(' · ')}` : step.text
    if (Buffer.byteLength(rendered, 'utf8') > 1000) problem(422, 'INVALID_AUTOMATION', `Message ${index + 1} and its choices exceed the 1,000-byte delivery limit.`)
  }
  for (const step of steps) for (const choice of step.choices) {
    if (choice.action === 'next_step' && (!choice.target || !ids.has(choice.target) || choice.target === step.id)) {
      problem(422, 'INVALID_AUTOMATION', 'Every message choice must lead to a different existing step.')
    }
  }
  return {
    name: text(value.name, 'Automation name', 80),
    accountId: value.accountId,
    trigger: { mode: mode as ChatTriggerMode, keywords, caseInsensitive: trigger.caseInsensitive !== false },
    steps,
  }
}

function matches(message: string, trigger: ChatAutomationConfig['trigger']) {
  const normalize = (value: string) => trigger.caseInsensitive ? value.toLocaleLowerCase() : value
  const candidate = normalize(message.trim())
  if (!candidate) return false
  if (trigger.mode === 'any') return true
  return trigger.keywords.some(keyword => trigger.mode === 'exact' ? candidate === normalize(keyword)
    : trigger.mode === 'starts_with' ? candidate.startsWith(normalize(keyword)) : candidate.includes(normalize(keyword)))
}

function personalize(message: string, profile: { firstName?: string; username?: string; businessName?: string }) {
  const replacements = { first_name: profile.firstName?.trim() || 'there', username: profile.username?.trim() ? `@${profile.username.replace(/^@/, '')}` : 'there', business_name: profile.businessName?.trim() || 'our team' }
  return message.replace(/{{\s*(first_name|username|business_name)\s*}}/g, (_, key: keyof typeof replacements) => replacements[key])
}

export function simulateChatAutomation(input: unknown, sample: unknown) {
  const config = parseChatAutomationConfig(input)
  const value = object(sample)
  const message = typeof value.message === 'string' ? value.message.slice(0, 2500) : ''
  if (!matches(message, config.trigger)) return { matched: false, messages: [], choices: [] }
  const profile = object(value.profile) as { firstName?: string; username?: string; businessName?: string }
  let step = config.steps[0]
  const messages = [{ stepId: step.id, text: personalize(step.text, profile) }]
  if (typeof value.choiceId === 'string') {
    const choice = step.choices.find(item => item.id === value.choiceId)
    if (choice?.action === 'next_step') {
      const next = config.steps.find(item => item.id === choice.target)
      if (next) { step = next; messages.push({ stepId: next.id, text: personalize(next.text, profile) }) }
    }
  }
  return { matched: true, messages, choices: step.choices }
}

export type StoredChatAutomation = ChatAutomationConfig & {
  id: string; version: number; status: 'DRAFT' | 'PUBLISHED' | 'PAUSED'; createdAt: string; updatedAt: string; publishedAt: string | null
}

function stored(row: Record<string, unknown>): StoredChatAutomation {
  const config = parseChatAutomationConfig(row.draft_config)
  return { ...config, id: String(row.id), version: Number(row.version), status: row.status as StoredChatAutomation['status'],
    createdAt: new Date(String(row.created_at)).toISOString(), updatedAt: new Date(String(row.updated_at)).toISOString(),
    publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : null }
}

export async function latestDraft(db: Db, workspace: string) {
  const { rows } = await db.query(`select id,status,draft_config,version,created_at,updated_at,published_at from automations
    where workspace_id=$1 and channel='INSTAGRAM' and trigger_type='INCOMING_MESSAGE' and status='DRAFT'
    order by updated_at desc limit 1`, [workspace])
  return rows[0] ? stored(rows[0]) : null
}

export async function getChatAutomation(db: Db, workspace: string, id: string) {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  const { rows } = await db.query(`select id,status,draft_config,version,created_at,updated_at,published_at from automations
    where workspace_id=$1 and id=$2 and channel='INSTAGRAM' and trigger_type='INCOMING_MESSAGE'`, [workspace, id])
  if (!rows[0]) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  return stored(rows[0])
}

async function assertAccount(db: Db, workspace: string, account: string) {
  const result = await db.query(`select id from channel_connections where workspace_id=$1 and provider='INSTAGRAM' and external_account_id=$2 and state='ACTIVE'`, [workspace, account])
  if (!result.rowCount) problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Select the active Instagram account for this workspace.')
  return result.rows[0].id as string
}

export async function saveChatAutomation(db: Db, workspace: string, actor: string, input: unknown, id?: string) {
  const value = object(input)
  const config = parseChatAutomationConfig(value)
  const connection = await assertAccount(db, workspace, config.accountId)
  if (id) {
    if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
    const version = Number(value.version)
    if (!Number.isInteger(version) || version < 1) problem(422, 'INVALID_VERSION', 'Refresh the automation before saving.')
    const result = await db.query(`update automations set connection_id=$3,name=$4,draft_config=$5::jsonb,version=version+1,updated_at=now()
      where workspace_id=$1 and id=$2 and version=$6 and trigger_type='INCOMING_MESSAGE'
      and (published_config is null or connection_id=$3) returning id,status,draft_config,version,created_at,updated_at,published_at`,
    [workspace, id, connection, config.name, JSON.stringify(config), version])
    if (!result.rows[0]) problem(409, 'AUTOMATION_VERSION_CONFLICT', 'This automation changed elsewhere. Refresh before saving again.')
    return stored(result.rows[0])
  }
  const result = await db.query(`insert into automations (workspace_id,connection_id,name,channel,status,trigger_type,trigger_config,draft_config,created_by)
    values ($1,$2,$3,'INSTAGRAM','DRAFT','INCOMING_MESSAGE',$4::jsonb,$5::jsonb,$6)
    returning id,status,draft_config,version,created_at,updated_at,published_at`,
  [workspace, connection, config.name, JSON.stringify(config.trigger), JSON.stringify(config), actor])
  return stored(result.rows[0])
}

// Saving an unfinished flow is fine. Publishing it would leave unreachable
// messages or links that the delivery worker would reject.
export function validateChatDelivery(config: ChatAutomationConfig) {
  const destinations = new Set<string>()
  for (const step of config.steps) for (const choice of step.choices) {
    if (choice.action === 'website' && choice.target) destinations.add(purchaseUrl(choice.target))
  }
  const reachable = new Set([config.steps[0].id])
  for (const id of reachable) {
    const step = config.steps.find(item => item.id === id)!
    const labels = new Set<string>()
    for (const choice of step.choices) {
      const label = choice.label.toLocaleLowerCase()
      if (labels.has(label)) problem(422, 'DUPLICATE_CHOICE', 'Use distinct reply choices in each message.')
      labels.add(label)
      if (choice.action === 'next_step' && choice.target) reachable.add(choice.target)
    }
    for (const [url] of [step.text, ...step.choices.map(choice => choice.label)].join(' ').matchAll(salesUrls)) {
      if (!destinations.has(url)) problem(422, 'CHAT_REPLY_LINK_NOT_APPROVED', 'Add links using an Open website choice before publishing.')
    }
  }
  if (reachable.size !== config.steps.length) problem(422, 'UNREACHABLE_MESSAGE', 'Connect every message to the first message using reply choices.')
}

async function checkDelivery(db: Db, workspace: string, id: string, accounts: ReadonlySet<string>, version: number | null) {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  const { rows: [ready] } = await db.query<SendingAccount & {config: unknown}>(
    `select case when $3::int is null then a.published_config else a.draft_config end as config,
      c.external_account_id,c.state,c.granted_scopes,c.expires_at,k.connection_id is not null as credentials
     from automations a join channel_connections c on (c.workspace_id,c.id)=(a.workspace_id,a.connection_id)
     left join instagram_connection_credentials k on k.connection_id=c.id
     where a.workspace_id=$1 and a.id=$2 and a.trigger_type='INCOMING_MESSAGE'
       and ($3::int is null or a.version=$3) for update of a`,
  [workspace, id, version])
  if (!ready) problem(409, 'AUTOMATION_VERSION_CONFLICT', 'Save the latest draft before publishing.')
  if (!ready.config) problem(404, 'AUTOMATION_NOT_FOUND', 'Published automation not found.')
  const config = parseChatAutomationConfig(ready.config)
  validateChatDelivery(config)
  if (!accounts.has(config.accountId)) problem(409, 'SENDING_PAUSED', 'This Instagram account needs approval for sending.')
  if (!canSend(ready, config.accountId, accounts)) {
    problem(409, 'INSTAGRAM_CONNECTION_REQUIRED', 'Reconnect Instagram and grant profile, comments and messaging permissions.')
  }
}

export async function publishChatAutomation(db: Db, workspace: string, id: string, expectedVersion: unknown, accounts: ReadonlySet<string>) {
  if (typeof expectedVersion !== 'number' || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    problem(422, 'INVALID_VERSION', 'Save the latest draft before publishing.')
  }
  await checkDelivery(db, workspace, id, accounts, expectedVersion)
  const result = await db.query(`update automations set status='PUBLISHED',published_config=draft_config,published_version=published_version+1,
    version=version+1,published_at=now(),updated_at=now() where workspace_id=$1 and id=$2 and version=$3
    returning id,status,draft_config,version,created_at,updated_at,published_at`, [workspace, id, expectedVersion])
  return stored(result.rows[0])
}

export async function setChatAutomationStatus(db: Db, workspace: string, id: string, status: 'PAUSED' | 'PUBLISHED', accounts: ReadonlySet<string>) {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  if (status === 'PUBLISHED') await checkDelivery(db, workspace, id, accounts, null)
  const result = await db.query(`update automations set status=$3,version=version+1,updated_at=now() where workspace_id=$1 and id=$2 and published_config is not null
    and published_version>0 and published_at is not null and trigger_type='INCOMING_MESSAGE'
    returning id,status,draft_config,version,created_at,updated_at,published_at`, [workspace, id, status])
  if (!result.rows[0]) problem(404, 'AUTOMATION_NOT_FOUND', 'Published automation not found.')
  if (status === 'PAUSED') {
    await db.query(`update automation_executions set status='FAILED',error_code='AUTOMATION_PAUSED',completed_at=now(),updated_at=now()
      where workspace_id=$1 and automation_id=$2 and status in ('RUNNING','WAITING')`, [workspace, id])
    await db.query(`with cancelled as (
      update reply_actions a set state='CANCELLED',last_error_code='AUTOMATION_PAUSED',updated_at=now()
      from sales_inquiries i where (a.workspace_id,a.inquiry_id)=(i.workspace_id,i.id)
      and i.workspace_id=$1 and i.decision->>'automation_id'=$2::text
      and i.decision->>'reason_code'='PUBLISHED_CHAT_AUTOMATION'
      and a.state in ('PENDING','RETRYABLE_FAILURE','CLAIMED') returning a.inquiry_id
    ) update sales_inquiries set state='IGNORED',updated_at=now()
      where workspace_id=$1 and id in (select inquiry_id from cancelled)`, [workspace, id])
  }
  return stored(result.rows[0])
}

export async function deleteChatAutomation(db: Db, workspace: string, id: string) {
  const result = await db.query("delete from automations where workspace_id=$1 and id=$2 and trigger_type='INCOMING_MESSAGE'", [workspace, id])
  if (!result.rowCount) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
}

export async function duplicateChatAutomation(db: Db, workspace: string, actor: string, id: string) {
  const original = await getChatAutomation(db, workspace, id)
  return saveChatAutomation(db, workspace, actor, { ...original, name: `${original.name} copy`.slice(0, 80) })
}
