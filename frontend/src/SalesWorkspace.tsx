import { lazy, Suspense, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { InstagramContact, PublishedAutomation, BusinessSettings, CatalogInput, CatalogProduct, PolicyKind, SalesDecision, Variant } from '../../backend/packages/contracts/src/sales'
import type { InstagramConnection, Workspace } from './instagram-connection'
import { salesApi, type SalesApi } from './sales-api'
import { useSalesRead } from './use-sales-read'
import { AutomationsScreen } from './AutomationsScreen'
import { useAutomationCovers } from './AutomationCover'
import { StoryDraftRow } from './StoryDraftRow'
import { ContactsScreen } from './ContactsScreen'
import { readPublishPopup } from './publish-popup'
import type { InstagramMedia } from './AutomationEditor'
import type { InstagramMessage as Message, SavedMediaAutomation } from '../../backend/packages/contracts/src/sales'
import type { AutomationOptionId } from './AutomationSelectionModal'
import './sales.css'

const AutomationEditor = lazy(async () => ({ default: (await import('./AutomationEditor')).AutomationEditor }))
const ChatAutomationEditor = lazy(async () => ({ default: (await import('./ChatAutomationEditor')).ChatAutomationEditor }))
const loadingEditor = <p role="status">Loading editor...</p>

type Readiness = { ready: boolean; enabled: boolean; missing: string[]; aiConfigured: boolean }
type WebsitePreview = { website: string; observedAt: string; products: CatalogInput[]; warnings: string[]; existingSkus?: string[] }

type SalesPage = 'catalog' | 'inbox' | 'automations' | 'automation-editor' | 'story-editor' | 'chat-editor'
type MerchantKnowledge = { business: BusinessSettings; policies: { kind: PolicyKind; text: string }[] }
type Media = { id: string; caption: string | null; permalink: string | null; products: string[] }
type Thread = { id: string; customer: string | null; product: string | null; state: string; paused: boolean }
type Detail = Thread & { messages: Message[]; evidence: { id: string; name: string; sku: string; verified_at: string | null; facts: CatalogInput }[] }
const policies: PolicyKind[] = ['shipping', 'delivery', 'return', 'exchange', 'payment', 'faq']
const empty: CatalogInput = { sku: '', name: '', description: '', category: 'footwear', currency: 'INR', price: null,
  availability: 'unknown', url: '', source: '', images: [], variants: [], attributes: {} }
const blankVariant: Variant = { sku: '', size: '', color: '', shade: '', price: null, availability: 'unknown', url: null }

function Read<T>({ result, children }: { result: { data?: T; error: string }; children: (data: T) => ReactNode }) {
  if (result.error) return <p role="alert">{result.error}</p>
  if (result.data === undefined) return <p role="status">Loading…</p>
  return children(result.data)
}

type Write = (path: string, body: unknown, refresh?: boolean, onSuccess?: (result: unknown) => void) => Promise<boolean>

function EditMediaAutomation({ id, ...props }: React.ComponentProps<typeof AutomationEditor> & { id: string }) {
  const resource = props.type === 'STORY_REPLY' ? 'story-automations' : 'comment-automations'
  const result = useSalesRead<SavedMediaAutomation>(props.api, `${resource}/${encodeURIComponent(id)}`, 0)
  return <Read result={result}>{publication => <AutomationEditor {...props} publication={publication} />}</Read>
}

export function SalesWorkspace({ page, workspace, editId, connection = null, connectionLoading = false, getToken,
  onPageChange = () => {}, onCreateAutomation }: {
  page: SalesPage
  workspace: Workspace
  connection?: InstagramConnection | null
  connectionLoading?: boolean
  getToken: () => Promise<string | null>
  editId?: string
  onPageChange?: (page: SalesPage, editId?: string) => void
  onCreateAutomation?: (type: AutomationOptionId) => void
}) {
  const api = useMemo(() => salesApi(workspace, getToken), [workspace, getToken])
  const [revision, reload] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [publishedName, setPublishedName] = useState<string | null>(null)
  const showPublished = (name: string) => setPublishedName(readPublishPopup() ? name : null)
  const owner = workspace.role === 'OWNER'
  const operator = workspace.role !== 'VIEWER'
  const write: Write = async (path, body, refresh = true, onSuccess) => {
    if (busy) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = await api.post(path, body)
      onSuccess?.(result)
      setMessage('Saved.')
      if (refresh) reload(value => value + 1)
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save changes.')
      return false
    } finally { setBusy(false) }
  }
  if (page === 'chat-editor') {
    return <Suspense fallback={loadingEditor}><ChatAutomationEditor key={editId} editId={editId} workspace={workspace} connection={connection} api={api}
      onPublished={name => { showPublished(name); onPageChange('automations') }} onBack={() => onPageChange('automations')} /></Suspense>
  }
  if (page === 'automation-editor' || page === 'story-editor') {
    const type = page === 'story-editor' ? 'STORY_REPLY' : 'COMMENT_TO_DM'
    const props = { workspace, connection, connectionLoading, api, onBack: () => onPageChange('automations'),
      onPublished: (name: string) => { showPublished(name); onPageChange('automations') } }
    return <Suspense fallback={loadingEditor}>
      {editId ? <EditMediaAutomation type={type} key={editId} id={editId} {...props} />
        : <AutomationEditor key={page} {...props} type={type} />}
    </Suspense>
  }

  if (page === 'automations') return <AutomationDashboard api={api} revision={revision} write={write} owner={owner} accountId={connection?.state === 'ACTIVE' && !connection.requiresReauthorization ? connection.externalAccountId : null}
    storyDraft={owner && connection?.state === 'ACTIVE' && !connection.requiresReauthorization &&
      <StoryDraftRow workspaceId={workspace.id} api={api} accountId={connection.externalAccountId} onEdit={() => onPageChange('story-editor')} />}
    saving={busy} saveError={error} onRetry={() => reload(value => value + 1)} publishedName={publishedName}
    onDismissPublished={() => setPublishedName(null)} onPublished={showPublished}
    onEdit={item => onPageChange(item.type === 'STORY_REPLY' ? 'story-editor' : item.type === 'COMMENT_TO_DM' ? 'automation-editor' : 'chat-editor', item.id)}
    onCreateAutomation={onCreateAutomation ?? (type => {
      if (type === 'comments') onPageChange('automation-editor')
      if (type === 'stories') onPageChange('story-editor')
      if (type === 'messages') onPageChange('chat-editor')
    })} />

  if (page === 'inbox') return <ContactsDashboard api={api} revision={revision} owner={owner}
    connected={connection?.state === 'ACTIVE' && !connection.requiresReauthorization}
    onRetry={() => reload(value => value + 1)} />

  return <section className="sales-panel" aria-label="Instagram sales assistant" aria-busy={busy}>
    <div className="sales-heading"><h1>{({ home: 'Sales overview', catalog: 'Catalog & knowledge', inbox: 'Instagram inbox', automations: 'Sales automation', stats: 'Sales activity' })[page]}</h1>
      <button type="button" onClick={() => reload(value => value + 1)}>Refresh</button></div>
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    <fieldset disabled={busy} className="sales-controls">
      {page === 'catalog' && <Catalog key={workspace.id} api={api} revision={revision} write={write} owner={owner} operator={operator} />}
    </fieldset>
  </section>
}

