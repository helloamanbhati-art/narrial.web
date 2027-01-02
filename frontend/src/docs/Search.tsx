import { ArrowRight, Search, X } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent, type RefObject } from 'react'
import { searchGuides, supportUrl } from './library'

export function SearchButton({ onClick, large = false }: { onClick: () => void; large?: boolean }) {
  const [mac, setMac] = useState(false)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform)), [])
  return <button className={large ? 'search-trigger hero-search' : 'search-trigger bar-search'}
    onClick={onClick} aria-haspopup="dialog" aria-label="Search documentation" aria-keyshortcuts="Control+k Meta+k">
    <Search aria-hidden="true" /><span>{large ? 'Search the help center…' : 'Search docs…'}</span>
    <kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>
  </button>
}

export function SearchDialog({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const [query, setQuery] = useState('')
  const results = searchGuides(query)

  function navigate(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing || !results.length) return
    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>('.result'))
    const current = links.findIndex(item => item === event.target)
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) links[0]?.click()
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = current + (event.key === 'ArrowDown' ? 1 : -1)
      if (next < 0 || next === links.length) event.currentTarget.querySelector('input')?.focus()
      else links[next].focus()
    }
  }

  return <dialog className="search-dialog" ref={dialog} aria-label="Search documentation"
    onKeyDown={navigate} onClose={() => setQuery('')} onClick={e => {
      if (e.target === e.currentTarget) dialog.current?.close()
    }}>
    <div>
      <div className="search-input">
        <Search aria-hidden="true" />
        <input autoFocus type="search" aria-label="Search guides" placeholder="Search guides and articles…"
          value={query} onChange={event => setQuery(event.target.value)} />
        <button className="icon-action" aria-label="Close search" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <p className="eyebrow" role="status">{query.trim() ? results.length + (results.length === 1 ? ' result' : ' results') : 'Popular guides'}</p>
      <div className="results">
        {results.map(({ topic, guide, href }) => <a className="result" key={href} href={href}>
          <topic.icon aria-hidden="true" /><span>{guide.title}<small>{topic.title}</small></span><ArrowRight aria-hidden="true" />
        </a>)}
        {!results.length && <p>Try a shorter search like “keywords” or “Instagram”, or <a href={supportUrl}>contact support</a>.</p>}
      </div>
    </div>
  </dialog>
}
