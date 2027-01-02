import type { PublishedAutomation } from '@narrial/contracts'
import type { Db } from '../sales/db.js'
import { canSend, type SendingAccount } from './chat-automations.js'

type Publication = SendingAccount & {
  id: string
  name: string
  account: string
  trigger: PublishedAutomation['trigger']
  trigger_type: PublishedAutomation['type']
  media_id: string | null
  comment_delivery: PublishedAutomation['commentDelivery'] | null
  chat_delivery: PublishedAutomation['chatDelivery'] | null
  status: 'PUBLISHED' | 'PAUSED'
  published_at: Date
  buckets: Record<string, number> | null
  hits: number
  replies: number
  clicks: number
  tracked: number
  clicked: number
}

// One hit per conversation flow start, even when several steps send messages.
// Aggregate executions and sends separately so repeated opens never multiply hits.
export async function publishedAutomations(db: Db, workspace: string, accounts: ReadonlySet<string>, cutoff: Date | null): Promise<PublishedAutomation[]> {
  const { rows } = await db.query<Publication>(`with starts as (
      select automation_id, floor(extract(epoch from (now()-started_at))/86400)::int as age, count(*)::int as hits
      from automation_executions where workspace_id=$1 and started_at<=now()
        and ($2::timestamptz is null or started_at >= $2)
      group by automation_id,age
    ), activity as (
      select automation_id, sum(hits)::int as hits, jsonb_object_agg(age,hits) filter (where age<7) as buckets
      from starts group by automation_id
    ), sends as (
      select i.decision->>'automation_id' as automation_id,
        count(distinct r.id) filter (where $2 is null or r.sent_at >= $2)::int as replies,
        count(distinct r.id) filter (where l.id is not null and ($2 is null or r.sent_at >= $2))::int as tracked,
        count(distinct r.id) filter (where o.link_id is not null and ($2 is null or r.sent_at >= $2))::int as clicked,
        count(o.link_id)::int as clicks
      from sales_inquiries i join reply_actions r on (r.workspace_id,r.inquiry_id)=(i.workspace_id,i.id)
      left join sales_tracked_links l on (l.workspace_id,l.action_id)=(r.workspace_id,r.id)
      left join sales_link_opens o on o.link_id=l.id and ($2 is null or o.opened_at >= $2)
      where i.workspace_id=$1 and i.decision->>'reason_code' in ('PUBLISHED_CHAT_AUTOMATION','PUBLISHED_COMMENT_AUTOMATION')
        and r.state='SENT' and r.actor_clerk_user_id is null
      group by i.decision->>'automation_id'
    )
    select a.id,a.status,a.published_at,a.published_config->>'name' as name,
      a.published_config->>'accountId' as account,a.trigger_type,a.published_config->>'selectedMediaId' as media_id,
      case when a.trigger_type in ('COMMENT_TO_DM','STORY_REPLY') then a.trigger_config else a.published_config->'trigger' end as trigger,
      c.external_account_id,c.state,c.granted_scopes,c.expires_at,k.connection_id is not null as credentials,
      case when a.trigger_type='COMMENT_TO_DM' then
        case when latest.status='COMPLETED' then 'sent'
          when latest.status='RUNNING' then 'queued'
          when latest.error_code in ('META_OUTCOME_UNKNOWN','WORKER_INTERRUPTED') then 'unknown'
          when latest.status='FAILED' then 'failed'
          when exists (select 1 from sales_inquiries i join sales_conversations s
            on (s.workspace_id,s.id)=(i.workspace_id,i.conversation_id)
            where s.workspace_id=a.workspace_id and s.connection_id=a.connection_id and i.kind='COMMENT'
            and i.occurred_at>=date_trunc('second',a.updated_at)
            and (a.published_config->>'selectedMediaId' is null or i.media_id=a.published_config->>'selectedMediaId'))
          then 'unmatched' else 'waiting' end
      end as comment_delivery,
      case when a.trigger_type in ('INCOMING_MESSAGE','STORY_REPLY') then
        case when dm.state='SENT' then 'sent'
          when dm.state='UNKNOWN' then 'unknown'
          when dm.state='PERMANENT_FAILURE' then 'failed'
          when dm.state in ('PENDING','CLAIMED','RETRYABLE_FAILURE') then 'queued'
          else 'waiting' end
      end as chat_delivery,
      activity.buckets,coalesce(activity.hits,0) as hits,coalesce(sends.replies,0) as replies,
      coalesce(sends.clicks,0) as clicks,coalesce(sends.tracked,0) as tracked,coalesce(sends.clicked,0) as clicked
    from automations a join channel_connections c on (c.workspace_id,c.id)=(a.workspace_id,a.connection_id)
    left join instagram_connection_credentials k on k.connection_id=c.id
    left join lateral (select x.status,x.error_code from automation_executions x
      where a.trigger_type='COMMENT_TO_DM' and x.workspace_id=a.workspace_id and x.automation_id=a.id
        and x.published_version=a.published_version and x.started_at>=a.updated_at
      order by x.started_at desc,x.id desc limit 1) latest on true
    left join lateral (select r.state from sales_inquiries i join reply_actions r
      on (r.workspace_id,r.inquiry_id)=(i.workspace_id,i.id)
      where a.trigger_type in ('INCOMING_MESSAGE','STORY_REPLY') and i.workspace_id=a.workspace_id and i.kind='DM'
        and i.decision->>'reason_code'='PUBLISHED_CHAT_AUTOMATION'
        and i.decision->>'automation_id'=a.id::text and i.decision->>'automation_version'=a.published_version::text
        and r.actor_clerk_user_id is null and r.type='DM_REPLY'
      order by r.created_at desc,r.id desc limit 1) dm on true
    left join activity on activity.automation_id=a.id
    left join sends on sends.automation_id=a.id::text
    where a.workspace_id=$1 and a.channel='INSTAGRAM'
      and a.status in ('PUBLISHED','PAUSED') and a.published_version>0 and a.published_at is not null
      and a.published_config is not null and ((a.trigger_type='INCOMING_MESSAGE' and a.published_config->'steps'->0 is not null)
        or (a.trigger_type in ('COMMENT_TO_DM','STORY_REPLY') and a.published_config->>'type'=a.trigger_type))
    order by a.published_at desc,a.id`, [workspace, cutoff])
  return rows.map(row => ({
    id: row.id, type: row.trigger_type, mediaId: row.media_id, name: row.name, trigger: row.trigger, publishedAt: row.published_at.toISOString(),
    status: row.status === 'PAUSED' ? 'paused' : canSend(row, row.account, accounts) ? 'live' : 'blocked',
    hits: row.hits, replies: row.replies, clicks: row.clicks,
    ...(row.comment_delivery ? { commentDelivery: row.comment_delivery } : {}),
    ...(row.chat_delivery ? { chatDelivery: row.chat_delivery } : {}),
    clickRate: row.tracked ? 100 * row.clicked / row.tracked : null,
    dailyHits: Array.from({ length: 7 }, (_, index) => row.buckets?.[6 - index] ?? 0),
  }))
}
