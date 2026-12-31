import type { PublishedAutomation } from '@narrial/contracts'
import { problem, uuid, type Db } from '../sales/db.js'

export async function cancelQueuedReplies(db: Db, workspace: string, id: string, type: PublishedAutomation['type'],
  reason: 'AUTOMATION_CHANGED' | 'AUTOMATION_PAUSED' | 'AUTOMATION_DELETED') {
  const source = type === 'COMMENT_TO_DM' ? 'PUBLISHED_COMMENT_AUTOMATION' : 'PUBLISHED_CHAT_AUTOMATION'
  await db.query(`with cancelled as (
    update reply_actions r set state='CANCELLED',last_error_code=$4,updated_at=now()
    from sales_inquiries i where (r.workspace_id,r.inquiry_id)=(i.workspace_id,i.id)
    and i.workspace_id=$1 and i.decision->>'automation_id'=$2 and i.decision->>'reason_code'=$3
    and r.state in ('PENDING','RETRYABLE_FAILURE','CLAIMED') returning r.inquiry_id
  ) update sales_inquiries set state='IGNORED',updated_at=now() where workspace_id=$1 and id in (select inquiry_id from cancelled)`,
  [workspace, id, source, reason])
}

export async function deleteAutomation(db: Db, workspace: string, id: string, type: PublishedAutomation['type']) {
  if (!uuid.test(id)) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  const { rows } = await db.query<{ id: string }>(
    'delete from automations where workspace_id=$1 and id=$2 and trigger_type=$3 returning id', [workspace, id, type])
  if (!rows.length) problem(404, 'AUTOMATION_NOT_FOUND', 'Automation not found.')
  // Executions cascade on delete, but queued replies belong to inbox conversations.
  await cancelQueuedReplies(db, workspace, rows[0].id, type, 'AUTOMATION_DELETED')
}