// Limit profile reads independently of the contacts list and its periodic refresh.
function contactPictureLoader(api: SalesApi) {
  const waiting: Array<() => void> = []
  let active = 0
  return async (id: string, signal: AbortSignal) => {
    if (active >= 3) await new Promise<void>(resolve => waiting.push(resolve))
    else active++
    try {
      if (signal.aborted) return null
      const { profilePictureUrl } = await api.get<{ profilePictureUrl: string | null }>(
        'contacts/' + encodeURIComponent(id) + '/picture', signal)
      return profilePictureUrl
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }
}

function ContactsDashboard({ api, revision, owner, connected, onRetry }: {
  api: SalesApi; revision: number; owner: boolean; connected: boolean; onRetry: () => void
}) {
  const loadPicture = useMemo(() => connected ? contactPictureLoader(api) : undefined, [api, connected])
  const contacts = useSalesRead<InstagramContact[]>(api, 'contacts', revision, true)
  // Instagram previews are optional. Keep saved contacts usable during a provider outage.
  const needsMedia = connected && contacts.data?.some(contact => contact.mediaId)
  const media = useSalesRead<InstagramMedia[]>(api, needsMedia ? 'media' : null, revision)
  return <ContactsScreen loadPicture={loadPicture} items={contacts.data} error={contacts.error} media={media.data}
    canExport={owner} historyApi={owner ? api : undefined} onRetry={onRetry} />
}

function AutomationDashboard({ api, revision, write, owner, accountId, storyDraft, saving, saveError, onRetry, onCreateAutomation, onEdit,
  publishedName, onPublished, onDismissPublished }: {
  api: SalesApi; revision: number; write: Write; owner: boolean; saving: boolean; saveError: string; onRetry: () => void
  accountId: string | null; storyDraft?: ReactNode
  onCreateAutomation: (type: AutomationOptionId) => void; onEdit: (item: PublishedAutomation) => void
  publishedName: string | null; onPublished: (name: string) => void; onDismissPublished: () => void
}) {
  const { data, error } = useSalesRead<PublishedAutomation[]>(api, 'automations?range=7d', revision, true)
  const media = useAutomationCovers(api, accountId, data)
  function automationPath(item: PublishedAutomation) {
    const resource = item.type === 'STORY_REPLY' ? 'story-automations' : item.type === 'COMMENT_TO_DM' ? 'comment-automations' : 'chat-automations'
    return `${resource}/${encodeURIComponent(item.id)}`
  }
  async function toggleAutomation(item: PublishedAutomation) {
    const resume = item.status === 'paused'
    const saved = await write(`${automationPath(item)}/${resume ? 'resume' : 'pause'}`, {})
    if (saved && resume) onPublished(item.name)
  }

  return <AutomationsScreen items={data} media={media} storyDraft={storyDraft} loading={!data && !error} error={error} onRetry={onRetry}
    saving={saving} saveError={saveError} publishedName={publishedName} onDismissPublished={onDismissPublished}
    onEdit={owner ? onEdit : undefined} onToggle={owner ? toggleAutomation : undefined}
    onDelete={owner ? item => write(`${automationPath(item)}/delete`, { confirmed: true }) : undefined}
    onCreateAutomation={owner ? onCreateAutomation : undefined} />
}

function Availability({ value, onChange }: { value: CatalogInput['availability']; onChange: (value: CatalogInput['availability']) => void }) {
  return <select value={value} onChange={event => onChange(event.target.value as CatalogInput['availability'])}>
    <option value="unknown">Unknown</option><option value="in_stock">In stock</option><option value="out_of_stock">Out of stock</option>
  </select>
}

function ProductForm({ initial, onSave, onCancel }: {
  initial?: CatalogProduct; onSave: (value: unknown) => Promise<boolean>; onCancel: () => void
}) {
  const [item, setItem] = useState<CatalogInput>(initial ?? empty)
  const [verified, setVerified] = useState(false)
  const [attributes, setAttributes] = useState(Object.entries(item.attributes).map(([key, value]) => key + '=' + value).join('\n'))
  const edit = <K extends keyof CatalogInput,>(key: K, value: CatalogInput[K]) => setItem(prior => ({ ...prior, [key]: value }))
  function submit(event: FormEvent) {
    event.preventDefault()
    void onSave({ ...item, version: initial?.version, verified, attributes: Object.fromEntries(attributes.split('\n').filter(line => line.includes('='))
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])) })
  }
  return <form onSubmit={submit} className="sales-form">
    <h2>{initial ? 'Edit product' : 'Add product'}</h2>
    <div className="sales-grid">
      <label>SKU<input required value={item.sku} onChange={event => edit('sku', event.target.value)} /></label>
      <label>Name<input required value={item.name} onChange={event => edit('name', event.target.value)} /></label>
      <label>Category<select value={item.category} onChange={event => edit('category', event.target.value)}>
        {[...new Set(['clothing', 'footwear', 'jewellery', 'bags/accessories', 'beauty', 'other', item.category])].map(category => <option key={category}>{category}</option>)}
      </select></label>
      <label>Currency<input required maxLength={3} value={item.currency} onChange={event => edit('currency', event.target.value)} /></label>
      <label>Price<input type="number" min="0" step="0.001" value={item.price ?? ''} onChange={event => edit('price', event.target.value === '' ? null : Number(event.target.value))} /></label>
      <label>Availability<Availability value={item.availability} onChange={value => edit('availability', value)} /></label>
      <label>Purchase URL<input required type="url" value={item.url} onChange={event => edit('url', event.target.value)} /></label>
      <label>Source<input required value={item.source} placeholder="Merchant inventory or store listing" onChange={event => edit('source', event.target.value)} /></label>
      <label>Description<textarea value={item.description} onChange={event => edit('description', event.target.value)} /></label>
      <label>Attributes (one key=value per line)<textarea value={attributes} onChange={event => setAttributes(event.target.value)} placeholder={'fabric=cotton\nfit=relaxed'} /></label>
      <label>Image URLs (one per line)<textarea value={item.images.join('\n')} onChange={event => edit('images', event.target.value.split('\n'))}
        onBlur={() => edit('images', item.images.map(value => value.trim()).filter(Boolean))} /></label>
    </div>
    {item.variants.map((variant, index) => {
      const update = <K extends keyof Variant,>(key: K, value: Variant[K]) =>
        edit('variants', item.variants.map((row, position) => position === index ? { ...row, [key]: value } : row))
      return <fieldset className="sales-grid" key={index}><legend>Variant {index + 1}</legend>
        <label>Variant SKU<input required value={variant.sku} onChange={event => update('sku', event.target.value)} /></label>
        {(['size', 'color', 'shade'] as const).map(key => <label key={key}>{key}<input value={variant[key]} onChange={event => update(key, event.target.value)} /></label>)}
        <label>Price override<input type="number" min="0" step="0.001" value={variant.price ?? ''} onChange={event => update('price', event.target.value === '' ? null : Number(event.target.value))} /></label>
        <label>Variant URL<input type="url" value={variant.url ?? ''} onChange={event => update('url', event.target.value || null)} /></label>
        <label>Variant availability<Availability value={variant.availability} onChange={value => update('availability', value)} /></label>
        <button type="button" onClick={() => edit('variants', item.variants.filter((_, position) => position !== index))}>Remove variant</button>
      </fieldset>
    })}
    <button type="button" disabled={item.variants.length >= 40} onClick={() => edit('variants', [...item.variants, { ...blankVariant }])}>Add variant</button>
    <label className="sales-check"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} /> I verified these facts and purchase URLs against the source.</label>
    <div className="sales-actions"><button type="submit">Save product</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>
}

