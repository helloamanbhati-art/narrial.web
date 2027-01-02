import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Filter, Pause, Pencil, Plus, Search, Trash2, Zap } from 'lucide-react'
import type { PublishedAutomation } from '../../backend/packages/contracts/src/sales'
import { automationStatus as statusLabels } from './DashboardHome'
import { AutomationSelectionModal, type AutomationOptionId } from './AutomationSelectionModal'
import { AutomationCover, type MediaCover } from './AutomationCover'

type AutomationStatus = PublishedAutomation['status']

const deliveryLabels = {
  waiting: 'Waiting for a new comment on the selected posts',
  unmatched: 'Comment received but this rule did not run. Check keywords and overlapping rules.',
  queued: 'Matched · Reply queued',
  failed: 'Reply failed · Check Inbox for details',
  unknown: 'Delivery unconfirmed · Check Instagram before replying again',
  sent: 'Latest reply accepted by Instagram',
  chatWaiting: 'Waiting for a matching Instagram DM',
}

function triggerDescription({ type, mediaId, trigger }: PublishedAutomation) {
  if (type === 'STORY_REPLY') {
    const scope = mediaId ? `Story ${mediaId}` : 'Any story'
    return `${scope} · ${trigger.mode === 'any' ? 'Any story reply' : `Reply ${trigger.mode === 'exact' ? 'matches' : 'contains'} “${trigger.keywords.join('”, “')}”`}`
  }
  if (type === 'COMMENT_TO_DM') {
    const scope = mediaId ? `Post or Reel ${mediaId}` : 'All posts and Reels'
    return `${scope} · ${trigger.mode === 'any' ? 'Any comment' : `Comment ${trigger.mode === 'exact' ? 'matches' : 'contains'} “${trigger.keywords.join('”, “')}”`}`
  }
  if (trigger.mode === 'any') return 'Any incoming message'
  const match = { exact: 'matches', contains: 'contains', starts_with: 'starts with' }
  return `Message ${match[trigger.mode]} “${trigger.keywords.join('”, “')}”`
}

type AutomationFilter = 'all' | AutomationStatus

export function filterAutomationList(items: PublishedAutomation[], filter: AutomationFilter, query: string) {
  const normalized = query.trim().toLowerCase()
  return items.filter(item => (filter === 'all' || item.status === filter)
    && (!normalized || `${item.name} ${triggerDescription(item)} ${statusLabels[item.status]}`.toLowerCase().includes(normalized)))
}

const filters: readonly [AutomationFilter, string][] = [
  ['all', 'All'],
  ['live', 'Live'],
  ['paused', 'Paused'],
  ['blocked', 'Needs attention'],
]

function Status({ status }: { status: AutomationStatus }) {
  return <span className={`automation-status is-${status}`}><i />{statusLabels[status]}</span>
}

