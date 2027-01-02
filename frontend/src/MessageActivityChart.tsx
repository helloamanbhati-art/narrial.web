import { useState } from 'react'
import { activitySeries, chartStep, type ActivitySummary } from './message-activity'

const count = new Intl.NumberFormat()
const axis = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

function labelPositions(length: number, limit: number) {
  const size = Math.min(length, limit)
  return new Set(Array.from({ length: size }, (_, index) => Math.round(index * (length - 1) / Math.max(1, size - 1))))
}

function Bars({ points }: { points: ReturnType<typeof activitySeries>['points'] }) {
  const [active, setActive] = useState<number>()
  const current = active === undefined ? undefined : points[active]
  const step = chartStep(Math.max(...points.map(point => Math.max(point.directMessages, point.linkOpens))))
  const height = (value: number) => `${value * 100 / (4 * step)}%`
  const labels = labelPositions(points.length, 9)
  const smallLabels = labelPositions(points.length, 4)
  return <div className="activity-plot" onPointerLeave={event => {
    if (event.pointerType === 'mouse') setActive(undefined)
  }}>
    <div className="activity-grid" aria-hidden="true">
      {[4, 3, 2, 1, 0].map(n => <span key={n}><small>{axis.format(n * step)}</small></span>)}
    </div>
    <div className="activity-bars" onPointerMove={event => {
      if (event.pointerType === 'mouse') return
      const { left, width } = event.currentTarget.getBoundingClientRect()
      const index = Math.floor((event.clientX - left) / width * points.length)
      setActive(Math.max(0, Math.min(index, points.length - 1)))
    }}>
      {points.map(({ label, detail, directMessages, linkOpens }, index) =>
        <button type="button" key={index} className="activity-bucket" data-active={index === active}
          aria-label={`${detail}, DMs sent ${count.format(directMessages)}, link opens ${count.format(linkOpens)}`}
          tabIndex={index === (current ? active : 0) ? 0 : -1}
          onPointerEnter={() => setActive(index)} onClick={() => setActive(index)}
          onFocus={() => setActive(index)}
          onBlur={() => setActive(undefined)}
          onKeyDown={event => {
            if (event.key === 'Escape') setActive(undefined)
            if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
              event.preventDefault()
              const next = event.key === 'ArrowRight' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling
              if (next instanceof HTMLElement) next.focus()
            }
          }}>
          <i style={{ height: height(directMessages) }} />
          <i className="is-clicks" style={{ height: height(linkOpens) }} />
          {labels.has(index) && <span className="activity-label">{label}</span>}
          {smallLabels.has(index) && <span className="activity-label is-small">{label}</span>}
        </button>)}
    </div>
    {current && active !== undefined && <div className="activity-tip" aria-hidden="true"
      style={{ left: `clamp(0px, ${(active + 0.5) / points.length * 100}% - 78px, 100% - 156px)` }}>
      <strong>{current.detail}</strong>
      <span><i />DMs <b>{count.format(current.directMessages)}</b></span>
      <span><i className="is-clicks" />Clicks <b>{count.format(current.linkOpens)}</b></span>
    </div>}
  </div>
}

export function MessageActivityChart({ summary, error }: { summary?: ActivitySummary; error?: string }) {
  const series = summary && activitySeries(summary)
  const interval = series?.interval ?? 'hour'
  const subtitle = interval === 'period' ? 'Totals for the selected period'
    : `Every message sent and every link opened, ${interval} by ${interval}`
  return <section className="stats-chart-card">
    <header>
      <div><h2>DMs vs clicks</h2><p>{subtitle}</p></div>
      <div className="stats-legend" aria-label="Chart series"><span><i />DMs</span><span><i className="is-clicks" />Clicks</span></div>
    </header>
    <div className="stats-summary">
      <span><small>DMs sent</small><strong>{summary ? count.format(summary.directMessages) : '—'}</strong></span>
      <span><small>Link opens</small><strong>{summary ? count.format(summary.linkOpens) : '—'}</strong></span>
    </div>
    <div className="activity-chart" role="group" aria-label="DMs and clicks over the selected period">
      {!summary ? <div className="stats-empty">{error ? 'Activity unavailable' : 'Loading activity…'}</div>
        : !summary.directMessages && !summary.linkOpens ? <div className="stats-empty" role="status">No DMs sent or links opened in this period.</div>
        : series && <Bars points={series.points} />}
    </div>
  </section>
}
