import type { MessageActivity, PublishedAutomation } from '../../backend/packages/contracts/src/sales'
import type { ReactNode } from 'react'
import { ArrowRight, ChevronRight, Clock3, Link2, Plus, Sparkles } from 'lucide-react'
import type { Workspace } from './instagram-connection'
import { AutomationCover, type MediaCover } from './AutomationCover'
import { WebsiteConnectionCard } from './WebsiteConnectionCard'
import type { SalesApi } from './sales-api'

export type MetricRange = '24h' | '7d' | '30d' | 'all'
export function topAutomation(summary?: DashboardSummary) {
  return summary?.automations?.reduce<PublishedAutomation | undefined>((best, item) =>
    item.replies > (best?.replies ?? 0) ? item : best, undefined)
}

export const automationStatus = { live: 'Live', paused: 'Paused', blocked: 'Needs attention' }

export type DashboardSummary = {
  activity?: MessageActivity[]
  automations: PublishedAutomation[]
  handled: number
  links: number
  commentReplies: number
  directMessages: number
  newContacts: number
  attention: number
  missingKnowledge: number
  aiCalls: number
  aiTokens: number
  timeSavedMinutes: number
  linkOpens: number
  clickedMessages: number
  trackedMessages: number
  clickRate: number | null
  timeSavedFormula: string
  range: MetricRange
  lastUpdated: string
  readiness: { ready: boolean; enabled: boolean; missing: string[]; aiConfigured: boolean }
}

const ranges: readonly [MetricRange, string][] = [['24h', '24 hours'], ['7d', '7 days'], ['30d', '30 days'], ['all', 'All time']]

function Metric({ label, value, tone }: { label: string; value: number; tone: string }) {
  return <article className={`is-${tone}`}><small><i />{label}</small><strong>{value.toLocaleString()}</strong></article>
}

