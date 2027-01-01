import { createHash } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList } from 'node:net'
import type { CatalogInput } from '@narrial/contracts'
import { parseProduct, purchaseUrl } from './catalog.js'
import { object, problem } from './db.js'

const forbiddenAddresses = new BlockList()
for (const [network, prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]] as const) {
  forbiddenAddresses.addSubnet(network, prefix, 'ipv4')
}
export function publicIpv4(address: string) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address) && address.split('.').every(part => Number(part) <= 255) && !forbiddenAddresses.check(address, 'ipv4')
}

export function websiteUrl(value: unknown): URL {
  const url = new URL(purchaseUrl(value))
  // A discovery request never carries credentials, query parameters, or fragments.
  if (url.search || url.hash) problem(422, 'INVALID_WEBSITE_URL', 'Enter an HTTPS store or product page without query parameters.')
  return url
}

export type WebsitePage = { status: number; body: string; contentType: string }
export type ReadWebsitePage = (url: URL, signal: AbortSignal) => Promise<WebsitePage>

// Restrict all outbound requests to public IPv4, pin the resolved address for
// TLS (the URL hostname/SNI remains unchanged), and never follow redirects.
export const readWebsitePage: ReadWebsitePage = async (url, signal) => {
  websiteUrl(url.href)
  signal.throwIfAborted()
  const addresses = await lookup(url.hostname, { all: true, family: 4 })
  if (!addresses.length || addresses.some(({ address }) => !publicIpv4(address))) {
    problem(422, 'UNSAFE_WEBSITE', 'That website does not resolve exclusively to public addresses.')
  }
  signal.throwIfAborted()
  const ip = addresses[0].address
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: 'GET', family: 4, agent: false, signal,
      lookup: (_host, _opts, done) => done(null, ip, 4),
      headers: { 'User-Agent': 'NarrialCatalogBot/1.0', Accept: 'text/html,application/xhtml+xml,text/plain,application/json', 'Accept-Encoding': 'identity' },
    }, res => {
      const status = res.statusCode ?? 502
      const contentType = String(res.headers['content-type'] ?? '').toLowerCase()
      if (status !== 200 || !/^(text\/(html|plain)|application\/(xhtml\+xml|json))(?:;|$)/.test(contentType) ||
          (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')) {
        res.destroy(); resolve({ status, body: '', contentType }); return
      }
      const chunks: Buffer[] = []
      let bytes = 0
      res.on('data', (chunk: Buffer) => {
        bytes += chunk.length
        if (bytes > 1_000_000) { req.destroy(new Error('WEBSITE_TOO_LARGE')); return }
        chunks.push(chunk)
      })
      res.once('end', () => resolve({ status, contentType, body: Buffer.concat(chunks).toString('utf8') }))
      res.once('error', reject)
    })
    req.setTimeout(5000, () => req.destroy(new Error('WEBSITE_TIMEOUT')))
    req.once('error', reject)
    req.end()
  })
}

// Conservative robots handling: honor disallow for either the generic or our
// named agent; rules not understood are never used to override a disallow.
export function allowedByRobots(text: string, url: URL) {
  let agents: string[] = []
  let hasRule = false
  for (const line of text.split(/\r?\n/)) {
    const [name, ...parts] = line.split('#')[0].split(':')
    const value = parts.join(':').trim()
    if (name.trim().toLowerCase() === 'user-agent') {
      if (hasRule) { agents = []; hasRule = false }
      agents.push(value.toLowerCase())
    } else if (['allow', 'disallow'].includes(name.trim().toLowerCase())) {
      hasRule = true
      if (name.trim().toLowerCase() !== 'disallow' || !value || !agents.some(a => a === '*' || 'narrialcatalogbot'.startsWith(a))) continue
      // For wildcard rules, deny the entire leading prefix conservatively.
      // Do not execute untrusted robots patterns as regular expressions.
      const prefix = value.split('*')[0].replace(/\$$/, '')
      if (value.includes('*') ? url.pathname.startsWith(prefix) : value.endsWith('$') ? url.pathname === prefix : url.pathname.startsWith(prefix)) return false
    }
  }
  return true
}

const plain = (value: unknown, limit: number) => typeof value === 'string'
  ? value.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit) : ''
const entries = (value: unknown) => Array.isArray(value) ? value : value ? [value] : []
const types = (value: unknown) => entries(value).map(String)
const isType = (value: unknown, name: string) => types(value).some(type => type === name || type === `https://schema.org/${name}` || type === `http://schema.org/${name}`)

export function verifiedUrl(value: unknown, base: URL, sameOrigin: boolean) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value, base)
    const result = purchaseUrl(url.href)
    return !sameOrigin || url.origin === base.origin ? result : null
  } catch { return null }
}

function nodes(html: string) {
  const result: Record<string, unknown>[] = []
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try {
      const roots = entries(JSON.parse(match[1]))
      for (const root of roots) {
        const row = object(root)
        result.push(row, ...entries(row['@graph']).slice(0, 100).map(object))
      }
    } catch { /* Invalid structured data does not supply facts. */ }
    if (result.length >= 150) break
  }
  return result.slice(0, 150)
}

export type WebsiteCatalogPreview = { website: string; observedAt: string; products: CatalogInput[]; warnings: string[] }

