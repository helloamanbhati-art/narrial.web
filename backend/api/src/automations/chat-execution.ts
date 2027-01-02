import type { StoryAutomation } from '@narrial/contracts'
import { matchMediaAutomation, storySteps } from './media-automations.js'
import type { Db } from '../sales/db.js'
import { parseChatAutomationConfig, type ChatAutomationConfig, type ChatStep } from './chat-automations.js'

type IncomingChat = {
  workspaceId: string
  connectionId: string
  conversationId: string
  inquiryId: string
  receiptId: string
  providerEventId: string
  accountId: string
  username: string | null
  body: string
  storyId?: string
  occurredAt?: Date
  recoveredMessageTime?: Date | null
}

function matches(message: string, config: ChatAutomationConfig) {
  const normalize = (value: string) => config.trigger.caseInsensitive ? value.toLocaleLowerCase() : value
  const candidate = normalize(message.trim())
  if (!candidate) return false
  if (config.trigger.mode === 'any') return true
  return config.trigger.keywords.some(keyword => config.trigger.mode === 'exact' ? candidate === normalize(keyword)
    : config.trigger.mode === 'starts_with' ? candidate.startsWith(normalize(keyword)) : candidate.includes(normalize(keyword)))
}

// Respect exact merchant labels first. Only relax punctuation and polite filler
// when a single option matches, so a question cannot activate a different step.
function matchChoice(choices: ChatStep['choices'], body: string) {
  const text = body.trim().toLowerCase()
  const exact = choices.find(item => item.label.toLowerCase() === text)
  if (exact) return exact
  const clean = (value: string) => value.toLowerCase().replace(/[!?.,।]+$/u, '').trim()
  const short = clean(text).replace(/^(?:please|pls|plz)\s+/, '').replace(/,?\s+(?:please|pls|plz)$/, '')
  const matches = choices.filter(item => clean(item.label) === short)
  if (short && matches.length === 1) return matches[0]
  if (/^[1-9]$/.test(short)) return choices[Number(short) - 1]
}

function messageText(step: ChatStep, input: IncomingChat, businessName: string | null) {
  const values = {
    first_name: input.username?.split(/[._-]/)[0] || 'there',
    username: input.username ? `@${input.username.replace(/^@/, '')}` : 'there',
    business_name: businessName || 'our team',
  }
  const body = step.text.replace(/{{\s*(first_name|username|business_name)\s*}}/g, (_, key: keyof typeof values) => values[key])
  const replies = step.choices.map(choice => choice.label).filter(Boolean)
  return replies.length ? `${body}\n\nReply with: ${replies.join(' · ')}` : body
}

async function queueStep(db: Db, input: IncomingChat, automation: { id: string; published_version: number }, step: ChatStep, executionId?: string, story?: StoryAutomation) {
  let reply = step.text
  if (!story) {
    const { rows: [profile] } = await db.query<{account_username: string | null}>(
      'select account_username from channel_connections where workspace_id=$1 and id=$2', [input.workspaceId, input.connectionId])
    reply = messageText(step, input, profile?.account_username ?? null)
  }
  const storyPrompt = Boolean(story && step.choices.length)
  const delay = !executionId && story?.delay.enabled ? story.delay.duration * (story.delay.unit === 'minutes' ? 60 : 1) : 0
  const decision = { intent: 'other', action: 'reply', product_ids: [], fact_references: [], reply_text: reply,
    ...(storyPrompt ? { story_prompt: true } : {}),
    reason_code: 'PUBLISHED_CHAT_AUTOMATION', automation_id: automation.id, automation_version: automation.published_version }
  await db.query(`update sales_inquiries set state='READY',decision=$3::jsonb,updated_at=now() where workspace_id=$1 and id=$2`,
    [input.workspaceId, input.inquiryId, JSON.stringify(decision)])
  await db.query(`insert into reply_actions (workspace_id,inquiry_id,type,final_text,idempotency_key,next_attempt_at)
    values ($1,$2,'DM_REPLY',$3,$4,now()+make_interval(secs=>$5)) on conflict (inquiry_id,type) do nothing`,
    [input.workspaceId, input.inquiryId, reply, `chat:${automation.id}:${automation.published_version}:${input.providerEventId}`, delay])
  await db.query(`update webhook_receipts set processing_state='PROCESSED',processed_at=now() where workspace_id=$1 and id=$2`, [input.workspaceId, input.receiptId])
  // Only accept typed choices after the prompt has actually been delivered.
  const status = storyPrompt ? 'RUNNING' : step.choices.length ? 'WAITING' : 'COMPLETED'
  if (executionId) await db.query(`update automation_executions set current_step_id=$3,status=$4,completed_at=case when $4='COMPLETED' then now() end,updated_at=now()
    where workspace_id=$1 and id=$2`, [input.workspaceId, executionId, step.id, status])
  else await db.query(`insert into automation_executions (workspace_id,automation_id,conversation_id,published_version,current_step_id,status,completed_at)
    values ($1,$2,$3,$4,$5,$6,case when $6='COMPLETED' then now() end)`,
  [input.workspaceId, automation.id, input.conversationId, automation.published_version, storyPrompt ? input.inquiryId : step.id, status])
}

