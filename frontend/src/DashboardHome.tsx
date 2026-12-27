import type { ReactNode } from 'react'
import { ArrowRight, ChevronRight, Clock3, Link2, Plus, Sparkles } from 'lucide-react'
import type { Workspace } from './instagram-connection'

export type MetricRange = '24h' | '7d' | '30d' | 'all'
export type DashboardSummary = {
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
  return <article className={`is-${tone}`}><small><i />{label}</small><strong>{value.toLocaleString()}</strong>
    <svg className="dash-sparkline" viewBox="0 0 220 38" role="img" aria-label={`${label}: ${value.toLocaleString()} in this period`}>
      <path d="M0 31H220" />
    </svg></article>
}

export function DashboardHome({ workspace, summary, range, onRangeChange, onPageChange, onNewAutomation, setup, loading, error, onRetry }: {
  workspace: Workspace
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
  const live = summary?.readiness.enabled ? 1 : 0
  const missing = summary?.readiness.missing ?? []
  const completed = summary ? Math.max(0, 5 - Math.min(5, missing.length)) : 0
  const clickRate = summary?.clickRate == null ? '—' : `${summary.clickRate.toFixed(1)}%`
  const accountName = workspace.name.trim() || 'narrial'

  return <>
    <header className="dash-topbar"><div><span>Home</span></div><button className="dash-primary" type="button" aria-haspopup="dialog" onClick={onNewAutomation}><Plus />New automation</button></header>
    <div className="dash-content">
      <section className="dash-welcome"><div><p>Hi {accountName},</p><h1>{summary ? <>{live} {live === 1 ? 'automation is' : 'automations are'} working <span>for you.</span></> : 'Loading your workspace…'}</h1></div>
        <div className="dash-ranges" aria-label="Analytics date range">{ranges.map(([value, label]) => <button type="button" aria-pressed={range === value} onClick={() => onRangeChange(value)} key={value}>{label}</button>)}</div>
      </section>

      {error && <div className="dash-data-error" role="alert"><span>{error}</span><button type="button" onClick={onRetry}>Try again</button></div>}
      {loading && !summary && <div className="dash-home-skeleton" role="status" aria-label="Loading dashboard data"><i /><i /><i /><i /></div>}
      {summary && <>
        <button className="dash-onboarding" type="button" onClick={() => onPageChange('automations')}>
          <span className="dash-progress">{completed}/5</span><span><strong>{missing.length ? 'Get started' : 'You’re all set'}</strong><small>{missing.length ? `${missing.length} setup ${missing.length === 1 ? 'step' : 'steps'} left before everything is ready` : 'Your sales automation is configured and ready'}</small></span><ChevronRight />
        </button>
        {setup}
        <section className="dash-insights" aria-label="Dashboard insights">
          <article><header><small>Time saved this period · est.</small><span className="is-green"><Clock3 /></span></header><strong>{summary.timeSavedMinutes.toLocaleString()} <small>min</small></strong><div className="dash-empty-track" /><p>{summary.handled.toLocaleString()} successful automated {summary.handled === 1 ? 'reply' : 'replies'}</p></article>
          <article><header><small>Best time to post</small><span className="is-purple"><Sparkles /></span></header><strong className="dash-empty-value">Not enough data</strong><div className="dash-post-chart" /><p>Available after more customer activity</p></article>
          <article><header><small>Tracked link opens</small><span className="is-blue"><Link2 /></span></header><strong className={summary.linkOpens ? '' : 'dash-empty-value'}>{summary.linkOpens ? summary.linkOpens.toLocaleString() : 'No link clicks yet'}</strong><div className="dash-empty-track" /><p>{summary.clickedMessages.toLocaleString()} of {summary.trackedMessages.toLocaleString()} tracked messages clicked</p></article>
        </section>

        <section className="dash-latest"><header className="dash-section-head"><div><h2>Latest automations</h2><span>workspace automation</span></div><button type="button" onClick={() => onPageChange('automations')}>View all <ArrowRight /></button></header>
          <button className="dash-automation-row" type="button" onClick={() => onPageChange('automations')}>
            <span className="dash-table-labels"><b>Automation</b><b>Hits</b><b>Click rate</b><b>{ranges.find(([value]) => value === range)?.[1]}</b></span>
            <span className="dash-automation-data"><span className="dash-automation-name"><img src="/instagram-logo.png" alt="" /><span><strong>Instagram sales assistant <small>• {summary.readiness.enabled ? 'Live' : 'Paused'}</small></strong><small>{summary.readiness.ready ? 'Ready to answer verified customer questions' : `${missing.length} setup steps remaining`}</small></span></span><b>{summary.handled.toLocaleString()}</b><span className="dash-click-rate"><i />{clickRate}</span><svg className="dash-sparkline" viewBox="0 0 106 30" aria-label={`Automation handled ${summary.handled} replies`}><path d="M2 24H104" /></svg><ChevronRight /></span>
          </button>
        </section>

        <section className="dash-performance"><header className="dash-section-head"><div><h2>Performance</h2><span>selected period</span></div><button type="button" onClick={() => onPageChange('stats')}>Full stats <ArrowRight /></button></header><div className="dash-performance-card">
          <div className="dash-metric-row"><Metric label="DMs sent" value={summary.directMessages} tone="purple" /><Metric label="Comments replied" value={summary.commentReplies} tone="blue" /><Metric label="New contacts" value={summary.newContacts} tone="green" /><Metric label="Link clicks" value={summary.linkOpens} tone="brown" /></div>
          <div className="dash-performance-bottom"><article><small><i className="is-green" />Automations live</small><strong>{live} <span>of 1</span></strong><div><i className={live ? 'is-full' : ''} /></div></article><article><small><i className="is-blue" />Successful replies</small><strong>{summary.handled.toLocaleString()}</strong><div><i className={summary.handled ? 'is-full' : ''} /></div></article><article className="dash-top-automation"><small><i className="is-purple" />Top automation</small><strong>{summary.handled ? 'Instagram sales assistant' : 'None yet'}</strong><span>{summary.handled ? `${summary.handled} successful ${summary.handled === 1 ? 'reply' : 'replies'}` : 'No automation sent a reply in this period'}</span></article></div>
        </div></section>

        <section className="dash-build-ai"><div><span><Sparkles /></span><div><h2>Build with AI</h2><p>Teach Narrial your catalog and approved business knowledge.</p></div></div><button type="button" onClick={() => onPageChange('catalog')}>Open AI Agents <ArrowRight /></button></section>
        <p className="dash-updated">Last updated {new Date(summary.lastUpdated).toLocaleString()} · Metrics use provider-accepted sends.</p>
      </>}
    </div>
  </>
}
