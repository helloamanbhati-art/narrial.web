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
      case when a.trigger_type='COMMENT_TO_DM' then a.trigger_config else a.published_config->'trigger' end as trigger,
      c.external_account_id,c.state,c.granted_scopes,c.expires_at,k.connection_id is not null as credentials,
      activity.buckets,coalesce(activity.hits,0) as hits,coalesce(sends.replies,0) as replies,
      coalesce(sends.clicks,0) as clicks,coalesce(sends.tracked,0) as tracked,coalesce(sends.clicked,0) as clicked
    from automations a join channel_connections c on (c.workspace_id,c.id)=(a.workspace_id,a.connection_id)
    left join instagram_connection_credentials k on k.connection_id=c.id
    left join activity on activity.automation_id=a.id
    left join sends on sends.automation_id=a.id::text
    where a.workspace_id=$1 and a.channel='INSTAGRAM'
      and a.status in ('PUBLISHED','PAUSED') and a.published_version>0 and a.published_at is not null
      and a.published_config is not null and ((a.trigger_type='INCOMING_MESSAGE' and a.published_config->'steps'->0 is not null)
        or (a.trigger_type='COMMENT_TO_DM' and a.published_config->>'type'='COMMENT_TO_DM'))
    order by a.published_at desc,a.id`, [workspace, cutoff])
  return rows.map(row => ({
    id: row.id, type: row.trigger_type, mediaId: row.media_id, name: row.name, trigger: row.trigger, publishedAt: row.published_at.toISOString(),
    status: row.status === 'PAUSED' ? 'paused' : canSend(row, row.account, accounts) ? 'live' : 'blocked',
    hits: row.hits, replies: row.replies, clicks: row.clicks,
    clickRate: row.tracked ? 100 * row.clicked / row.tracked : null,
    dailyHits: Array.from({ length: 7 }, (_, index) => row.buckets?.[6 - index] ?? 0),
  }))
}