export function DashboardHome({ workspace, api, summary, media, range, onRangeChange, onPageChange, onNewAutomation, setup, loading, error, onRetry }: {
  api?: SalesApi | null
  workspace: Workspace | null
  media?: MediaCover[]
  summary?: DashboardSummary
  range: MetricRange
  onRangeChange: (range: MetricRange) => void
  onPageChange: (page: 'automations' | 'catalog' | 'stats') => void
  onNewAutomation: () => void
  setup?: ReactNode
  loading?: boolean
  error?: string
  onRetry: () => void
}) {
  const automations = summary?.automations ?? []
  const latest = automations[0]
  const top = topAutomation(summary)
  const live = automations.filter(item => item.status === 'live').length
  const clickRate = latest?.clickRate == null ? '—' : `${latest.clickRate.toFixed(1)}%`
  const accountName = workspace?.name.trim()

  return <>
    <header className="dash-topbar"><div><span>Home</span></div><button className="dash-primary" type="button" aria-haspopup="dialog" onClick={onNewAutomation}><Plus />New automation</button></header>
    <div className="dash-content">
      <section className="dash-welcome"><div>{accountName && <p>Hi {accountName},</p>}<h1>{summary ? <>{live} {live === 1 ? 'automation is' : 'automations are'} working <span>for you.</span></> : error ? 'Workspace data unavailable' : 'Loading your workspace…'}</h1></div>
        <div className="dash-ranges" aria-label="Analytics date range">{ranges.map(([value, label]) => <button type="button" aria-pressed={range === value} onClick={() => onRangeChange(value)} key={value}>{label}</button>)}</div>
      </section>

      {error && <div className="dash-data-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>Try again</button></div>}
      {loading && !summary && <div className="dash-home-skeleton" role="status" aria-label="Loading dashboard data"><i /><i /><i /><i /></div>}
      {setup}
      {workspace && <WebsiteConnectionCard key={workspace.id} api={api} owner={workspace.role === 'OWNER'} onCatalog={() => onPageChange('catalog')} />}
      {summary && <>
        <section className="dash-insights" aria-label="Dashboard insights">
          <article><header><small>Time saved this period · est.</small><span className="is-green"><Clock3 /></span></header><strong>{summary.timeSavedMinutes.toLocaleString()} <small>min</small></strong><div className="dash-empty-track" /><p>{summary.handled.toLocaleString()} successful {summary.handled === 1 ? 'reply' : 'replies'}</p></article>
          <article><header><small>Best time to post</small><span className="is-purple"><Sparkles /></span></header><strong className="dash-empty-value">Not enough data</strong><div className="dash-post-chart" /><p>Available after more customer activity</p></article>
          <article><header><small>Tracked link opens</small><span className="is-blue"><Link2 /></span></header><strong className={summary.linkOpens ? '' : 'dash-empty-value'}>{summary.linkOpens ? summary.linkOpens.toLocaleString() : 'No link clicks yet'}</strong><div className="dash-empty-track" /><p>{summary.clickedMessages.toLocaleString()} of {summary.trackedMessages.toLocaleString()} tracked messages clicked</p></article>
        </section>

        <section className="dash-latest"><header className="dash-section-head"><div><h2>Latest automations</h2><span>{ranges.find(([value]) => value === range)?.[1]}</span></div><button type="button" onClick={() => onPageChange('automations')}>View all <ArrowRight /></button></header>
          {latest ? <button className="dash-automation-row" type="button" onClick={() => onPageChange('automations')}>
            <span className="dash-table-labels"><b>Automation</b><b>Hits</b><b>Click rate</b><b>Clicks</b></span>
            <span className="dash-automation-data">
              <span className="dash-automation-name"><AutomationCover item={latest} media={media} /><span><strong>{latest.name}</strong><small>{latest.type === 'COMMENT_TO_DM' ? 'Post & Reel Comments' : 'Incoming Messages'} · {automationStatus[latest.status]}</small></span></span>
              <b data-mobile-label="Hits">{latest.hits.toLocaleString()}</b><span className="dash-click-rate" data-mobile-label="Click rate">{clickRate}</span><b data-mobile-label="Clicks">{latest.clicks.toLocaleString()}</b><ChevronRight />
            </span>
          </button> : <p className="dash-updated">No published automations yet.</p>}
        </section>

        <section className="dash-performance"><header className="dash-section-head"><div><h2>Performance</h2><span>selected period</span></div><button type="button" onClick={() => onPageChange('stats')}>Full stats <ArrowRight /></button></header><div className="dash-performance-card">
          <div className="dash-metric-row"><Metric label="DMs sent" value={summary.directMessages} tone="purple" /><Metric label="Comments replied" value={summary.commentReplies} tone="blue" /><Metric label="New contacts" value={summary.newContacts} tone="green" /><Metric label="Link clicks" value={summary.linkOpens} tone="brown" /></div>
          <div className="dash-performance-bottom">
            <article><small><i className="is-green" />Automations live</small><strong>{live} <span>of {automations.length}</span></strong>
              <div><i style={{ width: automations.length ? `${100 * live / automations.length}%` : '0%' }} /></div></article>
            <article><small><i className="is-blue" />Successful replies</small><strong>{summary.handled.toLocaleString()}</strong></article>
            <article className="dash-top-automation"><small><i className="is-purple" />Top automation</small><strong>{top?.name ?? 'None yet'}</strong>
              <span>{top ? `${top.replies} successful ${top.replies === 1 ? 'reply' : 'replies'}` : 'No published automation sent a reply in this period'}</span></article>
          </div>
        </div></section>

        <section className="dash-build-ai"><div><span><Sparkles /></span><div><h2>Build with AI</h2><p>Teach Narrial your catalog and approved business knowledge.</p></div></div><button type="button" onClick={() => onPageChange('catalog')}>Open AI Agents <ArrowRight /></button></section>
        <p className="dash-updated">Last updated {new Date(summary.lastUpdated).toLocaleString()} · Metrics use provider-accepted sends.</p>
      </>}
    </div>
  </>
}
