import type { InstagramContact } from '@narrial/contracts'
import type { Db } from './db.js'

// Use the actual inbound media, including for rules targeting all posts. Prefer
// the first matched comment, then a chat trigger, then the earliest inbound event.
export async function instagramContacts(db: Db, workspace: string) {
  const { rows } = await db.query<InstagramContact>(`with inbound as (
      select s.contact_id,i.id,i.kind,i.occurred_at,i.created_at,i.media_id,
        i.decision->>'automation_id' as automation_id
      from sales_conversations s join sales_inquiries i
        on (i.workspace_id,i.conversation_id)=(s.workspace_id,s.id)
      where s.workspace_id=$1 and i.kind in ('COMMENT','DM')
    ), origins as (
      select distinct on (contact_id) contact_id,kind,media_id,automation_id,
        (count(*) filter (where kind='COMMENT') over (partition by contact_id))::int as comments,
        (count(*) filter (where kind='DM') over (partition by contact_id))::int as dms
      from inbound
      order by contact_id,case when automation_id is null then 2 when kind='COMMENT' then 0 else 1 end,
        occurred_at,created_at,id
    ), clicks as (
      select i.contact_id,count(*)::int as opens
      from inbound i join reply_actions r on r.workspace_id=$1 and r.inquiry_id=i.id and r.state='SENT'
      join sales_tracked_links l on (l.workspace_id,l.action_id)=(r.workspace_id,r.id)
      join sales_link_opens o on o.link_id=l.id
      group by i.contact_id
    )
    select c.id,c.external_user_id as "instagramId",c.username_snapshot as username,
      c.first_seen_at as "firstSeenAt",c.last_seen_at as "lastSeenAt",
      coalesce(src.comments,0) as comments,coalesce(src.dms,0) as "directMessages",
      coalesce(clicks.opens,0) as "linkOpens",src.kind as "sourceKind",
      a.published_config->>'name' as "automationName",src.media_id as "mediaId",
      m.media_type as "mediaType",m.caption_excerpt as caption,m.permalink
    from contacts c join channel_connections ch on (ch.workspace_id,ch.id)=(c.workspace_id,c.connection_id)
    left join origins src on src.contact_id=c.id
    left join clicks on clicks.contact_id=c.id
    left join automations a on (a.workspace_id,a.connection_id,a.id::text)=(c.workspace_id,c.connection_id,src.automation_id)
    left join media_items m on (m.workspace_id,m.connection_id,m.external_media_id)=(c.workspace_id,c.connection_id,src.media_id)
    where c.workspace_id=$1 and ch.provider='INSTAGRAM'
    order by c.last_seen_at desc,c.id`, [workspace])
  return rows
}
