import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ChevronDown,
  ContactRound,
  Filter,
  Image as ImageIcon,
  Link2,
  Mail,
  MessageCircle,
  MessagesSquare,
  Search,
} from 'lucide-react'
import type { InstagramContact } from '../../backend/packages/contracts/src/sales'
import type { InstagramMedia } from './AutomationEditor'
import { MessageHistory } from './MessageHistory'
import type { SalesApi } from './sales-api'
import { contactsCsv, filterContacts, prepareContacts, type Contact, type ContactFilter } from './contacts'

const filterOptions: readonly [ContactFilter, string][] = [
  ['all', 'All'],
  ['comments', 'Commented'],
  ['messages', 'Sent a DM'],
  ['new', 'New this week'],
]

const calendar = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' })
function lastInteraction(timestamp: string) {
  const minutes = Math.floor((Date.now() - Date.parse(timestamp)) / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`
  return calendar.format(new Date(timestamp))
}

type LoadPicture = (id: string, signal: AbortSignal) => Promise<string | null>

export function ContactAvatar({ username, picture }: { username: string | null; picture: string | null }) {
  const [failed, setFailed] = useState<string>()
  return <span className="contact-avatar" aria-hidden="true">
    {picture && picture !== failed
      ? <img src={picture} alt="" referrerPolicy="no-referrer" onError={() => setFailed(picture)} />
      : username?.[0]?.toUpperCase() || <ContactRound />}
  </span>
}

function ContactIdentity({ contact, loadPicture, onHistory }: {
  contact: Contact; loadPicture?: LoadPicture; onHistory?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [picture, setPicture] = useState<string | null>(null)
  const eligible = contact.directMessages > 0
  useEffect(() => {
    setPicture(null)
    if (!eligible || !loadPicture || !ref.current) return
    const controller = new AbortController()
    const load = () => {
      void loadPicture(contact.id, controller.signal).then(url => {
        if (!controller.signal.aborted) setPicture(url)
      }).catch(() => { /* The saved contact remains usable without a picture. */ })
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer?.disconnect()
      load()
    }, { rootMargin: '100px' })
    if (observer) observer.observe(ref.current)
    else load()
    return () => { observer?.disconnect(); controller.abort() }
  }, [contact.id, eligible, loadPicture])
  return <div className="contact-identity" ref={ref}>
    <ContactAvatar username={contact.username} picture={eligible && loadPicture ? picture : null} />
    <div className="contact-name">
      <strong title={contact.handle}>{contact.handle}</strong>
      {onHistory && <button type="button" className="contact-history-button" aria-haspopup="dialog"
        aria-label={`Message history for ${contact.username ? contact.handle : contact.instagramId}`} onClick={onHistory}>
        <MessagesSquare aria-hidden="true" />Message history
      </button>}
    </div>
  </div>
}

function ContactSource({ contact }: { contact: Contact }) {
  const Icon = contact.mediaId ? ImageIcon : contact.sourceKind === 'DM' ? Mail : MessageCircle
  const content = <>
    <span className="contact-preview"><Icon aria-hidden="true" />
      {contact.previewUrl && <img key={contact.previewUrl} src={contact.previewUrl} loading="lazy" referrerPolicy="no-referrer"
        alt="" onError={event => { event.currentTarget.hidden = true }} />}
    </span>
    <strong>{contact.source}</strong>
  </>
  return contact.permalink
    ? <a className="contact-source" href={contact.permalink} target="_blank" rel="noreferrer" title={contact.source}>{content}</a>
    : <div className="contact-source" title={contact.source}>{content}</div>
}

function downloadContacts(contacts: Contact[]) {
  const csv = contactsCsv(contacts)
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'narrial-contacts.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export function ContactsScreen({ items, media, error, canExport, onRetry, loadPicture, historyApi }: {
  loadPicture?: LoadPicture
  historyApi?: SalesApi
  items?: InstagramContact[]; media?: InstagramMedia[]; error?: string; canExport?: boolean; onRetry?: () => void
}) {
  const [filter, setFilter] = useState<ContactFilter>('all')
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selected, setSelected] = useState(new Set<string>())
  const [oldestFirst, setOldestFirst] = useState(false)
  const [historyId, setHistoryId] = useState<string>()
  const contacts = useMemo(() => prepareContacts(items ?? [], media), [items, media])
  const historyContact = historyId && contacts.find(contact => contact.id === historyId)
  const visibleContacts = useMemo(() => {
    const filtered = filterContacts(contacts, filter, query)
    return oldestFirst ? filtered.reverse() : filtered
  }, [contacts, filter, query, oldestFirst])
  const counts = useMemo(() => ({
    all: contacts.length,
    comments: contacts.filter(contact => contact.comments).length,
    messages: contacts.filter(contact => contact.directMessages).length,
    new: contacts.filter(contact => contact.newThisWeek).length,
  }), [contacts])
  const exportRows = selected.size ? visibleContacts.filter(contact => selected.has(contact.id)) : visibleContacts
  const allVisibleSelected = visibleContacts.length > 0 && visibleContacts.every(contact => selected.has(contact.id))

  function selectContacts(rows: Contact[], checked: boolean) {
    setSelected(current => {
      const next = new Set(current)
      for (const row of rows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }

  return <>
    <header className="dash-topbar contacts-topbar">
      <div><ContactRound aria-hidden="true" /><h1>Contacts</h1></div>
      <button className="contacts-download" type="button" disabled={!canExport || !exportRows.length || !!error}
        title={canExport ? 'Download selected or filtered contacts' : 'Only workspace owners can export contacts'}
        onClick={() => downloadContacts(exportRows)}><ArrowDownToLine />Download CSV <span>PRO</span></button>
    </header>

    <div className="contacts-page">
      <section className="contacts-toolbar" aria-label="Contact controls">
        <div className="contacts-tabs" role="group" aria-label="Filter contacts">
          {filterOptions.map(([value, label]) => <button type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} key={value}>{label} <span>{counts[value]}</span></button>)}
        </div>
        <div className="contacts-tools">
          <label className="contacts-search"><Search aria-hidden="true" /><span className="sr-only">Search contacts</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search contacts" /></label>
          <div className="contacts-filter-wrap">
            <button className="contacts-filter-button" type="button" aria-expanded={showFilters} onClick={() => setShowFilters(value => !value)}><Filter />Filter</button>
            {showFilters && <div className="contacts-filter-menu" role="menu">
              <strong>Show contacts</strong>
              {filterOptions.map(([value, label]) => <button type="button" role="menuitem" onClick={() => { setFilter(value); setShowFilters(false) }} key={value}><span>{label}</span><b>{counts[value]}</b></button>)}
            </div>}
          </div>
        </div>
      </section>

      {error ? <div className="contacts-empty" role="alert"><strong>Couldn’t load contacts</strong><p>{error}</p>
        {onRetry && <button type="button" onClick={onRetry}>Try again</button>}</div>
        : !items ? <div className="contacts-empty" role="status">Loading contacts…</div>
        : !contacts.length ? <div className="contacts-empty" role="status"><ContactRound /><strong>No contacts yet</strong>
          <p>People will appear here when you receive Instagram comments or direct messages.</p></div>
        : <section className="contacts-table" aria-label="Contacts">
        <div className="contacts-table-head">
          <span><input type="checkbox" aria-label="Select all visible contacts" checked={allVisibleSelected}
            onChange={event => selectContacts(visibleContacts, event.target.checked)} /><span className="contact-mobile-label">Select all</span></span>
          <span>Contact</span>
          <span>Came from</span>
          <button type="button" onClick={() => setOldestFirst(value => !value)} aria-label={oldestFirst ? 'Show newest first' : 'Show oldest first'}>
            Last interacted <ChevronDown className={oldestFirst ? 'is-reversed' : ''} /></button>
          <span>Automation</span>
          <span>Instagram ID</span>
          <span>Engagement</span>
        </div>

        {visibleContacts.map(contact => <article className="contact-row" key={contact.id}>
          <span className="contact-check"><input type="checkbox" aria-label={`Select ${contact.username ? contact.handle : contact.instagramId}`}
            checked={selected.has(contact.id)} onChange={event => selectContacts([contact], event.target.checked)} /></span>
          <ContactIdentity contact={contact} loadPicture={loadPicture}
            onHistory={historyApi ? () => setHistoryId(contact.id) : undefined} />
          <ContactSource contact={contact} />
          <div className="contact-last"><strong title={new Date(contact.lastSeenAt).toLocaleString()}>{lastInteraction(contact.lastSeenAt)}</strong>
            <small>Joined {calendar.format(new Date(contact.firstSeenAt))}</small></div>
          <span className="contact-muted" data-mobile-label="Automation" title={contact.automationName ?? undefined}>{contact.automationName || '—'}</span>
          <span className="contact-muted" data-mobile-label="Instagram ID" title={contact.instagramId}>{contact.instagramId}</span>
          <div className="contact-engagement">
            <span title="Comments"><MessageCircle /><span className="sr-only">Comments </span>{contact.comments}</span>
            <span title="Direct messages"><Mail /><span className="sr-only">Direct messages </span>{contact.directMessages}</span>
            <span title="Link opens"><Link2 /><span className="sr-only">Link opens </span>{contact.linkOpens}</span>
          </div>
        </article>)}

        {!visibleContacts.length && <div className="contacts-empty" role="status"><ContactRound /><strong>No matching contacts</strong><p>Try another search or contact filter.</p><button type="button" onClick={() => { setFilter('all'); setQuery('') }}>Clear filters</button></div>}
      </section>}
    </div>
    {historyApi && historyContact && <MessageHistory key={historyContact.id} api={historyApi}
      contact={historyContact} onClose={() => setHistoryId(undefined)} />}
  </>
}
