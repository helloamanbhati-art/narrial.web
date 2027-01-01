import type { InstagramContact } from '@narrial/contracts'
import { decryptAccessToken, type EncryptedToken } from '../meta/token-encryption.js'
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
    select c.id,s.id as "conversationId",c.external_user_id as "instagramId",c.username_snapshot as username,
      c.first_seen_at as "firstSeenAt",c.last_seen_at as "lastSeenAt",
      coalesce(src.comments,0) as comments,coalesce(src.dms,0) as "directMessages",
      coalesce(clicks.opens,0) as "linkOpens",src.kind as "sourceKind",
      a.published_config->>'name' as "automationName",src.media_id as "mediaId",
      m.media_type as "mediaType",m.caption_excerpt as caption,m.permalink
    from contacts c join channel_connections ch on (ch.workspace_id,ch.id)=(c.workspace_id,c.connection_id)
    left join sales_conversations s on (s.workspace_id,s.connection_id,s.account_id,s.contact_id)
      =(c.workspace_id,c.connection_id,ch.external_account_id,c.id)
    left join origins src on src.contact_id=c.id
    left join clicks on clicks.contact_id=c.id
    left join automations a on (a.workspace_id,a.connection_id,a.id::text)=(c.workspace_id,c.connection_id,src.automation_id)
    left join media_items m on (m.workspace_id,m.connection_id,m.external_media_id)=(c.workspace_id,c.connection_id,src.media_id)
    where c.workspace_id=$1 and ch.provider='INSTAGRAM'
    order by c.last_seen_at desc,c.id`, [workspace])
  return rows
}

type PictureSource = EncryptedToken & { sender: string; account: string; version: number }

export function createContactPictureLookup(db: Db, fetchPicture: (sender: string, token: string) => Promise<string | null>,
  encryptionKey: Uint8Array) {
  // Never use the cache as authorization. Recheck the account and inbound DM on each request.
  const cache = new Map<string, { until: number; result: Promise<string | null> }>()
  return async (workspace: string, contact: string) => {
    const { rows: [row] } = await db.query<PictureSource>(`select c.external_user_id as sender,
      ch.external_account_id as account, ch.version, k.encrypted_access_token as ciphertext,
      k.initialization_vector as "initializationVector", k.authentication_tag as "authenticationTag",
      k.encryption_key_version as "keyVersion"
      from contacts c join channel_connections ch on (ch.workspace_id,ch.id)=(c.workspace_id,c.connection_id)
      join instagram_connection_credentials k on k.connection_id=ch.id
      where c.workspace_id=$1 and c.id=$2 and ch.provider='INSTAGRAM' and ch.state='ACTIVE'
        and (ch.expires_at is null or ch.expires_at>now()) and k.encryption_key_version=1
        and 'instagram_manage_messages'=any(ch.granted_scopes)
        and exists (select 1 from sales_conversations s join sales_inquiries i
          on (i.workspace_id,i.conversation_id)=(s.workspace_id,s.id)
          where (s.workspace_id,s.connection_id,s.contact_id)=(c.workspace_id,c.connection_id,c.id)
          and s.account_id=ch.external_account_id and i.kind='DM')`, [workspace, contact])
    if (!row) return null
    const key = [workspace, contact, row.account, row.version].join(':')
    const cached = cache.get(key)
    if (cached && cached.until > Date.now()) return cached.result
    if (cache.size >= 1000) cache.delete(cache.keys().next().value!)
    const result = Promise.resolve().then(() => fetchPicture(row.sender, decryptAccessToken(row, encryptionKey)))
      .catch(() => null)
    const entry = { until: Date.now() + 600_000, result }
    cache.set(key, entry)
    const url = await result
    if (!url) entry.until = Date.now() + 60_000
    return url
  }
}
