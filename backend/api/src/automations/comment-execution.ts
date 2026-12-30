import { matchesComment, type CommentAutomation } from '@narrial/contracts'
import type { Db } from '../sales/db.js'
import { privateMessage } from './comment-automations.js'

type IncomingComment = {
  workspace: string; connection: string; account: string; conversation: string; inquiry: string; receipt: string
  comment: string; media: string; body: string; time: Date
}

export function commentReply(config: CommentAutomation, comment: string) {
  const replies = config.publicReply.replies
  return config.publicReply.enabled ? replies[Number(BigInt(comment) % BigInt(replies.length))] : null
}

export async function queueCommentAction(db: Db, workspace: string, inquiry: string, type: 'PRIVATE_REPLY' | 'PUBLIC_REPLY', text: string, seconds = 0) {
  await db.query(`insert into reply_actions (workspace_id,inquiry_id,type,final_text,idempotency_key,next_attempt_at)
    values ($1,$2,$3,$4,$5,now()+make_interval(secs=>$6)) on conflict (inquiry_id,type) do nothing`,
  [workspace, inquiry, type, text, `comment:${inquiry}:${type}`, seconds])
}

export async function executePublishedComment(db: Db, input: IncomingComment) {
  // The receipt, match, and first send are committed together. Never fall back
  // to a second rule (or the catalog auto-reply) for the same matched comment.
  const { rows } = await db.query<{ id: string; published_version: number; published_config: CommentAutomation }>(
    `select id,published_version,published_config from automations
     where workspace_id=$1 and connection_id=$2 and status='PUBLISHED' and trigger_type='COMMENT_TO_DM'
       and published_version>0 and date_trunc('second',greatest(published_at,updated_at))<=$3
       and published_config->>'accountId'=$4
       and (published_config->>'mediaSelectionMode'='any' or published_config->>'selectedMediaId'=$5)
     order by (published_config->>'mediaSelectionMode'='specific') desc,
       (published_config->>'keywordMode'='keywords') desc,(published_config->>'keywordMatch'='exact') desc,
       published_at desc,id`, [input.workspace,input.connection,input.time,input.account,input.media])
  const rule = rows.find(row => matchesComment(input.body, row.published_config))
  if (!rule) return false
  const config = rule.published_config
  const dm = config.directMessage.enabled
  const text = dm ? privateMessage(config) : commentReply(config, input.comment)!
  const delay = config.delay.enabled ? config.delay.duration * (config.delay.unit === 'minutes' ? 60 : 1) : 0
  const decision = { action: 'reply', intent: 'other', product_ids: [], fact_references: [], reply_text: text,
    reason_code: 'PUBLISHED_COMMENT_AUTOMATION', automation_id: rule.id, automation_version: rule.published_version }
  await db.query(`update sales_inquiries set state='READY',decision=$3,updated_at=now() where workspace_id=$1 and id=$2`,
    [input.workspace,input.inquiry,JSON.stringify(decision)])
  await db.query(`update webhook_receipts set processing_state='PROCESSED',processed_at=now() where workspace_id=$1 and id=$2`,
    [input.workspace,input.receipt])
  await db.query(`insert into automation_executions (workspace_id,automation_id,conversation_id,published_version,current_step_id)
    values ($1,$2,$3,$4,$5)`, [input.workspace,rule.id,input.conversation,rule.published_version,input.inquiry])
  await queueCommentAction(db, input.workspace, input.inquiry, dm ? 'PRIVATE_REPLY' : 'PUBLIC_REPLY', text, delay)
  return true
}

export async function checkCommentSend(db: Db, event: {
  workspace_id: string; id: string; kind: string; provider_id: string; body: string; media_id: string | null
  decision: { automation_id?: string; automation_version?: number } | null
}, conversation: { connection_id: string; account_id: string }, claim: { type: string; final_text: string }) {
  if (event.kind !== 'COMMENT' || !event.decision?.automation_id || !event.media_id) return null
  const {rows: [row]} = await db.query<{published_config: CommentAutomation}>(`select a.published_config from automations a
    join automation_executions e on (e.workspace_id,e.automation_id,e.published_version)=(a.workspace_id,a.id,a.published_version)
    where a.workspace_id=$1 and a.id=$2 and a.connection_id=$3 and a.published_version=$4 and a.status='PUBLISHED'
    and a.trigger_type='COMMENT_TO_DM' and e.current_step_id=$5 and e.status='RUNNING' for share of a`,
  [event.workspace_id,event.decision.automation_id,conversation.connection_id,event.decision.automation_version,event.id])
  const config = row?.published_config
  if (!config || config.accountId !== conversation.account_id || !matchesComment(event.body,config) ||
    (config.mediaSelectionMode === 'specific' && config.selectedMediaId !== event.media_id)) return null
  const publicText = commentReply(config, event.provider_id)
  if (claim.type === 'PRIVATE_REPLY' && config.directMessage.enabled && claim.final_text === privateMessage(config)) {
    return { next: publicText }
  }
  if (claim.type === 'PUBLIC_REPLY' && publicText === claim.final_text) return { next: null }
  return null
}
