import { useEffect, useMemo, useRef, useState } from 'react'
import { Ellipsis, Filter, Globe2, MessageCircleMore, Plus, Search, X, Zap } from 'lucide-react'

export type AutomationStatus = 'draft' | 'live' | 'paused'
export type AutomationListItem = {
  id: string
  name: string
  description: string
  status: AutomationStatus
  lastModified: string
  hits: number
  clicks: number
  clickRate: number
  image?: string
}

type AutomationFilter = 'all' | AutomationStatus

export function filterAutomationList(items: AutomationListItem[], filter: AutomationFilter, query: string) {
  const normalized = query.trim().toLowerCase()
  return items.filter(item => (filter === 'all' || item.status === filter)
    && (!normalized || `${item.name} ${item.description} ${item.status}`.toLowerCase().includes(normalized)))
}

const filters: readonly [AutomationFilter, string][] = [
  ['all', 'All'],
  ['draft', 'Draft'],
  ['live', 'Live'],
  ['paused', 'Paused'],
]

function Status({ status }: { status: AutomationStatus }) {
  return <span className={`automation-status is-${status}`}><i />{status[0].toUpperCase() + status.slice(1)}</span>
}

function NewAutomationDialog({ onClose }: { onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeButton.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return <div className="automation-dialog-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="automation-dialog" role="dialog" aria-modal="true" aria-labelledby="new-automation-title">
      <button ref={closeButton} className="automation-dialog-close" type="button" aria-label="Close new automation dialog" onClick={onClose}><X /></button>
      <span className="automation-dialog-icon"><Zap /></span>
      <h2 id="new-automation-title">Create an automation</h2>
      <p>Choose how a customer starts the conversation. You can add the message and business rules next.</p>
      <div className="automation-template-list">
        <button type="button"><MessageCircleMore /><span><strong>Instagram comments</strong><small>Reply to a comment and continue in DMs</small></span></button>
        <button type="button"><Globe2 /><span><strong>Direct messages</strong><small>Respond when someone sends a keyword</small></span></button>
      </div>
    </section>
  </div>
}

function PublishSuccessDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog className="automation-dialog automation-publish-dialog" ref={dialog} aria-labelledby="automation-published-title" onClose={onClose}>
    <span className="automation-dialog-icon"><Zap aria-hidden="true" /></span>
    <h2 id="automation-published-title">Automation is live</h2>
    <p>{name} is now enabled.</p>
    <form method="dialog"><button type="submit">Done</button></form>
  </dialog>
}

export function AutomationsScreen({ items = [], loading = false, error = '', onRetry, onToggle, saving = false, saveError, publishedName, onDismissPublished }: {
  items?: AutomationListItem[]
  loading?: boolean
  error?: string
  onRetry?: () => void
  onToggle?: (item: AutomationListItem) => void
  saving?: boolean
  saveError?: string
  publishedName?: string | null
  onDismissPublished?: () => void
}) {
  const [filter, setFilter] = useState<AutomationFilter>('all')
  const [query, setQuery] = useState('')
  const [showStatusFilter, setShowStatusFilter] = useState(false)
  const [showNewAutomation, setShowNewAutomation] = useState(false)
  const visibleItems = useMemo(() => filterAutomationList(items, filter, query), [filter, items, query])
  const counts = useMemo(() => ({
    all: items.length,
    draft: items.filter(item => item.status === 'draft').length,
    live: items.filter(item => item.status === 'live').length,
    paused: items.filter(item => item.status === 'paused').length,
  }), [items])

  function clearFilters() {
    setFilter('all')
    setQuery('')
  }

  return <>
    <header className="dash-topbar automation-topbar">
      <div><Zap aria-hidden="true" /><h1>Automations</h1></div>
      <button className="automation-new-button" type="button" onClick={() => setShowNewAutomation(true)}><Plus />New automation</button>
    </header>

    <div className="automations-page">
      <section className="automation-toolbar" aria-label="Automation controls">
        <div className="automation-tabs" role="group" aria-label="Filter automations by status">
          {filters.map(([value, label]) => <button type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} key={value}>{label} <span>{counts[value]}</span></button>)}
        </div>
        <div className="automation-tools">
          <label className="automation-search"><Search aria-hidden="true" /><span className="sr-only">Search automations</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, keyword or post" /></label>
          <div className="automation-filter-wrap">
            <button className="automation-filter" type="button" aria-expanded={showStatusFilter} onClick={() => setShowStatusFilter(value => !value)}><Filter />Filter</button>
            {showStatusFilter && <div className="automation-filter-menu" role="menu">{filters.slice(1).map(([value, label]) => <button type="button" role="menuitem" onClick={() => { setFilter(value); setShowStatusFilter(false) }} key={value}><span className={`filter-dot is-${value}`} />{label}<b>{counts[value]}</b></button>)}</div>}
          </div>
        </div>
      </section>

      {error && <div className="automation-error" role="alert"><span>{error}</span>{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>}
      {saveError && <div className="automation-error" role="alert">{saveError}</div>}

      <section className="automation-table" aria-label="Automations">
        <div className="automation-table-head" aria-hidden="true"><span>Automation</span><span>Status · last modified</span><span>Hits</span><span>Clicks</span><span>Click rate</span><span>7 days</span><span /></div>
        {loading && <div className="automation-loading" role="status" aria-label="Loading automations"><i /><i /></div>}
        {!loading && visibleItems.map(item => <article className="automation-row" key={item.id}>
          <div className="automation-identity">
            <span className="automation-avatar">{item.image ? <img src={item.image} alt="" /> : <Globe2 />}</span>
            <span><strong>{item.name}</strong><small>{item.description}</small></span>
          </div>
          <div className="automation-status-cell"><Status status={item.status} /><small>{item.lastModified}</small></div>
          <strong className="automation-number">{item.hits.toLocaleString()}</strong>
          <strong className="automation-number">{item.clicks.toLocaleString()}</strong>
          <div className="automation-rate"><i><b style={{ width: `${Math.min(100, item.clickRate)}%` }} /></i><span>{item.clickRate.toFixed(1)}%</span></div>
          <svg className="automation-trend" viewBox="0 0 90 28" role="img" aria-label={`${item.name} activity over seven days`}><path d="M2 20 C16 20 22 19 34 20 S55 20 66 18 S78 20 88 19" /><circle cx="88" cy="19" r="2" /></svg>
          <div className="automation-row-actions">
            {onToggle && item.status !== 'draft' && <button className={`automation-switch${item.status === 'live' ? ' is-on' : ''}`} type="button" role="switch" aria-checked={item.status === 'live'} aria-label={`${item.status === 'live' ? 'Pause' : 'Enable'} ${item.name}`} disabled={saving} onClick={() => onToggle(item)}><i /></button>}
            <button className="automation-more" type="button" aria-label={`More options for ${item.name}`}><Ellipsis /></button>
          </div>
        </article>)}
        {!loading && !visibleItems.length && <div className="automation-empty"><span><Zap /></span><strong>{items.length ? 'No matching automations' : 'No automations yet'}</strong><p>{items.length ? 'Try another search or status filter.' : 'Create your first automation to start replying to customers.'}</p><button type="button" onClick={items.length ? clearFilters : () => setShowNewAutomation(true)}>{items.length ? 'Clear filters' : 'Create automation'}</button></div>}
      </section>
    </div>
    {showNewAutomation && <NewAutomationDialog onClose={() => setShowNewAutomation(false)} />}
    {publishedName && onDismissPublished && <PublishSuccessDialog name={publishedName} onClose={onDismissPublished} />}
  </>
}
