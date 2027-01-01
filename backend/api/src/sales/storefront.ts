import { Parser } from 'htmlparser2'
import type { Availability, CatalogInput, WebsiteFact } from '@narrial/contracts'
import { parseProduct, websiteSourcePrefix } from './catalog.js'
import { object, problem } from './db.js'
import { allowedByRobots, readWebsitePage, verifiedUrl, websiteSku, websiteUrl, type ReadWebsitePage } from './website-catalog.js'

const clean = (value: unknown) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim() : ''
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : value == null ? [] : [value]
const schemaName = (value: unknown) => clean(value).replace(/^https?:\/\/schema.org\//i, '')
const productPath = /\/(?:products?|items?|p|dp|shop)\/[^/]+\/?$/i
const storePath = /\/(?:collections?|categories|catalog|shop|products?|store|pages?|policies)(?:\/|$)/i
const policyPath = /about|shipping|delivery|returns?|refund|exchange|payments?|frequently-asked|faq|contact|polic/i
export type StorePage = {
  url: string
  text: string
  title: string
  images: string[]
  products: CatalogInput[]
  facts: WebsiteFact[]
  links: string[]
}

export function stock(value: unknown): Availability {
  const status = schemaName(value).toLowerCase().replace(/[_ ]/g, '')
  return status === 'instock' ? 'in_stock' : ['outofstock','soldout','discontinued'].includes(status) ? 'out_of_stock' : 'unknown'
}
function amount(value: unknown) {
  if (typeof value === 'number') return value
  return /^\d+(\.\d{1,3})?$/.test(clean(value)) ? Number(value) : null
}

// Require an explicit ISO code or an unambiguous symbol. A bare dollar sign
// cannot identify which of several currencies the shop uses.
export function printedPrice(raw: string) {
  const match = /^(₹|€|£|[A-Z]{3})\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,3})?$/.exec(raw)
  if (!match) return
  const currency = ({ '₹': 'INR', '€': 'EUR', '£': 'GBP' } as Record<string,string>)[match[1]] ?? match[1]
  return { priceCurrency: currency, price: match[2].replaceAll(',', '') + (match[3] ?? '') }
}
function pictures(value: unknown, page: URL) {
  return list(value).slice(0, 8).flatMap(image => {
    const url = verifiedUrl(typeof image === 'string' ? image : object(image).url ?? object(image).contentUrl, page, false)
    return url ? [url] : []
  })
}

export function websiteProduct(page: URL, row: Record<string, unknown>, observedAt: string): CatalogInput | null {
  const children = list(row.hasVariant).map(object)
  const offers = children.length ? children.map(child => ({ ...child, ...object(list(child.offers)[0]) })) : list(row.offers).map(object)
  const first = offers[0]
  if (!first || offers.length > 40 || offers.some(o => o['@type'] && schemaName(o['@type']) !== 'Offer')) return null
  const currency = clean(first.priceCurrency).toUpperCase()
  if (!currency || offers.some(o => clean(o.priceCurrency).toUpperCase() !== currency)) return null
  const link = row.url ?? (offers.length === 1 ? first.url : undefined) ?? row.mainEntityOfPage ?? (productPath.test(page.pathname) ? page.href : null)
  const url = verifiedUrl(link, page, true)
  if (!url || new URL(url).hash) return null
  const attributes: Record<string, string> = {}
  for (const key of ['sku','material','color','size','brand','style']) {
    const value = clean(row[key]) || clean(object(row[key]).name)
    if (value) attributes[key === 'sku' ? 'supplier_sku' : key] = value.slice(0, 100)
  }
  const prices = offers.map(o => amount(o.price))
  const states = offers.map(o => stock(o.availability))
  const variants = offers.flatMap((o, index) => {
    const item = object(o.itemOffered)
    const size = clean(o.size ?? item.size ?? row.size)
    const color = clean(o.color ?? item.color ?? row.color)
    const shade = clean(o.shade ?? item.shade)
    if (!size && !color && !shade) return []
    return [{ size, color, shade, sku: clean(o.sku ?? item.sku ?? (offers.length === 1 ? row.sku : null)) || websiteSku(url) + '-' + index,
      price: prices[index], availability: states[index], url: verifiedUrl(o.url, page, true) }]
  })
  try {
    const description: string[] = []
    new Parser({ ontext: text => description.push(text) }).end(clean(row.description).slice(0, 4000))
    return parseProduct({ sku: websiteSku(url).replace('WEB-', 'SITE-'), name: clean(row.name), category: clean(row.category).slice(0,60) || 'general',
      description: clean(description.join(' ')).slice(0,1200), url, attributes, images: pictures(row.image, page),
      source: (websiteSourcePrefix + observedAt + ' ' + page.href).slice(0,240), currency,
      price: new Set(prices).size === 1 ? prices[0] : null,
      availability: new Set(states).size === 1 ? states[0] : 'unknown', variants })
  } catch { return null }
}