function WebsiteImport({ api, write }: { api: SalesApi; write: Write }) {
  const [url, setUrl] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [preview, setPreview] = useState<WebsitePreview | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  return <section className="sales-card sales-form" aria-label="Connect website">
    <h2>Import products from your website</h2>
    <p>Paste your store or product page to preview public product information. Live stock and variants require a verified source.</p>
    <form className="sales-form" onSubmit={event => {
      event.preventDefault()
      if (busy || !authorized) return
      setBusy(true); setError(''); setSuccess(''); setPreview(null); setSelected([])
      void api.post<WebsitePreview>('catalog/website-preview', { url: url.trim(), authorized }).then(result => {
        setPreview(result); setSelected(result.products.filter(item => !result.existingSkus?.includes(item.sku)).map(item => item.sku))
      }).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not preview this website.')).finally(() => setBusy(false))
    }}>
      <label>Website URL<input type="url" required value={url} placeholder="https://yourstore.com" disabled={busy}
        onChange={event => { setUrl(event.target.value); setPreview(null); setSelected([]); setSuccess(''); setError('') }} /></label>
      <label className="sales-check"><input type="checkbox" checked={authorized} disabled={busy}
        onChange={event => { setAuthorized(event.target.checked); if (!event.target.checked) { setPreview(null); setSelected([]) } }} /> I own or am authorized to import this store’s public product information.</label>
      <button type="submit" disabled={busy || !authorized || !url.trim()}>{busy ? 'Checking website…' : 'Preview products'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {success && <p role="status">{success}</p>}
    {preview && <div className="sales-form">
      <p>{preview.products.length} products found on {preview.website} · {formatDate(preview.observedAt)}</p>
      {preview.warnings.map(warning => <p key={warning}>{warning}</p>)}
      {preview.products.map(item => <label className="sales-check" key={item.sku}>
        <input type="checkbox" disabled={busy || preview.existingSkus?.includes(item.sku)} checked={selected.includes(item.sku)} onChange={event => setSelected(current =>
          event.target.checked ? [...current, item.sku] : current.filter(sku => sku !== item.sku))} />
        {item.name} · {item.price === null ? 'Price unknown' : `${item.currency} ${item.price}`} · Stock unverified{preview.existingSkus?.includes(item.sku) ? ' · Already in catalog; review the saved product' : ''}
      </label>)}
      {preview.products.length > 0 && <button type="button" disabled={busy || !selected.length} onClick={() => {
        setBusy(true); setError(''); setSuccess('')
        const records = preview.products.filter(item => selected.includes(item.sku)).map(item => ({ ...item, verified: false }))
        void write('catalog/import', records).then(ok => { if (ok) {
          setSuccess(`${records.length} products imported as unverified. Open each product to confirm its facts before allowing AI replies.`)
          setPreview(null); setSelected([])
        } }).finally(() => setBusy(false))
      }}>Import {selected.length} selected products for review</button>}
    </div>}
  </section>
}

function Catalog({ api, revision, write, owner, operator }: { api: SalesApi; revision: number; write: Write; owner: boolean; operator: boolean }) {
  const [search, setSearch] = useState('')
  const [archived, showArchived] = useState(false)
  const [offset, setOffset] = useState(0)
  const [editing, setEditing] = useState<CatalogProduct | 'new' | null>(null)
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState('')
  const [feedUrl, setFeedUrl] = useState('')
  const [feedAuthorized, setFeedAuthorized] = useState(false)
  const [feedResult, setFeedResult] = useState<{imported:number;updated:number;skipped:number;invalidated:number;updatedAt:string} | null>(null)
  const result = useSalesRead<CatalogProduct[]>(api, `catalog?q=${encodeURIComponent(search)}&offset=${offset}&archived=${archived}`, revision)
  const active = useSalesRead<CatalogProduct[]>(api, `catalog?q=${encodeURIComponent(search)}&offset=${offset}`, revision)
  const knowledge = useSalesRead<MerchantKnowledge>(api, 'knowledge', revision)
  return <>
    <div className="sales-actions"><label>Search catalog<input value={search} onChange={event => { setSearch(event.target.value); setOffset(0) }} /></label>
      <label className="sales-check"><input type="checkbox" checked={archived} onChange={event => { showArchived(event.target.checked); setOffset(0) }} /> Include archived</label>
      {owner && <button type="button" onClick={() => setEditing('new')}>Add product</button>}</div>
    {editing && <ProductForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing}
      onSave={async value => { const ok = await write(editing === 'new' ? 'catalog' : `catalog/${editing.id}`, value); if (ok) setEditing(null); return ok }}
      onCancel={() => setEditing(null)} />}
    <Read result={result}>{items => <>
      {!items.length && <p>No products found.</p>}
      {items.map(item => <article className="sales-card" key={item.id}><h2>{item.name}</h2>
        <p>{item.sku} · {item.category} · {item.price === null ? 'Price unknown' : `${item.currency} ${item.price}`} · {label(item.availability)}</p>
        <p>{item.source} · {item.archived_at ? 'Archived' : item.verified_at ? `${Date.now() - +new Date(item.verified_at) >= (/^(FEED|SITE)-/.test(item.sku) ? 86400000 : 604800000) ? 'Stale since verification on' : 'Verified'} ${formatDate(item.verified_at)}` : 'Unverified'}</p>
        {owner && !item.archived_at && <div className="sales-actions">{!/^(FEED|SITE)-/.test(item.sku) && <button onClick={() => setEditing(item)}>Edit</button>}
          <button onClick={() => { if (window.confirm(`Archive ${item.name}?`)) void write(`catalog/${item.id}/archive`, {}) }}>Archive</button></div>}
      </article>)}
      <Pagination offset={offset} count={items.length} setOffset={setOffset} />
    </>}</Read>
    {owner && <WebsiteImport api={api} write={write} />}
    {owner && <section className="sales-card sales-form"><h2>Sync a merchant product feed</h2>
      <p>For stores with an authorized JSON catalog feed. Sync current prices and variants into your workspace; facts expire 24 hours after the feed's update time. Sync again whenever inventory changes. This is not automatic Shopify or WooCommerce synchronization.</p>
      <details><summary>Required feed format</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify({complete:true,updatedAt:new Date().toISOString(),products:[{...empty,sku:'SHIRT-01',name:'Checked shirt',category:'clothing',price:999,url:'https://yourstore.com/products/shirt',availability:'in_stock',source:undefined}]}, null, 2)}</pre></details>
      <form className="sales-form" onSubmit={event => {
        event.preventDefault()
        if (feedAuthorized && window.confirm('Sync this complete merchant feed? Products absent from it will become unverified.')) {
          setFeedResult(null)
          void write('catalog/feed-sync', {url:feedUrl.trim(),authorized:true}, true, result => setFeedResult(result as NonNullable<typeof feedResult>))
        }
      }}>
        <label>JSON feed URL<input type="url" required placeholder="https://yourstore.com/catalog.json" value={feedUrl} onChange={event => {setFeedUrl(event.target.value);setFeedAuthorized(false);setFeedResult(null)}} /></label>
        <label className="sales-check"><input type="checkbox" checked={feedAuthorized} onChange={event => setFeedAuthorized(event.target.checked)} /> I authorize this complete, current catalog as a source for customer replies.</label>
        <button type="submit" disabled={!feedAuthorized || !feedUrl.trim()}>Sync product feed</button>
        {feedResult && <p role="status">{feedResult.imported} imported · {feedResult.updated} updated · {feedResult.skipped} unchanged or archived · {feedResult.invalidated} no longer verified. Feed updated {formatDate(feedResult.updatedAt)}.</p>}
      </form></section>}
    {owner && <details className="sales-card"><summary>Import verified product data</summary>
      <form className="sales-form" onSubmit={event => {
        event.preventDefault()
        setImportError('')
        let rows: unknown
        try { rows = JSON.parse(importText) } catch { setImportError('Enter a JSON array of product records.'); return }
        void write('catalog/import', rows).then(ok => { if (ok) setImportText('') })
      }}>
        <p>Paste up to 50 merchant-supplied products as JSON. Set verified to true only after checking the facts against their source.</p>
        <label>Product records<textarea required rows={7} value={importText} onChange={event => setImportText(event.target.value)}
          placeholder={JSON.stringify([{ ...empty, verified: false }], null, 2)} /></label>
        {importError && <p role="alert">{importError}</p>}<button type="submit">Import products</button>
      </form></details>}
    {operator && <Automation api={api} revision={revision} owner={owner} operator={operator} write={write} reviewRequired={knowledge.data?.business.approvalRequired ?? true} />}
    <Read result={knowledge}>{value => <Knowledge initial={value} write={write} owner={owner} />}</Read>
    <Read result={active}>{products => <Mapping api={api} revision={revision} products={products} write={write} owner={owner} />}</Read>
  </>
}

