import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DashboardHome, type DashboardSummary } from './DashboardHome'

const summary: DashboardSummary = {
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
  it('renders persisted workspace metrics without inventing unavailable insights', () => {
    const html = renderToStaticMarkup(<DashboardHome
      workspace={{ id: 'workspace', name: 'Narrial AI', role: 'OWNER' }}
      summary={summary}
      range="7d"
      onRangeChange={() => {}}
      onPageChange={() => {}}
      onNewAutomation={() => {}}
      onRetry={() => {}}
    />)

    expect(html).toContain('1 automation is')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('42 <small>min</small>')
    expect(html).toContain('4</strong><svg class="dash-sparkline"')
    expect(html).toContain('14</strong><svg class="dash-sparkline"')
    expect(html).toContain('83.3%')
    expect(html).toContain('Not enough data')
    expect(html).not.toContain('2 PM')
  })
})
