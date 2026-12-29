import { useState } from 'react'
import { Bot, Clock3, Hash, Info, Link2, MapPinned, MessageCircle, MousePointerClick, Percent, UserPlus, UsersRound } from 'lucide-react'
import { automationStatus, topAutomation, type DashboardSummary, type MetricRange } from './DashboardHome'

const ranges: readonly [MetricRange, string][] = [['24h', '24 hours'], ['7d', '7 days'], ['30d', '30 days'], ['all', 'All time']]

type StatsScreenProps = {
  summary?: DashboardSummary
  range?: MetricRange
  loading?: boolean
  error?: string
  onRangeChange?: (range: MetricRange) => void
  onRetry?: () => void
}

const number = (value: number | undefined) => value === undefined ? '—' : value.toLocaleString()
const rate = (value: number | null | undefined) => value == null ? '—' : `${value.toFixed(1)}%`

function EmptyBreakdown({ title, detail }: { title: string; detail: string }) {
  return <div className="stats-empty" role="status"><span><Info /></span><strong>{title}</strong><p>{detail}</p></div>
}

function MetricCard({ icon: Icon, label, value, note, tone }: {
  icon: typeof MessageCircle; label: string; value: string; note: string; tone: string
}) {
  return <article className={`stats-metric stats-tone-${tone}`}><header><span><Icon /></span><small>{label}</small></header>
    <strong>{value}</strong><p>{note}</p><i aria-hidden="true" /></article>
}

function AggregateChart({ summary }: { summary?: DashboardSummary }) {
  return <svg className="stats-main-chart" viewBox="0 0 1120 330" role="img" aria-label="DMs and clicks over the selected period">
    {[54, 114, 174, 234, 294].map(y => <line className="stats-grid" x1="38" x2="1100" y1={y} y2={y} key={y} />)}
    <line className="stats-axis" x1="38" x2="1100" y1="294" y2="294" /><text x="20" y="299">0</text>
    <text className="stats-chart-message" x="570" y="157" textAnchor="middle">{summary ? 'Hourly breakdown isn’t available yet' : 'Waiting for workspace data'}</text>
    {summary && <text className="stats-chart-submessage" x="570" y="181" textAnchor="middle">Totals above are from persisted activity</text>}
  </svg>
}

function Funnel({ summary }: { summary?: DashboardSummary }) {
  const steps = [['Replies sent', summary?.handled], ['Tracked messages', summary?.trackedMessages], ['Messages clicked', summary?.clickedMessages], ['New contacts', summary?.newContacts]] as const
  const max = Math.max(1, ...steps.map(([, value]) => value ?? 0))
  return <section className="stats-section"><div className="stats-section-title"><div><h2>From conversation to action</h2><p>Real activity recorded in the selected period</p></div></div>
    <div className="stats-funnel">{steps.map(([label, value]) => <article key={label}><header><small>{label}</small><strong>{number(value)}</strong></header>
      <div><i style={{ width: value === undefined ? '0%' : `${Math.max(value ? 8 : 0, value / max * 100)}%` }} /></div></article>)}</div></section>
}

function SupportingInsights({ summary }: { summary?: DashboardSummary }) {
  const top = topAutomation(summary)
  return <>
    <section className="stats-section stats-automation"><div className="stats-section-title"><div><h2>Top automation</h2><p>Performance from the connected workspace</p></div></div>
      <div className="stats-table" role="table" aria-label="Top automation performance"><div className="stats-table-head" role="row"><span>Automation</span><span>Replies</span><span>Clicks</span><span>Click rate</span></div>
        {top && <div className="stats-table-row" role="row"><span><i><Bot /></i><b>{top.name}</b><small>{automationStatus[top.status]}</small></span>
          <strong>{number(top.replies)}</strong><strong>{number(top.clicks)}</strong><strong>{rate(top.clickRate)}</strong></div>}
      </div>
      {summary && !top && <p>No published automation sent a reply in this period.</p>}
    </section>
    <section className="stats-split stats-audience-row">
      <article className="stats-section stats-audience"><div className="stats-section-title"><div><h2>Where your audience is</h2><p>Location details for people who interact</p></div></div>
        <EmptyBreakdown title="Location data isn’t available" detail="The connected data source does not provide country or city metrics." /><MapPinned className="stats-watermark" aria-hidden="true" /></article>
      <article className="stats-section"><div className="stats-section-title"><div><h2>Messages by hour</h2><p>When your audience is most active</p></div></div>
        <EmptyBreakdown title="No hourly breakdown" detail="Only period totals are available from the current analytics API." /></article>
    </section>
    <section className="stats-split stats-last-row">
      <article className="stats-section"><div className="stats-section-title"><div><h2>Where people message you</h2><p>Daily messages by hour</p></div></div>
        <EmptyBreakdown title="No hourly message data" detail="This section will populate when the API provides timestamp buckets." /></article>
      <article className="stats-section"><div className="stats-section-title"><div><h2>Top keywords</h2><p>Words customers use most</p></div><Hash /></div>
        <EmptyBreakdown title="No keyword analysis" detail="Customer messages are not analyzed for keywords in this report." /></article>
    </section>
  </>
}

