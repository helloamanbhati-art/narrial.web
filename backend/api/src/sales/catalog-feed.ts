import { createHash } from 'node:crypto'
import type { CatalogInput } from '@narrial/contracts'
import { parseProduct, purchaseUrl, feedFreshnessMs, feedSourcePrefix } from './catalog.js'
import { object, problem, type Db } from './db.js'
import { allowedByRobots, readWebsitePage, type ReadWebsitePage } from './website-catalog.js'

const prefix = feedSourcePrefix

export type Snapshot = { source: string; updatedAt: string; products: CatalogInput[] }
export function parseFeed(value: unknown, feedUrl: URL, now = Date.now()): Snapshot {
  const row = object(value)
  const source = prefix + feedUrl.href
  // A full snapshot is required so absent products can safely be invalidated.
  if (source.length > 240 || row.complete !== true || !Array.isArray(row.products) || row.products.length > 50 ||
    typeof row.updatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(row.updatedAt)) {
    problem(422, 'INVALID_FEED', 'Use a complete JSON feed with an updatedAt UTC timestamp and up to 50 products.')
  }
  const timestamp = Date.parse(row.updatedAt)
  if (!Number.isFinite(timestamp) || timestamp > now || now - timestamp >= feedFreshnessMs) {
    problem(422, 'STALE_FEED', 'The feed must have a genuine update timestamp within the past 24 hours.')
  }
  const used = new Set<string>()
  const products = row.products.map(value => {
    const data = object(value)
    // Preserve the original supplier SKU as an attribute. Internal identity is
    // namespaced by feed URL and SKU, not by mutable titles or prices.
    const normalized = parseProduct({ ...data, source })
    if (used.has(normalized.sku)) problem(422, 'DUPLICATE_FEED_SKU', 'Each feed SKU must be unique.')
    used.add(normalized.sku)
    // A public merchant feed may not redirect customers to an unrelated store.
    if ([normalized.url, ...normalized.variants.flatMap(v => v.url ? [v.url] : [])]
      .some(url => new URL(url).origin !== feedUrl.origin)) {
      problem(422, 'INVALID_FEED_PRODUCT_URL', 'Product and variant links must belong to the feed website.')
    }
    return parseProduct({ ...normalized, sku: 'FEED-' + createHash('sha256').update(feedUrl.href + '\n' + normalized.sku).digest('hex').slice(0, 40),
      attributes: { ...normalized.attributes, supplier_sku: normalized.sku } })
  })
  return { source, updatedAt: new Date(timestamp).toISOString(), products }
}

export async function readCatalogFeed(value: unknown, read: ReadWebsitePage = readWebsitePage): Promise<Snapshot> {
  const input = object(value)
  if (input.authorized !== true) problem(422, 'FEED_PERMISSION_REQUIRED', 'Confirm that you own or are authorized to use this merchant feed.')
  const url = new URL(purchaseUrl(input.url))
  if (url.hash || url.search || prefix.length + url.href.length > 240) {
    problem(422, 'INVALID_FEED_URL', 'Enter a public HTTPS feed URL without credentials or query parameters.')
  }
  const signal = AbortSignal.timeout(15_000)
  try {
    const robots = await read(new URL('/robots.txt', url), signal)
    if (![200, 404, 410].includes(robots.status) || (robots.status === 200 && (!robots.contentType.startsWith('text/plain') || !allowedByRobots(robots.body, url)))) {
      problem(422, 'FEED_ACCESS_DISALLOWED', 'The website does not permit reading this feed.')
    }
    const page = await read(url, signal)
    if (page.status !== 200 || !page.contentType.startsWith('application/json')) problem(422, 'FEED_UNAVAILABLE', 'The feed must return a JSON document over HTTPS.')
    let payload: unknown
    try { payload = JSON.parse(page.body) } catch { problem(422, 'INVALID_FEED', 'The feed is not valid JSON.') }
    return parseFeed(payload, url)
  } catch (error) {
    if (object(error).status) throw error
    return problem(502, 'FEED_READ_FAILED', 'The feed could not be read safely.')
  }
}