const factPatterns: [WebsiteFact['kind'], RegExp][] = [
  ['shipping', /\b(ship(?:s|ped|ping)?|dispatch\w*|courier)\b/i],
  ['delivery', /\bdeliver\w*\b|डिलीवरी/i],
  ['return', /\b(returns?|refund\w*)\b|वापसी/i],
  ['exchange', /\bexchange\w*\b/i],
  ['payment', /\b(payment\w*|upi|cod|cash on delivery|credit cards?)\b/i],
]
export function safeQuote(text: string) {
  return text.length >= 10 && text.length <= 600 && Buffer.byteLength(text) <= 950 &&
    !/https?:|www\.|ignore (?:all|previous)|system prompt|<script|api[_ -]?key|password/i.test(text)
}

export function parseStorePage(html: string, page: URL, observedAt: string): StorePage {
  const links = new Set<string>(), meta = new Map<string,string>()
  const nodes: unknown[] = [], lines: string[] = [], images: string[] = []
  let skipped = 0, json = false, script = '', heading = '', head = '', line = ''
  const flush = () => { if (clean(line)) lines.push(clean(line)); line = '' }
  const blocks = new Set(['p','br','li','article','section','div','h1','h2','h3','title','tr'])
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (skipped) { skipped++; return }
      if (tag === 'script' && attrs.type?.toLowerCase() === 'application/ld+json') { json = true; script = ''; return }
      if (['script','style','svg','noscript','template','form','iframe','del','s','strike'].includes(tag) || attrs.hidden !== undefined || attrs['aria-hidden'] === 'true') { skipped++; return }
      if (blocks.has(tag)) flush()
      if (tag === 'h1' || tag === 'title') head = tag
      const key = (attrs.property || attrs.itemprop || attrs.name)?.toLowerCase()
      const content = attrs.content || (attrs.itemprop && (attrs.href || attrs.src))
      if (key && content && !meta.has(key)) meta.set(key, clean(content))
      if (tag === 'img' && images.length < 8) images.push(...pictures(attrs['data-src'] || attrs.src, page))
      if (tag === 'a' && attrs.href && links.size < 400) {
        const link = verifiedUrl(attrs.href, page, true)
        if (!link) return
        const url = new URL(link)
        if (url.search || /\/(cart|checkout|account|login|logout|admin|orders?)(\/|$)/i.test(url.pathname)) return
        url.hash = ''
        if (productPath.test(url.pathname) || policyPath.test(url.pathname) || storePath.test(url.pathname) ||
          /product|shop-item/i.test(attrs.class || '') || attrs.itemprop === 'url') links.add(url.href)
      }
    },
    ontext(text) {
      if (skipped) return
      if (json) { script += text; return }
      line += text
      if (head === 'h1') heading += text
    },
    onclosetag(tag) {
      if (skipped) { skipped--; return }
      if (json && tag === 'script') {
        json = false
        try { if (nodes.length < 300) nodes.push(...list(JSON.parse(script)).slice(0,300)) } catch { /* malformed JSON-LD */ }
      }
      if (head === tag) head = ''
      if (blocks.has(tag)) flush()
    },
  })
  parser.end(html)
  flush()
  const title = clean(heading) || meta.get('og:title') || meta.get('name') || ''
  const description = meta.get('og:description') || meta.get('description') || ''
  const cover = pictures(meta.get('og:image') || meta.get('image'), page)
  const products: CatalogInput[] = [], facts: WebsiteFact[] = []
  for (let i = 0; i < Math.min(nodes.length, 300) && products.length < 50; i++) {
    const row = object(nodes[i])
    for (const key of ['@graph','mainEntity','itemListElement','item']) {
      if (nodes.length < 300) nodes.push(...list(row[key]).slice(0, 300 - nodes.length))
    }
    if (!list(row['@type']).some(t => ['Product','ProductGroup'].includes(schemaName(t)))) continue
    const product = websiteProduct(page, row, observedAt)
    if (product) {
      if (product.url === page.href && !product.images.length) product.images = cover
      products.push(product)
    }
  }
  if (!products.length && (productPath.test(page.pathname) || /product/i.test(meta.get('og:type') ?? '') || meta.has('product:price:amount'))) {
    const prices = lines.map(line => printedPrice(line.replace(/^Price:\s*/i,''))).filter(value => value !== undefined)
    const states = new Set(lines.map(stock).filter(value => value !== 'unknown'))
    const metadataPrice = meta.get('product:price:amount') ?? meta.get('price')
    const offer = metadataPrice ? { price:metadataPrice, priceCurrency:meta.get('product:price:currency') ?? meta.get('pricecurrency') }
      : prices.length === 1 ? prices[0] : null
    const product = websiteProduct(page, { name: title, description, url: page.href, image: cover.length ? cover : images.slice(0,1), sku: meta.get('sku'),
      offers: { ...offer, availability: meta.get('product:availability') ?? meta.get('availability') ??
        (states.size === 1 ? [...states][0] : undefined) } }, observedAt)
    if (product) products.push(product)
  }
  const about = /about/i.test(page.pathname) ? lines.find(text => text.length >= 35 && safeQuote(text)) : page.pathname === '/' ? description : ''
  if (about && safeQuote(about)) facts.push({ kind: 'about', text: about, url: page.href })
  for (const [kind, pattern] of factPatterns) {
    const text = lines.find(line => line.length >= 20 && safeQuote(line) && pattern.test(line))
    if (text && !(kind === 'delivery' && /cash on delivery/i.test(text))) facts.push({ kind, text, url: page.href })
  }
  return { url: page.href, title, text: [description,...lines].filter(Boolean).join('\n').slice(0,12000),
    images: cover.length ? cover : images, products, facts, links: [...links] }
}

