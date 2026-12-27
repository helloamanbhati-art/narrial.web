import { useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronsUpDown,
  ContactRound,
  Filter,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Search,
} from 'lucide-react'
import reelTile from './assets/reel-tile.png'

type ContactFilter = 'all' | 'email' | 'phone' | 'new'

type Contact = {
  id: string
  handle: string
  initial: string
  email?: string
  phone?: string
  source: string
  sourceImage: string
  lastInteracted: string
  joined: string
  newThisWeek: boolean
  messages: number
  links: number
}

const contacts: Contact[] = [{
  id: 'aman-bhati',
  handle: '@aman.bhati__',
  initial: 'A',
  source: 'Untitled 04.12.26',
  sourceImage: reelTile,
  lastInteracted: '22 days ago',
  joined: 'Joined 4 Dec 2026',
  newThisWeek: false,
  messages: 1,
  links: 0,
}]

const filterOptions: readonly [ContactFilter, string][] = [
  ['all', 'All'],
  ['email', 'Has email'],
  ['phone', 'Has phone'],
  ['new', 'New this week'],
]

export function filterContacts(items: Contact[], filter: ContactFilter, query: string) {
  const normalized = query.trim().toLowerCase()
  return items.filter(contact => {
    const matchesFilter = filter === 'all'
      || (filter === 'email' && Boolean(contact.email))
      || (filter === 'phone' && Boolean(contact.phone))
      || (filter === 'new' && contact.newThisWeek)
    return matchesFilter && (!normalized || `${contact.handle} ${contact.source} ${contact.email ?? ''} ${contact.phone ?? ''}`.toLowerCase().includes(normalized))
  })
}

function downloadContacts() {
  const heading = ['Contact', 'Email', 'Phone', 'Came from', 'Last interacted', 'Joined']
  const rows = contacts.map(contact => [contact.handle, contact.email ?? '', contact.phone ?? '', contact.source, contact.lastInteracted, contact.joined])
  const csv = [heading, ...rows].map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'narrial-contacts.csv'
  link.click()
  URL.revokeObjectURL(url)
}

export function ContactsScreen() {
  const [filter, setFilter] = useState<ContactFilter>('all')
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const visibleContacts = useMemo(() => filterContacts(contacts, filter, query), [filter, query])
  const counts = useMemo(() => ({
    all: contacts.length,
    email: contacts.filter(contact => contact.email).length,
    phone: contacts.filter(contact => contact.phone).length,
    new: contacts.filter(contact => contact.newThisWeek).length,
  }), [])
  const allVisibleSelected = visibleContacts.length > 0 && visibleContacts.every(contact => selected.includes(contact.id))

  function toggleAll() {
    setSelected(current => allVisibleSelected
      ? current.filter(id => !visibleContacts.some(contact => contact.id === id))
      : [...new Set([...current, ...visibleContacts.map(contact => contact.id)])])
  }

  return <>
    <header className="dash-topbar contacts-topbar">
      <div><ContactRound aria-hidden="true" /><h1>Contacts</h1></div>
      <button className="contacts-download" type="button" onClick={downloadContacts}><ArrowDownToLine />Download CSV <span>PRO</span></button>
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

      <section className="contacts-table" aria-label="Contacts">
        <div className="contacts-table-head" role="row">
          <span><input type="checkbox" aria-label="Select all visible contacts" checked={allVisibleSelected} onChange={toggleAll} /></span>
          <span>Contact <ChevronsUpDown aria-hidden="true" /></span>
          <span>Came from</span>
          <button type="button">Last interacted <ChevronDown /></button>
          <span>Contact details</span>
          <span>Engagement</span>
          <span>Tags</span>
          <span />
        </div>

        {visibleContacts.map(contact => <article className="contact-row" key={contact.id}>
          <span className="contact-check"><input type="checkbox" aria-label={`Select ${contact.handle}`} checked={selected.includes(contact.id)} onChange={() => setSelected(current => current.includes(contact.id) ? current.filter(id => id !== contact.id) : [...current, contact.id])} /></span>
          <div className="contact-identity"><span className="contact-avatar">{contact.initial}</span><strong>{contact.handle}</strong></div>
          <div className="contact-source"><img src={contact.sourceImage} alt="" /><strong>{contact.source}</strong></div>
          <div className="contact-last"><strong>{contact.lastInteracted}</strong><small>{contact.joined}</small></div>
          <span className="contact-muted">Not collected yet</span>
          <div className="contact-engagement"><span><MessageCircle />{contact.messages}</span><span><Link2 />{contact.links}</span></div>
          <span className="contact-muted">—</span>
          <button className="contact-more" type="button" aria-label={`More options for ${contact.handle}`}><MoreHorizontal /></button>
        </article>)}

        {!visibleContacts.length && <div className="contacts-empty" role="status"><ContactRound /><strong>No matching contacts</strong><p>Try another search or contact filter.</p><button type="button" onClick={() => { setFilter('all'); setQuery('') }}>Clear filters</button></div>}
      </section>
    </div>
  </>
}