// Caller holds the workspace row lock, so two syncs cannot race. No deletion,
// no cross-workspace writes, and no overwrite of manual or archived records.
export async function applyCatalogFeed(db: Db, workspace: string, snapshot: Snapshot) {
  const prior = await db.query<{sku: string; verified_at: Date | null; archived_at: Date | null; facts: CatalogInput; observed_at: string | null}>(
    "select sku,verified_at,archived_at,facts,facts->>'feed_observed_at' as observed_at from catalog_products where workspace_id=$1 and facts->>'source'=$2 for update", [workspace, snapshot.source])
  const stamp = (row: typeof prior.rows[number]) => Date.parse(row.observed_at ?? "")
  if (prior.rows.some(row => stamp(row) > +new Date(snapshot.updatedAt))) {
    problem(409, 'FEED_OUT_OF_ORDER', 'This snapshot is older than the last verified feed.')
  }
  const sameSnapshot = prior.rows.some(row => stamp(row) === +new Date(snapshot.updatedAt))
  const seen = new Set(snapshot.products.map(product => product.sku))
  const facts = (item: CatalogInput) => JSON.stringify({ ...item, feed_observed_at: snapshot.updatedAt })
  let imported = 0, updated = 0, skipped = 0, invalidated = 0
  for (const item of snapshot.products) {
    const existing = prior.rows.find(row => row.sku === item.sku)
    if (existing?.archived_at) { skipped++; continue }
    if (existing) {
      // Same timestamp cannot change facts; replay is a no-op.
      if (stamp(existing) === +new Date(snapshot.updatedAt)) {
        const changed = await db.query("select 1 from catalog_products where workspace_id=$1 and sku=$2 and facts<>$3::jsonb", [workspace, item.sku, facts(item)])
        if (!existing.verified_at || changed.rowCount) problem(409, 'FEED_TIMESTAMP_REUSED', 'Changed feed data needs a new update timestamp.')
        skipped++; continue
      }
      await db.query(`update catalog_products set name=$3,category=$4,facts=$5,verified_at=$6,version=version+1,updated_at=now()
        where workspace_id=$1 and sku=$2 and archived_at is null and facts->>'source'=$7`,
      [workspace,item.sku,item.name,item.category,facts(item),snapshot.updatedAt,snapshot.source])
      updated++
    } else {
      if (sameSnapshot) problem(409, 'FEED_TIMESTAMP_REUSED', 'Changed feed data needs a new update timestamp.')
      const result = await db.query(`insert into catalog_products(workspace_id,sku,name,category,facts,verified_at)
        values($1,$2,$3,$4,$5,$6) on conflict(workspace_id,sku) do nothing returning id`,
      [workspace,item.sku,item.name,item.category,facts(item),snapshot.updatedAt])
      if (!result.rowCount) problem(409, 'FEED_SKU_CONFLICT', 'A catalog record already uses this feed identity.')
      imported++
    }
  }
  for (const item of prior.rows) {
    if (seen.has(item.sku) || item.archived_at) continue
    if (stamp(item) === +new Date(snapshot.updatedAt)) {
      if (!item.verified_at) continue
      problem(409, 'FEED_TIMESTAMP_REUSED', 'Changed feed data needs a new update timestamp.')
    }
    await db.query(`update catalog_products set verified_at=null,facts=jsonb_set(facts,'{feed_observed_at}',to_jsonb($4::text)),version=version+1,updated_at=now()
      where workspace_id=$1 and sku=$2 and facts->>'source'=$3`, [workspace,item.sku,snapshot.source,snapshot.updatedAt])
    if (item.verified_at) invalidated++
  }
  return { imported, updated, skipped, invalidated, updatedAt: snapshot.updatedAt }
}
