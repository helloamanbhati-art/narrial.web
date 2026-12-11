import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ProductHome, calculateRate, percentagePointChange } from './ProductHome'

describe('Narrial stats screen', () => {
  it('renders the unified metrics and accessible zero-activity charts', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="stats" />)

    expect(markup).toContain('<h1>Stats</h1>')
    expect(markup).toContain('aria-pressed="true">24 hours')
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
})
