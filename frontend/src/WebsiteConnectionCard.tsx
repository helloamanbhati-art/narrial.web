import { useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Link, Trash2 } from 'lucide-react'

export function normalizeWebsite(value: string) {
  const address = value.trim()
  if (!address || /[\s\\]/.test(address)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`)
    if (url.username || url.password || !url.hostname.includes('.')) return null
    if (url.hostname.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part))) return null
    return url.href
  } catch {
    return null
  }
}

export function WebsiteConnectionCard({ workspaceId }: { workspaceId: string }) {
  const storageKey = `narrial:website-draft:${workspaceId}`
  const [address, setAddress] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      return window.sessionStorage.getItem(storageKey) ?? ''
    } catch {
      return ''
    }
  })
  const [saved, setSaved] = useState(!!address)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saved) return
    const url = normalizeWebsite(address)
    if (url === null) {
      setError('Enter a valid website address, such as https://yourstore.com.')
      input.current?.focus()
      return
    }
    saveDraft(url)
  }

  function saveDraft(url: string) {
    try {
      if (url) window.sessionStorage.setItem(storageKey, url)
      else window.sessionStorage.removeItem(storageKey)
    } catch {
      setError('Allow browser storage to manage website drafts in this tab.')
      return
    }
    setAddress(url)
    setSaved(!!url)
    setError('')
    input.current?.focus()
  }

  return <form className="dash-website" aria-label="Connect your website" onSubmit={submit} noValidate>
    <div className="dash-website-controls">
      <label>
        <Link aria-hidden="true" />
        <input ref={input} type="url" aria-label="Website URL" placeholder="https://yourstore.com"
          value={address} readOnly={saved} required={!saved} autoComplete="url" spellCheck={false}
          aria-describedby={error ? errorId : undefined} aria-invalid={!!error}
          onChange={event => { setAddress(event.target.value); setError('') }} />
      </label>
      {saved
        ? <button key="remove" type="button" className="is-draft" onClick={() => saveDraft('')}>Remove draft <Trash2 aria-hidden="true" /></button>
        : <button key="connect" type="submit" className="dash-primary">Connect website <ArrowRight aria-hidden="true" /></button>}
    </div>
    {error && <p id={errorId} role="alert">{error}</p>}
  </form>
}
