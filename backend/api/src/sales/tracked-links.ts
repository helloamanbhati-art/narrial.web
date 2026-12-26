import { purchaseUrl } from './catalog.js'
import { uuid, type Db } from './db.js'

export const salesUrls = /(?:https?:\/\/|www\.)[^\s<>]+/gi

export async function trackReplyLinks(db: Db, workspace: string, actionId: string, text: string, origin: string): Promise<string> {
  const urls = [...new Set([...text.matchAll(salesUrls)].map(([url]) => url))]
  const replacements = new Map<string, string>()
  for (const url of urls) {
    const destination = purchaseUrl(url)
    if (new URL(destination).origin === origin) continue
    const { rows: [link] } = await db.query<{ id: string }>(`insert into sales_tracked_links (workspace_id,action_id,destination)
      values ($1,$2,$3) on conflict (workspace_id,action_id,destination) do update set destination=excluded.destination returning id`,
    [workspace, actionId, destination])
    replacements.set(url, `${origin}/api/sales-links/${link.id}`)
  }
  return text.replace(salesUrls, url => replacements.get(url) ?? url)
}

export async function openSalesLink(db: Db, id: string, recordOpen: boolean): Promise<string | null> {
  if (!uuid.test(id)) return null
  const { rows: [link] } = await db.query<{ destination: string }>(`with target as (
    select l.id,l.destination from sales_tracked_links l join reply_actions a on (a.workspace_id,a.id)=(l.workspace_id,l.action_id)
    where l.id=$1 and a.state in ('SENT','UNKNOWN') for key share of l,a
  ), recorded as (insert into sales_link_opens (link_id) select id from target where $2::boolean)
  select destination from target`, [id, recordOpen])
  return link ? purchaseUrl(link.destination) : null
}
