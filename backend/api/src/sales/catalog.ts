import { policyKinds, type Availability, type BusinessSettings, type CatalogInput, type CatalogProduct, type PolicyKind, type Variant } from '@narrial/contracts'
import { object, problem, type Db } from './db.js'

export const defaultBusiness: BusinessSettings = {
  language: 'match', tone: 'Warm and concise', preferences: '', handoff: '', approvalRequired: true,
}
export const freshnessMs = 7 * 86_400_000
export const feedFreshnessMs = 86_400_000
export const feedSourcePrefix = 'Merchant JSON feed: '
export const websiteSourcePrefix = 'Connected website: '
export const websiteSourceTitle = 'Connected website knowledge'
export const fresh = (product: CatalogProduct, now = Date.now()) =>
  !product.archived_at && product.verified_at !== null && now >= +new Date(product.verified_at) &&
  now - +new Date(product.verified_at) < (product.source.startsWith(feedSourcePrefix) || product.source.startsWith(websiteSourcePrefix) ? feedFreshnessMs : freshnessMs)

export function inputText(value: unknown, field: string, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()) || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) {
    problem(422, 'INVALID_INPUT', `Invalid ${field}.`)
  }
  return value.trim()
}

export function purchaseUrl(value: unknown): string {
  const raw = inputText(value, 'HTTPS URL', 650, true)
  const url = URL.parse(raw)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || /\s|\\/.test(raw) ||
      !/^(?:[a-z\d-]+\.)+[a-z][a-z\d-]+$/i.test(url.hostname) ||
      /(?:^|\.)(?:localhost|local|internal|test|invalid|onion|lan|home|corp)$/i.test(url.hostname) ||
      [...url.searchParams.keys()].some(key => /token|secret|password|credential|signature|api.?key/i.test(key))) {
    problem(422, 'INVALID_URL', 'Enter a public HTTPS URL without credentials.')
  }
  return raw
}

function availability(value: unknown): Availability {
  if (value === 'in_stock' || value === 'out_of_stock' || value === 'unknown') return value
  return problem(422, 'INVALID_INPUT', 'Invalid availability.')
}

function price(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100_000_000 ||
      Math.abs(Math.round(value * 1000) - value * 1000) > 0.0001) {
    problem(422, 'INVALID_INPUT', 'Invalid price.')
  }
  return value
}

export function parseProduct(value: unknown): CatalogInput {
  const row = object(value)
  const currency = inputText(row.currency, 'currency', 3, true).toUpperCase()
  if (!Intl.supportedValuesOf('currency').includes(currency)) problem(422, 'INVALID_INPUT', 'Use an ISO currency.')
  const images = row.images ?? []
  const variants = row.variants ?? []
  if (!Array.isArray(images) || images.length > 8 || !Array.isArray(variants) || variants.length > 40) {
    problem(422, 'INVALID_INPUT', 'Use up to eight images and forty variants.')
  }
  const attributes = Object.entries(object(row.attributes))
  if (attributes.length > 20) problem(422, 'INVALID_INPUT', 'Use up to twenty product attributes.')
  const parsedVariants = variants.map((value): Variant => {
    const variant = object(value)
    return {
      sku: inputText(variant.sku, 'variant SKU', 64, true).toUpperCase(),
      size: inputText(variant.size ?? '', 'size', 32),
      color: inputText(variant.color ?? '', 'color', 32),
      shade: inputText(variant.shade ?? '', 'shade', 32),
      price: price(variant.price), availability: availability(variant.availability),
      url: variant.url ? purchaseUrl(variant.url) : null,
    }
  })
  if (new Set(parsedVariants.map(variant => variant.sku)).size !== parsedVariants.length) {
    problem(422, 'INVALID_INPUT', 'Variant SKUs must be unique within a product.')
  }
  return {
    sku: inputText(row.sku, 'SKU', 64, true).toUpperCase(),
    name: inputText(row.name, 'product name', 120, true),
    description: inputText(row.description ?? '', 'description', 1200),
    category: inputText(row.category, 'category', 60, true).toLowerCase(),
    currency, price: price(row.price), availability: availability(row.availability),
    url: purchaseUrl(row.url), source: inputText(row.source, 'source', 240, true),
    images: images.map(purchaseUrl), variants: parsedVariants,
    attributes: Object.fromEntries(attributes.map(([key, entry]) => [inputText(key, 'attribute', 32, true), inputText(entry, 'attribute value', 100, true)])),
  }
}

type ProductRow = Pick<CatalogProduct, 'id' | 'sku' | 'name' | 'category' | 'version' | 'verified_at' | 'archived_at'> & { facts: CatalogInput }
function product(row: ProductRow): CatalogProduct {
  const { facts, ...identity } = row
  return { ...facts, ...identity }
}

export async function catalog(db: Db, workspace: string, options: { search?: string; offset?: number; includeArchived?: boolean } = {}) {
  const { rows } = await db.query<ProductRow>(`select id, sku, name, category, facts, version, verified_at, archived_at
    from catalog_products where workspace_id=$1 and ($2 or archived_at is null)
    and ($3='' or strpos(lower(concat_ws(' ',sku,name,category)),lower($3))>0)
    order by name,id limit 50 offset $4`, [workspace, options.includeArchived ?? false, options.search ?? '', options.offset ?? 0])
  return rows.map(product)
}

