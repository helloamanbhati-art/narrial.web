import type { WebsiteConnection, WebsiteSnapshot } from '@narrial/contracts'
import type { InstagramBusinessProfile } from '../meta/meta-client.js'
import { feedFreshnessMs, websiteSourcePrefix, websiteSourceTitle } from './catalog.js'
import { audit, object, problem, transaction, type Database, type Db } from './db.js'
import { crawlStore } from './storefront.js'
import { websiteUrl, type ReadWebsitePage } from './website-catalog.js'
import { learnWebsite, type WebsiteModel } from './website-learning.js'

const active = "('checking','reading','analyzing','saving')"
export async function websiteStatus(db: Db, workspace: string, lock = false): Promise<WebsiteConnection | null> {
  const { rows: [row] } = await db.query<WebsiteConnection & { interrupted: boolean }>(`
    select scan_id as "scanId",url,stage,pages,error,snapshot,approved,
      stage in ${active} and started_at < now()-interval '2 minutes' as interrupted
    from website_connections where workspace_id=$1 ${lock ? 'for update' : ''}`, [workspace])
  if (!row) return null
  const { interrupted, ...status } = row
  return interrupted ? { ...status, stage: 'failed', error: 'Scan interrupted. Please try again.' } : status
}

type RecentMedia = () => Promise<{ accountId: string; items: InstagramBusinessProfile['recentMedia'] } | null>
const phrase = (text: string) => ' ' + (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(' ') + ' '
async function matchMedia(db: Db, workspace: string, snapshot: WebsiteSnapshot, media: RecentMedia) {
  if (!snapshot.products.length) return
  let recent
  try { recent = await media() } catch {
    snapshot.warnings.push('Instagram was unavailable. Map products to posts in AI Agents.')
    return
  }
  if (!recent) return
  const { rows } = await db.query<{id: string}>(`select distinct m.external_media_id as id from media_items m
    join media_products p on (p.workspace_id,p.media_id)=(m.workspace_id,m.id)
    where m.workspace_id=$1 and p.account_id=$2`, [workspace, recent.accountId])
  for (const item of recent.items.slice(0,25)) {
    if (!item.caption || rows.some(row => row.id === item.id)) continue
    const caption = phrase(item.caption)
    const candidates = snapshot.products.filter(p => {
      const sku = p.attributes.supplier_sku
      return item.caption?.includes(p.url) || (sku?.length >= 4 && caption.includes(phrase(sku))) ||
        (p.name.length >= 5 && caption.includes(phrase(p.name)))
    })
    if (candidates.length === 1) snapshot.matches.push({ accountId: recent.accountId, mediaId: item.id,
      mediaType: item.mediaType, caption: item.caption, sku: candidates[0].sku })
  }
}

export async function connectWebsite(db: Database, workspace: string, value: unknown, actor: string, requestId: string,
  options: { read?: ReadWebsitePage; model?: WebsiteModel; media: RecentMedia }) {
  const input = object(value)
  if (input.authorized !== true) problem(422,'WEBSITE_PERMISSION_REQUIRED','Confirm permission to read this website.')
  const url = websiteUrl(input.url)
  const scan = await transaction(db, async client => {
    await client.query('select id from workspaces where id=$1 for no key update',[workspace])
    const current = await websiteStatus(client, workspace, true)
    if (current?.approved && current.url !== url.href) problem(409,'WEBSITE_CHANGED','Disconnect the current website before connecting a different one.')
    if (current && input.scanId !== current.scanId) problem(409,'WEBSITE_CHANGED','Reload the website details and try again.')
    const result = await client.query<{ id: string }>(`insert into website_connections (workspace_id,url,stage)
      values ($1,$2,'checking') on conflict (workspace_id) do update set url=excluded.url,stage='checking',
      started_at=now(),scan_id=excluded.scan_id,pages=0,error=null,snapshot=null
      where website_connections.started_at < now()-interval '2 minutes' or
        (website_connections.stage not in ${active} and website_connections.started_at < now()-interval '30 seconds')
      returning scan_id as id`, [workspace, url.href])
    if (!result.rows.length) problem(429,'WEBSITE_BUSY','Wait at least 30 seconds between website scans.')
    await audit(client,workspace,actor,'sales.website.connect',workspace,requestId)
    return result.rows[0].id
  })
  // No database connection is held during DNS, HTTP, Meta or model calls.
  const update = async (stage: WebsiteConnection['stage'], count: number, snapshot?: WebsiteSnapshot, error?: string) => {
    const result = await db.query(`update website_connections set stage=$3,pages=$4,snapshot=$5,error=$6
      where workspace_id=$1 and scan_id=$2 and stage in ${active} returning scan_id`,
    [workspace,scan,stage,count,snapshot ? JSON.stringify(snapshot) : null,error ?? null])
    if (!result.rows.length) problem(409,'WEBSITE_CHANGED','The website connection has changed.')
  }
  let pagesRead = 0
  try {
    const observedAt = new Date().toISOString()
    const { pages, partial } = await crawlStore(url,observedAt, count => {
      pagesRead = count
      return update('reading',count)
    },options.read)
    await update('analyzing',pagesRead)
    const snapshot = await learnWebsite(pages,observedAt,options.model)
    if (partial) snapshot.warnings.push('Some links were blocked, unreadable or beyond the scan limit. Check coverage before approval.')
    await matchMedia(db, workspace, snapshot, options.media)
    await update('saving',pagesRead)
    await update('review',pagesRead,snapshot)
  } catch (cause) {
    const message = cause instanceof Error && object(cause).status === 422 ? cause.message : 'Could not finish the website scan. Check the public address and retry.'
    await update('failed',pagesRead,undefined,message)
  }
  return websiteStatus(db,workspace)
}

async function retireWebsite(db: Db, workspace: string, keep: string[]) {
  await db.query(`update knowledge_sources set status='ARCHIVED',updated_at=now()
    where workspace_id=$1 and title=$2 and status='APPROVED'`, [workspace,websiteSourceTitle])
  // Only retire items owned by this connector. Preserve unrelated imports and merchant mappings.
  await db.query(`delete from media_products m using catalog_products p
    where (p.workspace_id,p.id)=(m.workspace_id,m.product_id) and p.workspace_id=$1
      and p.sku like 'SITE-%' and p.facts->>'source' like $2 and not (p.sku=any($3::text[]))`,
  [workspace,websiteSourcePrefix+'%',keep])
  await db.query(`update catalog_products set verified_at=null,archived_at=now(),version=version+1,updated_at=now()
    where workspace_id=$1 and sku like 'SITE-%' and facts->>'source' like $2 and archived_at is null
    and not (sku=any($3::text[]))`, [workspace,websiteSourcePrefix+'%',keep])
}

// Called under the sales command's transaction and workspace lock. Client
// selections only refer to saved observations. Never trust posted product data.
export async function reviewWebsite(db: Db, workspace: string, value: unknown, actor: string, disconnect: boolean) {
  const input = object(value)
  const current = await websiteStatus(db,workspace,true)
  if (!current || current.scanId !== input.scanId) problem(409,'WEBSITE_CHANGED','Reload the latest website scan before continuing.')
  if (disconnect) {
    await retireWebsite(db,workspace,[])
    await db.query('delete from website_connections where workspace_id=$1',[workspace])
    return null
  }
  const snapshot = current.snapshot
  if (!snapshot || current.stage !== 'review') problem(409,'WEBSITE_NOT_READY','Review the latest completed scan.')
  if (Date.now() - Date.parse(snapshot.observedAt) >= feedFreshnessMs) problem(409,'WEBSITE_STALE','Scan the website again before approving.')
  const { skus, kinds, mediaIds } = input
  if (!Array.isArray(skus) || !Array.isArray(kinds) || !Array.isArray(mediaIds)) problem(422,'INVALID_SELECTION','Select website details to approve.')
  const products = snapshot.products.filter(item => skus.includes(item.sku))
  const facts = snapshot.facts.filter(fact => kinds.includes(fact.kind))
  const matches = snapshot.matches.filter(item => skus.includes(item.sku) && mediaIds.includes(item.mediaId))
  if (products.length !== skus.length || facts.length !== kinds.length || matches.length !== mediaIds.length || !(facts.length + products.length)) {
    problem(422,'INVALID_SELECTION','Select at least one valid product or fact from this scan.')
  }
  await retireWebsite(db,workspace,skus)
  const saved = await db.query<{id:string;sku:string}>(`insert into catalog_products (workspace_id,sku,name,category,facts,verified_at)
    select $1,item->>'sku',item->>'name',item->>'category',item,$3 from jsonb_array_elements($2::jsonb) item
    on conflict (workspace_id,sku) do update set name=excluded.name,category=excluded.category,facts=excluded.facts,
      version=catalog_products.version+1,verified_at=excluded.verified_at,archived_at=null,updated_at=now()
    where catalog_products.facts->>'source' like $4 returning id,sku`, [workspace,JSON.stringify(products),snapshot.observedAt,websiteSourcePrefix+'%'])
  if (saved.rows.length !== products.length) problem(409,'WEBSITE_CONFLICT','An existing SKU conflicts with this scan.')
  if (facts.length) {
    const source = await db.query<{id:string}>(`insert into knowledge_sources (workspace_id,type,title,status,owner_clerk_user_id,freshness_checked_at)
      values ($1,'BUSINESS',$2,'APPROVED',$3,$4) returning id`, [workspace,websiteSourceTitle,actor,snapshot.observedAt])
    await db.query(`insert into knowledge_facts (workspace_id,source_id,subject,predicate,value,link,searchable_text,status,valid_until)
      select $1,$2,'Website',item->>'kind',item->>'text',item->>'url',item->>'text','APPROVED',$4::timestamptz + interval '7 days'
      from jsonb_array_elements($3::jsonb) item`, [workspace,source.rows[0].id,JSON.stringify(facts),snapshot.observedAt])
  }
  for (const match of matches) {
    const media = await db.query<{id:string}>(`insert into media_items (workspace_id,connection_id,external_media_id,media_type,caption_excerpt)
      select workspace_id,id,$3,$4,$5 from channel_connections where workspace_id=$1 and external_account_id=$2
        and provider='INSTAGRAM' and state='ACTIVE'
      on conflict (connection_id,external_media_id) do update set caption_excerpt=excluded.caption_excerpt returning id`,
    [workspace,match.accountId,match.mediaId,match.mediaType,match.caption])
    const product = saved.rows.find(row => row.sku === match.sku)
    if (!media.rows.length || !product) problem(409,'MEDIA_CHANGED','Reconnect Instagram or uncheck the suggested match.')
    const result = await db.query(`insert into media_products (workspace_id,media_id,product_id,confirmed_by,account_id)
      select $1,$2,$3,$4,$5 where not exists (select 1 from media_products where workspace_id=$1 and media_id=$2) returning media_id`,
    [workspace,media.rows[0].id,product.id,actor,match.accountId])
    if (!result.rows.length) problem(409,'MEDIA_CHANGED','This post was already mapped. Uncheck the suggested match.')
  }
  const approved = { observedAt: snapshot.observedAt, products: products.length, facts: facts.length, matches: matches.length }
  await db.query(`update website_connections set stage='connected',approved=$2,snapshot=$3 where workspace_id=$1`,
    [workspace,JSON.stringify(approved),JSON.stringify({ ...snapshot,products,facts,matches })])
  return websiteStatus(db,workspace)
}
