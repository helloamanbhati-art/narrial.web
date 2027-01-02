import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Check, CircleCheck, Link, LoaderCircle, RefreshCw } from 'lucide-react'
import type { WebsiteConnection } from '../../backend/packages/contracts/src/sales'
import { getWebsiteStatus, type SalesApi } from './sales-api'
import { countLabel, WebsiteReview } from './WebsiteReview'

export function normalizeWebsite(value: string) {
  const address = value.trim()
  if (!address || /[\s\\]/.test(address)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`)
    if (url.protocol !== 'https:' || url.port || url.search || url.hash || url.username || url.password || !url.hostname.includes('.')) return null
    if (url.hostname.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part))) return null
    return url.href
  } catch {
    return null
  }
}


const steps = [
  ['checking','Check access','Verify the address and crawling rules'],
  ['reading','Read the store','Find product pages, images and policies'],
  ['analyzing','Check details','Compare offers and look for Instagram matches'],
  ['saving','Save for review','Store evidence in your workspace'],
]

function Progress({ stage, pages }: { stage: string; pages: number }) {
  const active = steps.findIndex(([id]) => id === stage)
  return <ol className="site-steps" aria-label="Website connection progress">
    {steps.map(([id,title,detail],index) => <li key={id} aria-current={active === index ? 'step' : undefined} className={active > index ? 'done' : ''}>
      <span>{active > index ? <Check /> : active === index ? <LoaderCircle /> : index + 1}</span>
      <div><strong>{title}</strong><small>{id === 'reading' && pages ? pages + (pages === 1 ? ' page read' : ' pages read') : detail}</small></div>
    </li>)}
  </ol>
}

type Action = 'connect' | 'approve' | 'disconnect'
type Status = WebsiteConnection | null
const message = (cause: unknown) => cause instanceof Error ? cause.message : 'Could not load website details.'

export function WebsiteConnectionCard({ api, owner, onCatalog }: { api?: SalesApi | null; owner: boolean; onCatalog: () => void }) {
  const [connection, setConnection] = useState<Status | 'unavailable'>()
  const site = connection === 'unavailable' ? undefined : connection
  const [address, setAddress] = useState('')
  const [action, setAction] = useState<Action>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const scanning = steps.some(([id]) => id === site?.stage)
  const polling = scanning || action === 'connect'
  const busy = !!action || scanning
  const loaded = connection !== undefined
  const previousScan = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!api || (loaded && !polling)) return
    const controller = new AbortController()
    let timer: number | undefined
    const load = async () => {
      try {
        const status = await getWebsiteStatus(api, controller.signal)
        if (controller.signal.aborted) return
        if (status === 'unavailable') {
          if (polling) throw new Error('Could not check the scan. Please retry.')
          setConnection(status)
        } else if (!action || (status && previousScan.current !== status.scanId && steps.some(([id]) => id === status.stage))) {
          setConnection(status)
          if (!loaded) setAddress(status?.url ?? '')
        }
        setError('')
      } catch (cause) {
        if (!controller.signal.aborted) setError(message(cause))
      }
      if (polling && !controller.signal.aborted) timer = window.setTimeout(load, 900)
    }
    if (polling) timer = window.setTimeout(load, 700)
    else void load()
    return () => { controller.abort(); window.clearTimeout(timer) }
  },[api,action,loaded,polling,revision])

  async function run(name: Action, payload: object = {}) {
    if (!api || busy || !loaded) return
    previousScan.current = site?.scanId
    setAction(name)
    setError('')
    try {
      const status = await api.post<Status>('website/' + name, { scanId: site?.scanId, ...payload })
      setConnection(status)
      setAddress(status?.url ?? '')
    } catch (cause) {
      setError(message(cause))
    } finally { setAction(undefined) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const url = normalizeWebsite(address)
    if (!url) {
      setError('Enter a public HTTPS address without parameters, such as https://yourstore.com.')
      input.current?.focus()
      return
    }
    void run('connect',{ url, authorized: true })
  }

  const approved = site?.approved
  const stale = approved && Date.now() - Date.parse(approved.observedAt) >= 86400000
  const reviewing = site?.stage === 'review'
  if (connection === 'unavailable') return <section className="dash-website" aria-label="Website knowledge">
    <div className="site-panel site-summary">
      <div><p>Website connections are temporarily unavailable. You can still import products from your store.</p></div>
      <button type="button" onClick={onCatalog}>Open catalog</button>
      <button type="button" onClick={() => setConnection(undefined)}>Retry</button>
    </div>
  </section>
  return <section className="dash-website" aria-label="Website knowledge">
    {owner && <form aria-label="Connect your website" onSubmit={submit} noValidate>
      <div className="dash-website-controls">
        <label><Link aria-hidden="true" />
          <input ref={input} type="url" aria-label="Website URL" placeholder="https://yourstore.com" required
            value={address} readOnly={busy || !!approved || !loaded} autoComplete="url" spellCheck={false}
            aria-describedby={error ? errorId : undefined} aria-invalid={!!error}
            onChange={event => { setAddress(event.target.value); setError('') }} /></label>
        <button type="submit" className="dash-primary" disabled={busy || !loaded}>
          {polling ? 'Scanning…' : approved || reviewing ? 'Scan again' : 'Connect website'}
          {approved || reviewing ? <RefreshCw aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
        </button>
      </div>
      {!approved && !polling && !reviewing && <p>By connecting, you confirm permission to read these public pages and analyze them with your configured AI provider.</p>}
    </form>}
    {!approved && <button type="button" className="site-catalog" onClick={onCatalog}>Open catalog</button>}
    {error && <p id={errorId} role="alert">{error} <button type="button" onClick={() => { setConnection(undefined); setRevision(n => n+1) }}>Reload</button></p>}
    {polling && <div role="status"><Progress stage={scanning && site ? site.stage : 'checking'} pages={scanning ? site?.pages ?? 0 : 0} /></div>}
    {!polling && site && <div className="site-panel">
      {site.error && <p role="alert">{site.error}</p>}
      {approved && <div className="site-summary">
        <CircleCheck aria-hidden="true" /><div><strong>{site.url}</strong>
        <p>{countLabel(approved.products,'product')} · {countLabel(approved.facts,'store detail')} approved · Scanned {new Date(approved.observedAt).toLocaleString()}</p></div>
        <button type="button" onClick={onCatalog}>Test replies &amp; map posts</button>
      </div>}
      {site.snapshot && <>
        <p role="status">{reviewing ? 'Ready for review' : 'Website connected'} · {countLabel(site.pages,'page')} read</p>
        <p>{stale && approved.products ? 'Product details expired. Scan again before answering price or stock questions.' : 'Product details expire after 24 hours. Policies expire after 7 days. Scan again when your store changes.'}</p>
        {reviewing ? <WebsiteReview key={site.scanId} snapshot={site.snapshot} busy={busy}
          onApprove={owner ? selection => void run('approve',selection) : undefined} />
          : <details><summary>View approved website details</summary><WebsiteReview snapshot={site.snapshot} busy={busy} /></details>}
      </>}
      {owner && <button type="button" className="site-disconnect" disabled={busy} onClick={() => {
        if (window.confirm('Disconnect this website? Its products, mappings and policies will stop being used for replies.')) void run('disconnect')
      }}>Disconnect website</button>}
    </div>}
  </section>
}