export async function crawlStore(url: URL, observedAt: string, progress: (count: number) => Promise<void>, read: ReadWebsitePage = readWebsitePage) {
  const signal = AbortSignal.timeout(20_000)
  const robots = await read(new URL('/robots.txt', url), signal)
  if (![200,404,410].includes(robots.status) || (robots.status === 200 && !robots.contentType.startsWith('text/plain'))) {
    problem(422, 'WEBSITE_ROBOTS_UNAVAILABLE', 'Unable to check the website’s crawling rules. Try the canonical HTTPS address.')
  }
  const permitted = (page: URL) => robots.status !== 200 || allowedByRobots(robots.body, page)
  if (!permitted(url)) problem(422, 'WEBSITE_CRAWL_DISALLOWED', 'This site does not allow automated reading of that page.')
  const pages: StorePage[] = []
  const seen = new Set<string>(), pending = new Set([url.href, url.origin + '/'])
  const priority = (link: string) => link === url.href ? -2 : link === url.origin + '/' ? -1 :
    policyPath.test(new URL(link).pathname) ? 0 : productPath.test(new URL(link).pathname) ? 1 : 2
  await progress(0)
  let missed = 0
  while (pending.size && seen.size < 20 && !signal.aborted) {
    const batch = [...pending].sort((a,b) => priority(a) - priority(b)).slice(0, pages.length ? Math.min(3,20-seen.size) : 1)
    const results = await Promise.all(batch.map(async link => {
      pending.delete(link)
      seen.add(link)
      const target = websiteUrl(link)
      if (!permitted(target)) return null
      try {
        const response = await read(target,signal)
        if (response.status === 200 && /^(text\/html|application\/xhtml\+xml)/.test(response.contentType) && response.body) {
          return parseStorePage(response.body,target,observedAt)
        }
      } catch (error) { if (target.href === url.href && object(error).status) throw error }
      return null
    }))
    for (const result of results) {
      if (!result) { missed++; continue }
      pages.push(result)
      for (const link of result.links) if (!seen.has(link) && pending.size < 400) pending.add(link)
    }
    if (!pages.length) problem(422,'WEBSITE_UNAVAILABLE','Could not read this page. Use a direct public HTTPS address without redirects.')
    await progress(pages.length)
  }
  return { pages, partial: missed > 0 || pending.size > 0 }
}