function Knowledge({ initial, write, owner }: { initial: MerchantKnowledge; write: Write; owner: boolean }) {
  const [business, setBusiness] = useState(initial.business)
  const [facts, setFacts] = useState<Record<string, string>>(Object.fromEntries(initial.policies.map(item => [item.kind, item.text])))
  return <form className="sales-form sales-card" onSubmit={event => { event.preventDefault(); void write('knowledge', { business, policies: facts }) }}>
    <h2>Approved business knowledge</h2>
    <fieldset disabled={!owner} className="sales-grid">
      <label>Reply language<select value={business.language} onChange={event => setBusiness({ ...business, language: event.target.value as BusinessSettings['language'] })}>
        <option value="match">Match customer</option><option value="en">English</option><option value="hi">Hindi</option><option value="hinglish">Hinglish</option>
      </select></label>
      <label>Tone<input value={business.tone} onChange={event => setBusiness({ ...business, tone: event.target.value })} /></label>
      <label>Sales preferences<textarea value={business.preferences} onChange={event => setBusiness({ ...business, preferences: event.target.value })} /></label>
      <label>Handoff instructions<textarea value={business.handoff} onChange={event => setBusiness({ ...business, handoff: event.target.value })} /></label>
      {policies.map(kind => <label key={kind}>{label(kind)}{kind === 'faq' && ' (question on first line)'}
        <textarea value={facts[kind] ?? ''} onChange={event => setFacts({ ...facts, [kind]: event.target.value })} />
      </label>)}
      <label className="sales-check"><input type="checkbox" checked={business.approvalRequired}
        onChange={event => setBusiness({ ...business, approvalRequired: event.target.checked })} /> Review each reply before sending</label>
    </fieldset>
    {owner && <button type="submit">Save approved knowledge</button>}
  </form>
}