export async function executePublishedChatAutomation(db: Db, input: IncomingChat): Promise<boolean> {
  // Explicit replies take priority over pending choices and generic DM triggers.
  if (input.storyId && input.occurredAt) {
    const rule = await matchMediaAutomation(db, 'STORY_REPLY', {
      workspace: input.workspaceId, connection: input.connectionId, time: input.occurredAt,
      account: input.accountId, media: input.storyId, body: input.body,
    })
    if (rule) {
      await db.query(`update automation_executions set status='COMPLETED',completed_at=now(),updated_at=now()
        where workspace_id=$1 and conversation_id=$2 and status='WAITING'`, [input.workspaceId, input.conversationId])
      await queueStep(db, input, rule, storySteps(rule.published_config)[0], undefined, rule.published_config)
      return true
    }
  }
  const { rows: [active] } = await db.query<{id: string; automation_id: string; current_step_id: string; published_version: number; published_config: unknown; trigger_type: string; updated_at: Date}>(
    `select e.id,e.automation_id,e.current_step_id,e.published_version,a.published_config,a.trigger_type,e.updated_at from automation_executions e
     join automations a on (a.workspace_id,a.id)=(e.workspace_id,e.automation_id)
     where e.workspace_id=$1 and e.conversation_id=$2 and e.status='WAITING' and a.status='PUBLISHED' and a.trigger_type in ('INCOMING_MESSAGE','STORY_REPLY')
     and e.published_version=a.published_version and a.connection_id=$3 and e.updated_at>now()-interval '24 hours'
     order by e.started_at desc,e.id limit 1 for update of e`, [input.workspaceId, input.conversationId, input.connectionId])
  if (active) {
    if (input.recoveredMessageTime && input.recoveredMessageTime < active.updated_at) return false
    const story = active.trigger_type === 'STORY_REPLY' ? active.published_config as StoryAutomation : undefined
    const config = story ? { accountId: story.accountId, steps: storySteps(story) } : parseChatAutomationConfig(active.published_config)
    const current = config.steps.find(step => step.id === active.current_step_id)
    const choice = current && matchChoice(current.choices, input.body)
    if (!choice || config.accountId !== input.accountId) return false
    const automation = { id: active.automation_id, published_version: active.published_version }
    if (choice.action === 'handoff') {
      await db.query(`update automation_executions set status='HANDED_OFF',completed_at=now(),updated_at=now() where workspace_id=$1 and id=$2`, [input.workspaceId, active.id])
      await db.query(`update sales_conversations set paused=true,state='HUMAN_HANDLING',updated_at=now() where workspace_id=$1 and id=$2`, [input.workspaceId, input.conversationId])
      await db.query(`update sales_inquiries set state='IGNORED',updated_at=now() where workspace_id=$1 and id=$2`, [input.workspaceId, input.inquiryId])
      await db.query(`update webhook_receipts set processing_state='PROCESSED',processed_at=now() where workspace_id=$1 and id=$2`, [input.workspaceId, input.receiptId])
      return true
    }
    if (choice.action === 'website' && choice.target) {
      const step = { id: `${current!.id}-website`, type: 'text' as const, text: choice.target, choices: [] }
      await queueStep(db, input, automation, step, active.id)
      return true
    }
    const next = config.steps.find(step => step.id === choice.target)
    if (!next) return false
    await queueStep(db, input, automation, next, active.id, story)
    return true
  }

  const candidates = await db.query<{id: string; published_version: number; published_config: unknown}>(
    `select id,published_version,published_config from automations where workspace_id=$1 and connection_id=$2
     and status='PUBLISHED' and channel='INSTAGRAM' and trigger_type='INCOMING_MESSAGE'
     and ($3::timestamptz is null or (published_at <= $3 and updated_at <= $3))
     order by case published_config->'trigger'->>'mode' when 'exact' then 0 when 'starts_with' then 1 when 'contains' then 2 else 3 end,
       published_at,id`,
  [input.workspaceId, input.connectionId, input.recoveredMessageTime ?? null])
  for (const automation of candidates.rows) {
    const config = parseChatAutomationConfig(automation.published_config)
    if (config.accountId !== input.accountId || !matches(input.body, config)) continue
    await queueStep(db, input, automation, config.steps[0])
    return true
  }
  return false
}
