import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { getWebsiteStatus, salesApi } from './sales-api'
import { ProductHome } from './ProductHome'
import { SalesWorkspace } from './SalesWorkspace'

const workspace = { id: '2a000000-0000-4000-8000-000000000001', name: 'Fixture shop', role: 'OWNER' as const }
const getToken = async () => 'test-token'
afterEach(() => vi.unstubAllGlobals())

it('distinguishes an older API without the website route from a workspace with no website', async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ error: { code: 'NOT_FOUND', message: 'Not found.' } }, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ data: null }))
  vi.stubGlobal('fetch', fetcher)
  const client = salesApi(workspace, getToken)
  await expect(getWebsiteStatus(client)).resolves.toBe('unavailable')
  expect(fetcher.mock.calls[0][0]).toMatch(new RegExp(`/api/workspaces/${workspace.id}/sales/website$`))
  await expect(getWebsiteStatus(client)).resolves.toBeNull()
})

it.each([[404, 'WORKSPACE_ACCESS_DENIED'], [500, 'INTERNAL_ERROR']] as const)(
  'preserves %s %s errors when loading a website', async (status, code) => {
    vi.stubGlobal('fetch', async () => Response.json({ error: { code, message: 'Request failed' } }, { status }))
    await expect(getWebsiteStatus(salesApi(workspace, getToken))).rejects.toThrow('Request failed')
  },
)

it('shows the contacts workspace while waiting for saved contacts', () => {
  const html = renderToStaticMarkup(<SalesWorkspace page="inbox" workspace={workspace} getToken={getToken} />)
  expect(html).toContain('<h1>Contacts</h1>')
  expect(html).toContain('Search contacts')
  expect(html).toContain('Loading contacts')
  expect(html).not.toContain('class="contact-row"')
})

it('offers one consistent persisted-data range selector for Home and Stats', () => {
  const html = renderToStaticMarkup(<ProductHome initialPage="stats" getToken={getToken} />)
  expect(html).toContain('aria-label="Analytics date range"')
  expect(html).toContain('aria-pressed="true">7 days')
  expect(html).toContain('All time')
})

it('uses authenticated workspace catalog and review routes and surfaces API errors', async () => {
  const fetcher = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [] }))
    .mockResolvedValueOnce(Response.json({ error: { message: 'Keep verified content intact.' } }, { status: 422 }))
  vi.stubGlobal('fetch', fetcher)
  const client = salesApi(workspace, getToken)
  expect(await client.get('catalog?q=sandal')).toEqual([])
  await expect(client.post('inquiries/test/review', { action: 'approve', text: 'Modified price' })).rejects.toThrow('Keep verified')
  expect(fetcher.mock.calls[0][0]).toMatch(new RegExp(`/api/workspaces/${workspace.id}/sales/catalog\\?q=sandal$`))
  expect(fetcher.mock.calls[1][0]).toMatch(/\/sales\/inquiries\/test\/review$/)
  expect(fetcher.mock.calls[1][1]).toMatchObject({ method: 'POST',
    headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' } })
})

it('exposes feed sync and safe preview only to permitted merchant roles', () => {
  const owner = renderToStaticMarkup(<SalesWorkspace page="catalog" workspace={workspace} getToken={getToken} />)
  expect(owner).toContain('Sync a merchant product feed')
  expect(owner).toContain('Preview a grounded reply')
  expect(owner).toContain('No Instagram message is sent')
  expect(owner).not.toContain('Enable automation')
  const viewer = renderToStaticMarkup(<SalesWorkspace page="catalog" workspace={{...workspace,role:'VIEWER'}} getToken={getToken} />)
  expect(viewer).not.toContain('Sync product feed')
  expect(viewer).not.toContain('Preview reply')
})