function Mapping({ api, revision, products, write, owner }: { api: SalesApi; revision: number; products: CatalogProduct[]; write: Write; owner: boolean }) {
  const result = useSalesRead<Media[]>(api, 'media', revision)
  const [media, setMedia] = useState('')
  const [ids, setIds] = useState<string[]>([])
  return <section className="sales-card sales-form"><h2>Reel and post mappings</h2>
    <Read result={result}>{items => items.length ? <form className="sales-form" onSubmit={event => { event.preventDefault(); void write('media/mapping', { mediaId: media, productIds: ids }) }}>
      <label>Instagram media<select value={media} onChange={event => { setMedia(event.target.value); setIds(items.find(item => item.id === event.target.value)?.products ?? []) }}>
        <option value="">Choose recent media</option>{items.map(item => <option value={item.id} key={item.id}>{item.caption?.slice(0, 80) || item.id}</option>)}
      </select></label>
      {media && <><div className="sales-actions">{products.map(product => <label className="sales-check" key={product.id}>
        <input type="checkbox" disabled={!owner} checked={ids.includes(product.id)} onChange={event => setIds(event.target.checked ? [...ids, product.id] : ids.filter(id => id !== product.id))} />
        {product.name} · {product.sku}</label>)}</div>
        {owner && <button type="submit">Save confirmed mapping</button>}</>}
    </form> : <p>No recent media. Connect Instagram to select a post or Reel.</p>}</Read>
  </section>
}

