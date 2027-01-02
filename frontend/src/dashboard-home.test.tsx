import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DashboardHome, type DashboardSummary } from './DashboardHome'
import { normalizeWebsite } from './WebsiteConnectionCard'

const summary: DashboardSummary = {
  automations: [{
    type: 'INCOMING_MESSAGE', mediaId: null,
    id: 'a1', name: 'Shop hours', trigger: { mode: 'exact', keywords: ['hours'] }, status: 'live',
    publishedAt: '2026-12-25T12:00:00Z', hits: 8, replies: 10, clicks: 5, clickRate: 83.333, dailyHits: [0, 0, 0, 0, 0, 2, 6],
  }],
  handled: 18,
  links: 6,
  commentReplies: 14,
  directMessages: 4,
  newContacts: 9,
  attention: 0,
  missingKnowledge: 0,
  aiCalls: 18,
  aiTokens: 2400,
  timeSavedMinutes: 42,
  linkOpens: 7,
  clickedMessages: 5,
  trackedMessages: 6,
  clickRate: 83.333,
  timeSavedFormula: 'persisted reply actions',
  range: '7d',
  lastUpdated: '2026-12-26T12:00:00.000Z',
  readiness: { ready: true, enabled: true, missing: [], aiConfigured: true },
}

describe('data-backed dashboard home', () => {
  function renderHome(data: DashboardSummary) {
    return renderToStaticMarkup(<DashboardHome
      workspace={{ id: 'workspace', name: 'Narrial AI', role: 'OWNER' }}
      summary={data}
      range="7d"
      onRangeChange={() => {}}
      onPageChange={() => {}}
      onNewAutomation={() => {}}
      onRetry={() => {}}
    />)
  }

  it.each([[0, '12 AM'], [12, '12 PM'], [19, '7 PM']] as const)(
    'shows local peak activity hour %i as %s', (peakActivityHour, expected) => {
      const html = renderHome({ ...summary, peakActivityHour })
      expect(html).toContain('Best time to post')
      expect(html).toContain(`<strong>${expected}</strong>`)
      expect(html).toContain('Local time')
      expect(html).not.toContain('Not enough data')
    },
  )

  it('renders persisted workspace metrics without inventing unavailable insights', () => {
    const html = renderHome(summary)
    expect(html).toContain('1 automation is')
    expect(html).toContain('aria-label="Connect your website"')
    expect(html).toContain('aria-label="Website URL"')
    expect(html).toContain('placeholder="https://yourstore.com"')
    expect(html).toContain('>Connect website')
    expect(html).toContain('>Open catalog</button>')
    expect(html).not.toContain('AI Agents')
    expect(html).not.toContain('Build with AI')
    expect(html).not.toContain('>Connect your website<')
    expect(html).not.toContain('Import products to give customers accurate answers.')
    expect(html).not.toContain('Review imported products before AI uses them.')
    expect(html.indexOf('Connect website')).toBeLessThan(html.indexOf('Dashboard insights'))
    expect(html).toContain('Shop hours')
    expect(html).toContain('10 successful replies')
    expect(html).not.toContain('Instagram sales assistant')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('42 <small>min</small>')
    expect(html).toContain('DMs sent</small><strong>4</strong>')
    expect(html).toContain('Comments replied</small><strong>14</strong>')
    expect(html).not.toContain('dash-sparkline')
    expect(html).toContain('83.3%')
    expect(html).toContain('Not enough data')
    expect(html).not.toContain('2 PM')
  })
})

describe('website connections', () => {
  it('accepts store domains and preserves explicit web addresses', () => {
    expect(normalizeWebsite(' shop.example.com ')).toBe('https://shop.example.com/')
    expect(normalizeWebsite('https://example.com/store')).toBe('https://example.com/store')
  })

  it.each(['', 'invalid', 'a b.com', 'https://shop..com', 'ftp://example.com', 'https://user:secret@example.com',
    'http://shop.example.com', 'shop.example.com:8443', 'shop.example.com/?key=secret', 'shop.example.com/#section'])(
    'rejects invalid or unsupported addresses (%s)', address => {
      expect(normalizeWebsite(address)).toBeNull()
    },
  )
})