export function StatsScreen({ summary, range, loading, error, onRangeChange, onRetry }: StatsScreenProps) {
  const [localRange, setLocalRange] = useState<MetricRange>('24h')
  const activeRange = range ?? localRange
  const changeRange = (next: MetricRange) => onRangeChange ? onRangeChange(next) : setLocalRange(next)
  const metrics = [
    [MessageCircle, 'Messages', number(summary?.handled), summary ? 'successful replies' : 'Waiting for data', 'blue'],
    [MousePointerClick, 'Clicks', number(summary?.linkOpens), summary ? 'tracked link opens' : 'Waiting for data', 'purple'],
    [UsersRound, 'New contacts', number(summary?.newContacts), summary ? 'first seen this period' : 'Waiting for data', 'green'],
    [Percent, 'Click rate', rate(summary?.clickRate), summary?.clickRate == null ? 'No tracked-message rate' : 'of tracked messages', 'brown'],
    [UserPlus, 'Follows', '—', 'Not provided by connected data', 'pink'],
  ] as const

  return <div className="stats-page"><header className="stats-topbar"><h1>Stats</h1><div className="stats-ranges" role="group" aria-label="Analytics date range">{[...ranges].reverse().map(([value, label]) =>
    <button type="button" aria-pressed={activeRange === value} onClick={() => changeRange(value)} key={value}>{label}</button>)}</div></header>
    <div className="stats-content">{error && <div className="stats-error" role="alert"><span>{error}</span>{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>}
      {loading && !summary && <div className="stats-loading" role="status">Loading workspace stats…</div>}
      <section className="stats-overview" aria-label="Analytics overview">{metrics.map(([Icon, label, value, note, tone]) => <MetricCard icon={Icon} label={label} value={value} note={note} tone={tone} key={label} />)}</section>

      <section className="stats-chart-card"><header><div><h2>DMs vs clicks</h2><p>Every message sent and every link opened, hour by hour</p></div><div className="stats-legend" aria-label="Chart series"><span><i />DMs</span><span><i className="is-clicks" />Clicks</span></div></header>
        <div className="stats-summary"><span><small>DMs sent</small><strong>{number(summary?.directMessages)}</strong></span><span><small>Link opens</small><strong>{number(summary?.linkOpens)}</strong></span></div><AggregateChart summary={summary} /></section>

      <section className="stats-split"><article className="stats-stat-card"><h2>Follows <Info /></h2><strong>—</strong><p>Follower changes are not provided by the connected data source.</p><EmptyBreakdown title="No follower data" detail="Narrial will not estimate or invent this metric." /></article>
        <article className="stats-stat-card"><h2>Click rate <Info /></h2><strong>{rate(summary?.clickRate)}</strong><p>{summary ? `${number(summary.clickedMessages)} of ${number(summary.trackedMessages)} tracked messages were clicked.` : 'Waiting for workspace data.'}</p>
          <div className="stats-rate-track" aria-label={`Click rate: ${rate(summary?.clickRate)}`}><i style={{ width: `${Math.min(100, summary?.clickRate ?? 0)}%` }} /></div></article></section>

      <section className="stats-split stats-insights"><article className="stats-stat-card"><h2>Time saved</h2><p>Estimated from automated replies accepted by Meta</p><strong>{summary ? summary.timeSavedMinutes.toLocaleString() : '—'} <small>{summary ? 'minutes' : ''}</small></strong>
        <footer><Clock3 />{summary?.timeSavedFormula ?? 'Waiting for calculation details'}</footer></article>
        <article className="stats-stat-card"><h2>Where clicks go</h2><p>Links opened from your tracked messages</p>
          <EmptyBreakdown
            title={summary ? (summary.linkOpens ? `${summary.linkOpens.toLocaleString()} tracked link opens` : 'No clicks in this period') : 'Click totals unavailable'}
            detail="Destination-level totals are unavailable."
          />
          <Link2 className="stats-card-icon" />
        </article></section>

      <Funnel summary={summary} /><SupportingInsights summary={summary} />
      <p className="stats-updated">{summary ? `Last updated ${new Date(summary.lastUpdated).toLocaleString()} · Metrics use provider-accepted sends.` : 'Stats appear after the workspace analytics request completes.'}</p>
    </div>
  </div>
}