function Pagination({ offset, count, setOffset }: { offset: number; count: number; setOffset: (value: number) => void }) {
  return <div className="sales-actions">{offset > 0 && <button onClick={() => setOffset(offset - 50)}>Previous page</button>}
    {count === 50 && offset < 1000 && <button onClick={() => setOffset(offset + 50)}>Next page</button>}</div>
}
const label = (value: string) => value.toLowerCase().replaceAll('_', ' ')
const formatDate = (value: string) => new Date(value).toLocaleString()

function Inbox({ api, revision, write, operator, owner }: { api: SalesApi; revision: number; write: Write; operator: boolean; owner: boolean }) {
  const [selected, select] = useState<string | null>(null)
  const [state, setState] = useState('')
  const [offset, setOffset] = useState(0)
  const [historyOffset, setHistoryOffset] = useState(0)
  const list = useSalesRead<Thread[]>(api, `conversations?state=${state}&offset=${offset}`, revision)
  const detail = useSalesRead<Detail>(api, selected ? `conversations/${selected}?offset=${historyOffset}` : null, revision)
  return <><label className="sales-form">Filter conversations<select value={state} onChange={event => { setState(event.target.value); setOffset(0) }}>
    <option value="">All</option>{['AI_HANDLING', 'AWAITING_CLARIFICATION', 'AWAITING_CUSTOMER', 'MERCHANT_REVIEW_REQUIRED', 'HUMAN_HANDLING', 'RESOLVED', 'DELIVERY_FAILED']
      .map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label>
    <div className="sales-inbox"><div>
      <Read result={list}>{threads => <>
        {!threads.length && <p>No Instagram conversations yet.</p>}
        {threads.map(thread => <button key={thread.id} type="button" className="sales-thread" aria-pressed={selected === thread.id}
          onClick={() => { select(thread.id); setHistoryOffset(0) }}><strong>{thread.customer ?? 'Instagram customer'}</strong>
          <span>{thread.product ?? 'Product unresolved'} · {label(thread.state)}</span></button>)}
        <Pagination offset={offset} count={threads.length} setOffset={setOffset} />
      </>}</Read>
    </div>
    {selected && <Read result={detail}>{thread => <section className="sales-card"><h2>{thread.customer ?? 'Instagram conversation'}</h2>
      <p>{thread.product ?? 'Product unresolved'} · {label(thread.state)}</p>
      {operator && <div className="sales-actions">
        <button onClick={() => void write(`conversations/${thread.id}/control`, { action: thread.paused ? 'resume' : 'pause' })}>
          {thread.paused ? 'Resume automation' : 'Take over and pause'}</button>
        <button disabled={thread.state === 'RESOLVED'} onClick={() => void write(`conversations/${thread.id}/control`, { action: 'resolve' })}>Resolve</button>
        {owner && <button onClick={() => {
          if (window.confirm('Permanently delete this conversation and its messages from Narrial?')) {
            void write(`conversations/${thread.id}/delete`, { confirmed: true }).then(ok => { if (ok) select(null) })
          }
        }}>Delete conversation</button>}
      </div>}
      {thread.evidence.map(product => <details key={product.id}><summary>{product.name} · {product.sku}</summary>
        <p>{product.facts.currency} {product.facts.price ?? 'unknown'} · {label(product.facts.availability)} · {product.facts.source}</p>
        <p>{product.verified_at ? formatDate(product.verified_at) : 'Unverified'} · <a href={product.facts.url} target="_blank" rel="noreferrer">Product page</a></p></details>)}
      {thread.messages.map(item => <article className="sales-message" key={item.id}>
        <small>{item.kind === 'COMMENT' ? 'Instagram comment' : item.kind === 'HUMAN' ? 'Merchant message' : 'Direct message'} · {formatDate(item.occurred_at)}</small><p>{item.body}</p>
        {item.deliveries.map(reply => <div key={reply.delivery_type}>
          <strong>{reply.delivery_type === 'PUBLIC_REPLY' ? 'Public reply' : 'Direct message'} · {label(reply.delivery)}</strong>
          <p>{reply.outbound}</p>
          {reply.provider_reply_id && <small>Instagram ID {reply.provider_reply_id}</small>}
          {!!reply.attempts && <p><small>{reply.attempts} delivery {reply.attempts === 1 ? 'attempt' : 'attempts'}</small></p>}
          {reply.error && <p>{label(reply.error)}</p>}
        </div>)}
        {item.decision && <p>{label(item.decision.reason_code)} · {label(item.state)}</p>}
        {item.state === 'REVIEW' && item.decision?.reply_text && <Review item={item} paused={thread.paused} write={write} operator={operator} />}
      </article>)}
      <Pagination offset={historyOffset} count={thread.messages.length} setOffset={setHistoryOffset} />
    </section>}</Read>}</div>
  </>
}

function Review({ item, paused, write, operator }: { item: Message; paused: boolean; write: Write; operator: boolean }) {
  const [greeting, setGreeting] = useState('')
  const reply = item.decision?.reply_text ?? ''
  return <div className="sales-form"><p>{greeting + reply}</p>{operator && <>
    <label>Greeting<select value={greeting} onChange={event => setGreeting(event.target.value)}>
      <option value="">Keep draft wording</option>{['Hi!', 'Hello!', 'Thanks for asking!', 'नमस्ते!'].map(text => <option key={text} value={text + ' '}>{text}</option>)}
    </select></label>
    <div className="sales-actions"><button disabled={paused} onClick={() => void write(`inquiries/${item.id}/review`, { action: 'approve', text: greeting + reply })}>Approve and queue</button>
      <button onClick={() => void write(`inquiries/${item.id}/review`, { action: 'reject' })}>Reject draft</button></div>
  </>}</div>
}

function Automation({ api, revision, owner, operator, write, reviewRequired }: {
  api: SalesApi; revision: number; owner: boolean; operator: boolean; write: Write; reviewRequired: boolean
}) {
  const result = useSalesRead<Readiness>(api, 'automation', revision)
  const [text, setText] = useState('')
  const [media, setMedia] = useState('')
  const [preview, setPreview] = useState<SalesDecision>()
  const [error, setError] = useState('')
  const [testing, setTesting] = useState(false)
  const [useAI, setUseAI] = useState(false)
  const [usage, setUsage] = useState<{calls:number;tokens:number} | null>(null)
  return <><Read result={result}>{data => <section className="sales-card">
    <p>Automation is {data.enabled ? 'enabled' : 'off'}. {data.aiConfigured ? 'AI provider configured (live response not verified here).' : 'Deterministic replies available.'}</p>
    {!!data.missing.length && <ul>{data.missing.map(item => <li key={item}>{item}</li>)}</ul>}
    {owner && <>
      <p>{reviewRequired ? 'Replies require review. To send automatically, turn off review in Approved business knowledge and save.' :
        'When active, the assistant can send verified replies to Instagram customers automatically.'}</p>
      <button type="button" disabled={!data.enabled && !data.ready} onClick={() => {
        if (data.enabled || window.confirm('Start the catalog assistant for this Instagram account? Your saved review setting will apply.')) {
          void write('automation', { enabled: !data.enabled })
        }
      }}>{data.enabled ? 'Pause catalog assistant' : 'Start catalog assistant'}</button>
    </>}
  </section>}</Read>
    {operator && <form className="sales-card sales-form" onSubmit={event => {
      event.preventDefault(); setError(''); setPreview(undefined); setUsage(null); setTesting(true)
      const request = useAI && owner
        ? api.post<{decision:SalesDecision;calls:number;tokens:number}>('preview/ai', {text,mediaId:media,confirmed:true}).then(data => {setUsage(data);setPreview(data.decision)})
        : api.post<SalesDecision>('preview', {text,mediaId:media}).then(setPreview)
      void request.catch(cause => setError(String(cause.message))).finally(() => setTesting(false))
    }}>
      <h2>Preview a grounded reply</h2><p>Read-only test. No Instagram message is sent. The standard preview uses verified facts without a paid model call.</p><label>Test inquiry<input required value={text} onChange={event => setText(event.target.value)} placeholder="Price?" /></label>
      <label>Instagram media ID<input inputMode="numeric" value={media} onChange={event => setMedia(event.target.value)} /></label>
      {owner && result.data?.aiConfigured && <label className="sales-check"><input type="checkbox" checked={useAI} disabled={testing} onChange={event => setUseAI(event.target.checked)} /> Test the configured AI provider with this sample and relevant catalog facts (one attempted model call per hour; may incur API usage).</label>}
      <button disabled={testing} type="submit">{testing ? 'Checking…' : 'Preview reply'}</button>
      {error && <p role="alert">{error}</p>}{preview && <p role="status">{preview.reply_text || label(preview.reason_code)}</p>}
      {usage && <p role="status">{usage.calls ? `Model request attempted · ${usage.tokens} reported tokens` : 'No model call was needed for this question.'}</p>}
    </form>}
  </>
}