function Activity({ dailyHits }: PublishedAutomation) {
  const peak = Math.max(...dailyHits)
  if (!peak) return <span className="automation-number" aria-label="No hits in seven days">—</span>
  const points = dailyHits.map((hits, i) => `${3 + 14 * i},${25 - hits / peak * 22}`)
  return <svg className="automation-trend" viewBox="0 0 90 28" role="img" aria-label={`Daily hits, oldest first: ${dailyHits.join(', ')}`}>
    <path d={`M${points.join(' L')}`} />
  </svg>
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

function DeleteAutomationDialog({ item, onClose, onConfirm }: {
  item: PublishedAutomation
  onClose: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  return <dialog className="automation-dialog automation-delete-dialog" ref={dialog} aria-labelledby="automation-delete-title"
    aria-describedby="automation-delete-details automation-delete-warning" onClose={onClose}>
    <span className="automation-dialog-icon"><Trash2 aria-hidden="true" /></span>
    <h2 id="automation-delete-title">Delete “{item.name}”?</h2>
    <p id="automation-delete-details">{triggerDescription(item)}<br />{statusLabels[item.status]} · Published {new Date(item.publishedAt).toLocaleString()}</p>
    <p id="automation-delete-warning">This will permanently delete the automation and cancel its queued replies. This can’t be undone.</p>
    <form method="dialog">
      <button type="submit">Cancel</button>
      <button type="submit" className="automation-confirm-delete" onClick={onConfirm}>Delete</button>
    </form>
  </dialog>
}

export function AutomationsScreen({ items = [], media, storyDraft, loading = false, error = '', onRetry, onToggle, onEdit, onDelete, onCreateAutomation, saving = false, saveError, publishedName, onDismissPublished }: {
  items?: PublishedAutomation[]
  media?: MediaCover[]
  storyDraft?: ReactNode
  loading?: boolean
  error?: string
  onRetry?: () => void
  onToggle?: (item: PublishedAutomation) => void
  onEdit?: (item: PublishedAutomation) => void
  onDelete?: (item: PublishedAutomation) => void
  onCreateAutomation?: (type: AutomationOptionId) => void
  saving?: boolean
  saveError?: string
  publishedName?: string | null
  onDismissPublished?: () => void
}) {
  const [filter, setFilter] = useState<AutomationFilter>('all')
  const [query, setQuery] = useState('')
  const [showStatusFilter, setShowStatusFilter] = useState(false)
  const [showNewAutomation, setShowNewAutomation] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PublishedAutomation | null>(null)
  const closeNewAutomation = useCallback(() => setShowNewAutomation(false), [])
  const visibleItems = useMemo(() => filterAutomationList(items, filter, query), [filter, items, query])
  const counts = useMemo(() => ({
    all: items.length,
    blocked: items.filter(item => item.status === 'blocked').length,
    live: items.filter(item => item.status === 'live').length,
    paused: items.filter(item => item.status === 'paused').length,
  }), [items])
  const tabs = filters.filter(([value]) => value !== 'blocked' || counts.blocked || filter === 'blocked')

  function clearFilters() {
    setFilter('all')
    setQuery('')
  }

  return <>
    <header className="dash-topbar automation-topbar">
      <div><Zap aria-hidden="true" /><h1>Automations</h1></div>
      {onCreateAutomation && <button className="automation-new-button" type="button" aria-haspopup="dialog" onClick={() => setShowNewAutomation(true)}><Plus />New automation</button>}
    </header>

    <div className="automations-page">
      <section className="automation-toolbar" aria-label="Automation controls">
        <div className="automation-tabs" role="group" aria-label="Filter automations by status">
          {tabs.map(([value, label]) => <button type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} key={value}>{label} <span>{loading || error ? '—' : counts[value]}</span></button>)}
        </div>
        <div className="automation-tools">
          <label className="automation-search"><Search aria-hidden="true" /><span className="sr-only">Search automations</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or keyword" /></label>
          <div className="automation-filter-wrap">
            <button className="automation-filter" type="button" aria-expanded={showStatusFilter} onClick={() => setShowStatusFilter(value => !value)}><Filter />Filter</button>
            {showStatusFilter && <div className="automation-filter-menu" role="menu">{tabs.map(([value, label]) => <button type="button" role="menuitem" onClick={() => { setFilter(value); setShowStatusFilter(false) }} key={value}><span className={`filter-dot is-${value}`} />{label}<b>{loading || error ? '—' : counts[value]}</b></button>)}</div>}
          </div>
        </div>
      </section>

      {error && <div className="automation-error" role="alert"><span>{error}</span>{onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>}
      {saveError && <div className="automation-error" role="alert">{saveError}</div>}

      <section className="automation-table" aria-label="Published automations over the last seven days">
        <div className="automation-table-head" aria-hidden="true"><span>Automation</span><span>Status · last published</span><span title="Number of times the automation started">Hits</span><span>Clicks</span><span title="Share of tracked messages that were clicked">Click rate</span><span>7 days</span><span /></div>
        {loading && <div className="automation-loading" role="status" aria-label="Loading automations"><i /><i /></div>}
        {!loading && !error && visibleItems.map(item => <article className="automation-row" key={item.id}>
          <div className="automation-identity">
            <AutomationCover item={item} media={media} />
            <span><strong>{item.name}</strong><small title={triggerDescription(item)}>{triggerDescription(item)}{item.type !== 'INCOMING_MESSAGE' && ` · ${item.replies.toLocaleString()} ${item.replies === 1 ? 'reply' : 'replies'} sent`}</small>
              {item.status === 'live' && item.commentDelivery && <small className="comment-delivery">{deliveryLabels[item.commentDelivery]}</small>}
              {item.status === 'live' && item.chatDelivery && <small className="comment-delivery">
                {item.chatDelivery === 'waiting' && item.type === 'STORY_REPLY' ? 'Waiting for a matching story reply'
                  : deliveryLabels[item.chatDelivery === 'waiting' ? 'chatWaiting' : item.chatDelivery]}
              </small>}
            </span>
          </div>
          <div className="automation-status-cell"><Status status={item.status} /><small>Published {new Date(item.publishedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</small></div>
          <strong className="automation-number"><span className="sr-only">Hits </span>{item.hits.toLocaleString()}</strong>
          <strong className="automation-number"><span className="sr-only">Clicks </span>{item.clicks.toLocaleString()}</strong>
          <div className="automation-rate"><span className="sr-only">Click rate </span>{item.clickRate == null ? <span title="No tracked messages">—</span> : <><i><b style={{ width: `${item.clickRate}%` }} /></i><span>{item.clickRate.toFixed(1)}%</span></>}</div>
          <Activity {...item} />
          <div className="automation-row-actions">
            {onToggle && item.status === 'blocked' && <button type="button" className="automation-more" aria-label={`Pause ${item.name}`} disabled={saving} onClick={() => onToggle(item)}><Pause /></button>}
            {onToggle && item.status !== 'blocked' && <button className={`automation-switch${item.status === 'live' ? ' is-on' : ''}`} type="button" role="switch" aria-checked={item.status === 'live'} aria-label={`${item.status === 'paused' ? 'Resume' : 'Pause'} ${item.name}`} disabled={saving} onClick={() => onToggle(item)}><i /></button>}
            {onEdit && <button className="automation-more" type="button" aria-label={`Edit ${item.name}`} disabled={saving} onClick={() => onEdit(item)}><Pencil /></button>}
            {onDelete && <button className="automation-more automation-delete" type="button" title="Delete automation"
              aria-label={`Delete ${item.name}`} aria-haspopup="dialog" disabled={saving} onClick={() => setDeleteTarget(item)}><Trash2 /></button>}
          </div>
        </article>)}
        {!loading && !error && !visibleItems.length && <div className="automation-empty" role="status">
          <span><Zap /></span><strong>{items.length ? 'No matching automations' : 'No published automations yet'}</strong>
          <p>{items.length ? 'Try another search or status filter.' : 'Your comment and message automations will appear here after you publish them.'}</p>
          {items.length ? <button type="button" onClick={clearFilters}>Clear filters</button> : onCreateAutomation && <button type="button" onClick={() => onCreateAutomation('comments')}>Set up comment replies</button>}
        </div>}
      </section>
      {filter === 'all' && !query.trim() && !loading && !error && storyDraft}
    </div>
    {showNewAutomation && <AutomationSelectionModal onClose={closeNewAutomation} onSelect={onCreateAutomation} />}
    {deleteTarget && onDelete && <DeleteAutomationDialog item={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={() => onDelete(deleteTarget)} />}
    {publishedName && onDismissPublished && <PublishSuccessDialog name={publishedName} onClose={onDismissPublished} />}
  </>
}
