import { expect, it, vi } from 'vitest'
import { allowedByRobots, extractWebsiteProducts, previewWebsiteCatalog, publicIpv4, type WebsitePage } from './website-catalog.js'

const url = new URL('https://shop.example.com/products/checked-shirt')
const product = { '@type': 'Product', name: 'Checked cotton shirt', description: '<p>Regular fit</p>',
  url: url.href, image: 'https://cdn.example.com/shirt.png',
  offers: { '@type': 'Offer', price: '1250.00', priceCurrency: 'INR', availability: 'https://schema.org/InStock' } }
const html = (row: unknown) => `<script type="application/ld+json">${JSON.stringify(row)}</script>`
const page = (body: string, type = 'text/html'): WebsitePage => ({ status: 200, body, contentType: type })

it.each(['0.0.0.0','10.1.2.3','100.64.0.2','127.0.0.1','169.254.169.254','172.16.1.2','192.168.0.2','192.0.2.1','198.18.2.3','198.51.100.5','203.0.113.9','224.1.1.1','255.255.255.255','::1','::ffff:127.0.0.1'])('denies non-public address %s', ip => expect(publicIpv4(ip)).toBe(false))
it('allows only syntactically valid public IPv4', () => {
  expect(publicIpv4('8.8.8.8')).toBe(true)
  expect(publicIpv4('256.0.1.2')).toBe(false)
})
it('reads actual structured price and link, but never claims live stock', () => {
  const rows = extractWebsiteProducts(html({ '@graph': [product] }), url, '2027-01-01T00:00:00Z')
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ name: product.name, price: 1250, currency: 'INR', availability: 'unknown', variants: [], url: url.href })
  expect(rows[0].description).toBe('Regular fit')
  expect(extractWebsiteProducts(html({ ...product, offers: { '@type': 'Offer', price: 42 } }), url, '')).toEqual([])
  expect(extractWebsiteProducts(html({ ...product, url: 'https://other.example.com/product' }), new URL('https://shop.example.com'), '')).toEqual([])
})
it('rejects a website without authorization or a safe HTTPS hostname', async () => {
  const read = vi.fn()
  await expect(previewWebsiteCatalog({ url: url.href }, read)).rejects.toMatchObject({ code: 'WEBSITE_PERMISSION_REQUIRED' })
  await expect(previewWebsiteCatalog({ url: 'https://127.0.0.1', authorized: true }, read)).rejects.toMatchObject({ code: 'INVALID_URL' })
  await expect(previewWebsiteCatalog({ url: url.href + '?search=x', authorized: true }, read)).rejects.toMatchObject({ code: 'INVALID_WEBSITE_URL' })
  expect(read).not.toHaveBeenCalled()
})
it('discovers bounded same-origin product URLs and respects robots restrictions', async () => {
  const read = vi.fn(async (u: URL) => {
    if (u.pathname === '/robots.txt') return page('User-agent: *\nDisallow: /products/private\n', 'text/plain')
    if (u.pathname === '/') return page('<a href="/products/checked-shirt">Shirt</a><a href="https://other.example.com/products/other">Other</a><a href="/products/private">Private</a>')
    if (u.pathname === url.pathname) return page(html(product))
    throw new Error('Unexpected request')
  })
  const result = await previewWebsiteCatalog({ url: 'https://shop.example.com', authorized: true }, read)
  expect(result.products).toHaveLength(1)
  expect(read.mock.calls.map(([u]) => u.href)).toEqual(['https://shop.example.com/robots.txt','https://shop.example.com/',url.href])
  expect(allowedByRobots('User-agent: NarrialCatalogBot\nDisallow: /products/*\nAllow: /products/checked-shirt', url)).toBe(false)
})
it('will not follow redirects, bypass denied pages, or claim an empty scan succeeded', async () => {
  const read = vi.fn(async (u: URL) => u.pathname === '/robots.txt' ? { status: 404, body: '', contentType: 'text/plain' } : { status: 302, body: '', contentType: 'text/html' })
  await expect(previewWebsiteCatalog({ url: url.href, authorized: true }, read)).rejects.toMatchObject({ code: 'WEBSITE_UNAVAILABLE' })
  expect(read).toHaveBeenCalledTimes(2)
  const empty = await previewWebsiteCatalog({ url: url.href, authorized: true }, async u => u.pathname === '/robots.txt' ? page('', 'text/plain') : page('<p>Nothing to import</p>'))
  expect(empty.products).toEqual([])
  expect(empty.warnings.join(' ')).toContain('No complete')
})