export function extractWebsiteProducts(html: string, page: URL, observedAt: string): CatalogInput[] {
  const products = new Map<string, CatalogInput>()
  for (const row of nodes(html)) {
    if (!isType(row['@type'], 'Product') || !plain(row.name, 120)) continue
    const offers = entries(row.offers).filter(a => isType(object(a)['@type'], 'Offer')).map(object)
    const offer = offers.length === 1 ? offers[0] : undefined
    const explicitUrl = row.url ?? offer?.url ?? row.mainEntityOfPage
    const url = explicitUrl === undefined ? (isProductPath(page.pathname) ? page.href : null) : verifiedUrl(explicitUrl, page, true)
    if (!url) continue // Never guess a product link from a shop homepage.
    const currency = plain(offer?.priceCurrency, 3).toUpperCase()
    if (!Intl.supportedValuesOf('currency').includes(currency)) continue // No invented currency.
    const rawPrice = offer?.price
    const parsedPrice = typeof rawPrice === 'number' ? rawPrice : typeof rawPrice === 'string' && /^\d+(?:\.\d{1,3})?$/.test(rawPrice) ? Number(rawPrice) : null
    const images = entries(row.image).map(value => verifiedUrl(typeof value === 'string' ? value : object(value).url, page, false)).filter((value): value is string => !!value).slice(0, 8)
    const sku = websiteSku(url)
    try {
      const product = parseProduct({ sku, name: plain(row.name, 120), description: plain(row.description, 1200),
        category: plain(row.category, 60) || 'general', currency, price: parsedPrice,
        availability: 'unknown', url, source: `Public website snapshot ${observedAt} ${page.origin}`.slice(0, 240),
        images, variants: [], attributes: {} })
      products.set(url, product)
    } catch { /* Skip incomplete or invalid records, not fabricate fields. */ }
    if (products.size >= 12) break
  }
  return [...products.values()]
}

export function websiteSku(url: string) {
  return 'WEB-' + createHash('sha256').update(url).digest('hex').slice(0, 24).toUpperCase()
}
function isProductPath(path: string) { return /\/(?:products?|items?)\/[^/]+\/?$/i.test(path) }
function productLinks(html: string, root: URL) {
  const result = new Map<string, URL>()
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    try {
      const url = new URL(match[1], root)
      url.hash = ''; url.search = ''
      if (url.origin === root.origin && isProductPath(url.pathname)) {
        websiteUrl(url.href); result.set(url.href, url)
      }
    } catch { /* Ignore invalid links. */ }
    if (result.size === 6) break
  }
  return [...result.values()]
}

export async function previewWebsiteCatalog(value: unknown, read = readWebsitePage): Promise<WebsiteCatalogPreview> {
  const input = object(value)
  if (input.authorized !== true) problem(422, 'WEBSITE_PERMISSION_REQUIRED', 'Confirm that you are authorized to import this store’s public product data.')
  const url = websiteUrl(input.url)
  const signal = AbortSignal.timeout(20_000)
  const observedAt = new Date().toISOString()
  try {
    const robots = await read(new URL('/robots.txt', url), signal)
    if (![200, 404, 410].includes(robots.status) || (robots.status === 200 && !robots.contentType.startsWith('text/plain'))) {
      problem(422, 'WEBSITE_ROBOTS_UNAVAILABLE', 'The website’s crawling rules could not be checked. Import merchant-supplied data instead.')
    }
    const permitted = (page: URL) => robots.status !== 200 || allowedByRobots(robots.body, page)
    if (!permitted(url)) problem(422, 'WEBSITE_CRAWL_DISALLOWED', 'The website does not allow automated access to this page.')
    const first = await read(url, signal)
    if (first.status !== 200 || !/^(text\/html|application\/xhtml\+xml)/.test(first.contentType)) {
      problem(422, 'WEBSITE_UNAVAILABLE', 'The website could not be read. Use its canonical HTTPS product URL or import a catalog file.')
    }
    const products = new Map(extractWebsiteProducts(first.body, url, observedAt).map(row => [row.url, row]))
    const links = products.size ? [] : productLinks(first.body, url).filter(permitted)
    // At most six independent same-origin pages; one failure does not erase
    // other valid observations. Never follow cross-domain links or redirects.
    for (const link of links) {
      try {
        if (signal.aborted) break
        const page = await read(link, signal)
        if (page.status === 200 && /^(text\/html|application\/xhtml\+xml)/.test(page.contentType)) {
          for (const product of extractWebsiteProducts(page.body, link, observedAt)) {
            if (products.size < 12) products.set(product.url, product)
          }
        }
      } catch { /* Partial discovery; the merchant reviews all observations. */ }
    }
    return { website: url.origin, observedAt, products: [...products.values()], warnings: [
      'Public website preview only. Prices may change; live inventory and variants are not verified.',
      ...(products.size ? [] : ['No complete structured product facts were found. Try an individual product page or import merchant-supplied data.']),
    ] }
  } catch (error) {
    if (object(error).status) throw error
    return problem(502, 'WEBSITE_READ_FAILED', 'Unable to read the website safely. Try its canonical HTTPS URL or import a catalog file.')
  }
}