export async function saveProduct(db: Db, workspace: string, value: unknown, id?: string) {
  const parsed = parseProduct(value)
  if (parsed.source.startsWith(websiteSourcePrefix) || parsed.sku.startsWith('SITE-')) problem(422, 'WEBSITE_MANAGED_PRODUCT', 'Refresh website products from Home.')
  if (parsed.source.startsWith(feedSourcePrefix) || parsed.sku.startsWith('FEED-')) problem(422, 'FEED_MANAGED_PRODUCT', 'Refresh feed-managed products through their original feed.')
  const args = [workspace, parsed.sku, parsed.name, parsed.category, JSON.stringify(parsed), object(value).verified === true]
  if (!id) {
    const { rows } = await db.query<ProductRow>(`insert into catalog_products
      (workspace_id,sku,name,category,facts,verified_at) values ($1,$2,$3,$4,$5,case when $6 then now() end)
      returning *`, args)
    return product(rows[0])
  }
  const version = object(value).version
  if (typeof version !== 'number' || !Number.isSafeInteger(version)) problem(422, 'INVALID_INPUT', 'Product version is required.')
  const { rows } = await db.query<ProductRow>(`update catalog_products set sku=$2,name=$3,category=$4,facts=$5,
    verified_at=case when $6 then now() end,version=version+1,updated_at=now()
    where workspace_id=$1 and id=$7 and version=$8 and archived_at is null and sku not like 'FEED-%' and sku not like 'SITE-%' returning *`, [...args, id, version])
  if (!rows[0]) problem(409, 'PRODUCT_CHANGED', 'Refresh the catalog before editing this product.')
  return product(rows[0])
}

export async function knowledge(db: Db, workspace: string, includeWebsite = false) {
  const business = await db.query<BusinessSettings>(`select language,tone,preferences,handoff,approval_required as "approvalRequired"
    from business_profiles where workspace_id=$1`, [workspace])
  const policies = await db.query<{ id: string; kind: PolicyKind | 'about'; text: string; version: number }>(`select f.id,f.predicate as kind,f.value as text,f.version
    from knowledge_facts f join knowledge_sources s on (s.workspace_id,s.id)=(f.workspace_id,f.source_id)
    where f.workspace_id=$1 and (s.title='Instagram sales policies' or ($2 and s.title=$3)) and s.status='APPROVED' and f.status='APPROVED'
    and (f.valid_from is null or f.valid_from<=now()) and (f.valid_until is null or f.valid_until>now())
    order by (s.title=$3),f.predicate limit 13`, [workspace,includeWebsite,websiteSourceTitle])
  return { business: business.rows[0] ?? defaultBusiness, policies: policies.rows }
}

export async function saveKnowledge(db: Db, workspace: string, actor: string, value: unknown) {
  const row = object(value)
  const settings = object(row.business)
  if (!['match', 'en', 'hi', 'hinglish'].includes(String(settings.language)) || typeof settings.approvalRequired !== 'boolean') {
    problem(422, 'INVALID_INPUT', 'Choose a language and approval mode.')
  }
  const policy = object(row.policies)
  const approved = policyKinds.map(kind => [kind, inputText(policy[kind] ?? '', kind, 600)] as const)
  await db.query(`insert into business_profiles (workspace_id,language,tone,preferences,handoff,approval_required)
    values ($1,$2,$3,$4,$5,$6) on conflict (workspace_id) do update set language=excluded.language,tone=excluded.tone,
    preferences=excluded.preferences,handoff=excluded.handoff,approval_required=excluded.approval_required,updated_at=now()`,
  [workspace, settings.language, inputText(settings.tone, 'tone', 200), inputText(settings.preferences, 'preferences', 400),
    inputText(settings.handoff, 'handoff', 400), settings.approvalRequired])
  const prior = await db.query<{id: string}>(`select id from knowledge_sources where workspace_id=$1 and title='Instagram sales policies' and status='APPROVED'`, [workspace])
  await db.query(`update knowledge_sources set status='ARCHIVED',updated_at=now() where workspace_id=$1 and id=any($2::uuid[])`,
    [workspace, prior.rows.map(row => row.id)])
  if (!approved.some(([, body]) => body)) return
  const source = await db.query<{id: string}>(`insert into knowledge_sources (workspace_id,type,title,status,owner_clerk_user_id,freshness_checked_at)
    values ($1,'POLICY','Instagram sales policies','APPROVED',$2,now()) returning id`, [workspace, actor])
  for (const [kind, body] of approved) {
    if (body) await db.query(`insert into knowledge_facts (workspace_id,source_id,subject,predicate,value,searchable_text,status)
      values ($1,$2,'Instagram sales',$3,$4,$4,'APPROVED')`, [workspace, source.rows[0].id, kind, body])
  }
}
