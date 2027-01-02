import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductHome, calculateRate, percentagePointChange } from './ProductHome'
import { MessageActivityChart } from './MessageActivityChart'
import { activitySeries, type ActivitySummary } from './message-activity'

const summary: ActivitySummary = {
  range: '24h', lastUpdated: new Date(2027, 0, 2, 14, 45).toISOString(), directMessages: 13, linkOpens: 4,
  activity: [
    { start: new Date(2027, 0, 2, 10).toISOString(), directMessages: 8, linkOpens: 1 },
    { start: new Date(2027, 0, 2, 12).toISOString(), directMessages: 5, linkOpens: 3 },
  ],
}

describe('Narrial stats screen', () => {
  it('renders the unified metrics and accessible zero-activity charts', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="stats" />)

    expect(markup).toContain('<h1>Stats</h1>')
    expect(markup).toContain('aria-pressed="true">7 days')
    expect(markup).toContain('Messages')
    expect(markup).toContain('New contacts')
    expect(markup).toContain('DMs vs clicks')
    expect(markup).toContain('Every message sent and every link opened, hour by hour')
    expect(markup).toContain('aria-label="DMs and clicks over the selected period"')
    expect(markup).toContain('Follows')
    expect(markup).toContain('Click rate')
  })

  it('handles empty denominators and point changes safely', () => {
    expect(calculateRate(0, 0)).toBe(0)
    expect(calculateRate(2, 5)).toBe(40)
    expect(percentagePointChange(12.4, 10)).toBe(2.4)
  })

  it('draws both hourly series, including quiet hours and the partial first and last hour', () => {
    const { points } = activitySeries(summary)
    expect(points).toHaveLength(25)
    expect(points.slice(-5).map(p => [p.directMessages, p.linkOpens])).toEqual([[8, 1], [0, 0], [5, 3], [0, 0], [0, 0]])
    const html = renderToStaticMarkup(<MessageActivityChart summary={summary} />)
    expect(html).toContain('DMs sent 8, link opens 1')
    expect(html).toContain('height:100%')
    expect(html).toContain('height:12.5%')
  })

  it('groups long histories into months and preserves both counts', () => {
    const { interval, points } = activitySeries({ ...summary, range: 'all', lastUpdated: new Date(2027, 3, 2).toISOString() })
    expect(interval).toBe('month')
    expect(points).toHaveLength(4)
    expect(points[0]).toMatchObject({ directMessages: 13, linkOpens: 4 })
    expect(points[3]).toMatchObject({ directMessages: 0, linkOpens: 0 })
  })

  it('compares totals without inventing timestamps and distinguishes zero activity', () => {
    const html = renderToStaticMarkup(<MessageActivityChart summary={{ ...summary, activity: undefined }} />)
    expect(html).toContain('Selected period, DMs sent 13, link opens 4')
    expect(html).not.toContain('hour by hour')
    const empty = renderToStaticMarkup(<MessageActivityChart summary={{ ...summary, activity: [], directMessages: 0, linkOpens: 0 }} />)
    expect(empty).toContain('No DMs sent or links opened')
    expect(empty).not.toContain('activity-bucket')
  })
})
