import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  AtSign,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  MessageCircle,
  MonitorSmartphone,
  Plus,
  Redo2,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import type { InstagramConnection, Workspace } from './instagram-connection'
import type { SavedCommentAutomation } from '../../backend/packages/contracts/src/sales'
import type { SalesApi } from './sales-api'
import {
  clearPublishedDraft,
  commentMatchesDraft,
  draftHistoryReducer,
  loadAutomationDraft,
  persistAutomationDraft,
  toggleDirectMessage,
  validateAutomationDraft,
  type AutomationDraft,
  type AutomationType,
  type PreviewTab,
} from './automation-draft'
import { StoryGallery, StoryPreview, useActiveStories, type ActiveStory } from './StoryAutomationMedia'
import './automation-editor.css'

export type InstagramMedia = {
  id: string
  caption: string | null
  mediaType: string
  previewUrl: string | null
  permalink: string | null
  publishedAt: string | null
  products: string[]
}

type SaveState = 'saving' | 'saved' | 'failed'

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button className={`builder-switch${checked ? ' is-on' : ''}`} type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><i /></button>
}

function BuilderCard({ icon, title, summary, open, onToggle, invalid, headingAction, children }: {
  icon: ReactNode
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  invalid?: boolean
  headingAction?: ReactNode
  children: ReactNode
}) {
  return <section className={`builder-card${open ? ' is-open' : ''}${invalid ? ' is-invalid' : ''}`}>
    <div className="builder-card-header">
      <button className="builder-card-heading" type="button" aria-expanded={open} onClick={onToggle}>
        <span className="builder-step-icon">{icon}</span><span><strong>{title}</strong>{summary && <small>{summary}</small>}</span><ChevronDown />
      </button>
      {headingAction}
    </div>
    <div className="builder-card-body" inert={!open}><div>{children}</div></div>
  </section>
}

function MediaGallery({ items, selectedId, loading, error, onRetry, onSelect }: {
  items: InstagramMedia[]
  selectedId: string | null
  loading: boolean
  error: string
  onRetry: () => void
  onSelect: (id: string) => void
}) {
  if (loading) return <div className="builder-media-skeleton" role="status" aria-label="Loading Instagram media"><i /><i /><i /></div>
  if (error) return <div className="builder-inline-state is-error" role="alert"><CircleAlert /><span>{error}</span><button type="button" onClick={onRetry}>Try again</button></div>
  if (!items.length) return <div className="builder-inline-state"><ImageIcon /><span><strong>No recent media found</strong><small>Connect Instagram and publish a post or Reel, then refresh.</small></span><button type="button" onClick={onRetry}>Refresh</button></div>
  return <div className="builder-media-gallery" aria-label="Recent Instagram posts and Reels">
    {items.map(item => {
      const selected = selectedId === item.id
      return <button className={`builder-media-card${selected ? ' is-selected' : ''}`} type="button" aria-pressed={selected} onClick={() => onSelect(item.id)} key={item.id}>
        <span className="builder-media-placeholder"><ImageIcon />{item.previewUrl && <img key={item.previewUrl} src={item.previewUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }} />}<b>{item.mediaType.toLowerCase().includes('video') || item.mediaType.toLowerCase().includes('reel') ? 'Reel' : 'Post'}</b>{selected && <i><Check /></i>}</span>
        <span>{item.caption?.trim() || 'Instagram media'}</span>
        {item.products.length > 0 && <small>{item.products.length} mapped {item.products.length === 1 ? 'product' : 'products'}</small>}
      </button>
    })}
  </div>
}

function InstagramPreview({ tab, setTab, draft, media, story, account, avatar, testComment, setTestComment }: {
  tab: PreviewTab
  setTab: (tab: PreviewTab) => void
  draft: AutomationDraft
  media?: InstagramMedia
  story?: ActiveStory
  account: string
  avatar: string
  testComment: string
  setTestComment: (value: string) => void
}) {
  const isStory = draft.type === 'STORY_REPLY'
  const tabs: PreviewTab[] = isStory ? ['story', 'dm'] : ['post', 'comments', 'dm']
  const [chosenReply, setChosenReply] = useState('')
  const followUp = draft.directMessage.quickReplies.includes(chosenReply)
    ? draft.directMessage.quickReplyActions?.[`reply:${chosenReply}`] : undefined
  const matches = commentMatchesDraft(testComment, draft)
  const publicReply = draft.publicReply.mode === 'ai'
    ? 'AI reply generated from your approved business instructions.'
    : draft.publicReply.replies.find(value => value.trim())
  return <aside className="builder-preview" id="automation-preview" tabIndex={-1} aria-label="Simulated live preview">
    <header><div><small>Simulated preview</small><strong>Live preview</strong></div><MonitorSmartphone /></header>
    <div className={`builder-preview-tabs${isStory ? ' is-story' : ''}`} role="tablist" aria-label="Preview view">
      {tabs.map((value, index) => <button id={`builder-tab-${value}`} aria-controls="builder-preview-panel" type="button" role="tab"
        aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)} key={value}
        onKeyDown={event => {
          const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
          if (!offset) return
          event.preventDefault()
          const next = tabs[(index + offset + tabs.length) % tabs.length]
          setTab(next)
          document.getElementById(`builder-tab-${next}`)?.focus()
        }}>{value === 'dm' ? 'DM' : value[0].toUpperCase() + value.slice(1)}</button>)}
    </div>
    <div className={`builder-phone${tab === 'story' ? ' is-story' : ''}`} id="builder-preview-panel" role="tabpanel" aria-labelledby={`builder-tab-${tab}`}>
      {tab !== 'story' && <div className="builder-phone-top"><img src={avatar} alt="" referrerPolicy="no-referrer" /><span><strong>{account}</strong><small>Instagram business</small></span><AtSign /></div>}
      {tab === 'story' && <StoryPreview story={story} anyStory={draft.mediaSelectionMode === 'any'} unavailable={Boolean(draft.selectedMediaId)}
        account={account} avatar={avatar} onTestReply={() => { setTab('dm'); requestAnimationFrame(() => document.getElementById('builder-test-reply')?.focus()) }} />}
      {tab === 'post' && <div className="builder-preview-panel is-post">
        {media ? <><div className="builder-preview-media"><ImageIcon />{media.previewUrl && <img key={media.previewUrl} src={media.previewUrl} alt="" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }} />}<b>{media.mediaType}</b></div><p>{media.caption || 'This post has no caption.'}</p>{media.permalink && <a href={media.permalink} target="_blank" rel="noreferrer">Open on Instagram <ExternalLink /></a>}</>
          : <div className="builder-preview-empty"><ImageIcon /><strong>{draft.mediaSelectionMode === 'any' ? 'All posts and Reels' : 'No post selected'}</strong><p>{draft.mediaSelectionMode === 'any' ? 'New comments on any post or Reel can trigger this automation.' : 'Select a post or Reel to preview it.'}</p></div>}
      </div>}
      {tab === 'comments' && <div className="builder-preview-panel">
        <label className="builder-test-comment">Test a customer comment<input value={testComment} onChange={event => setTestComment(event.target.value)} placeholder="Is the price available?" /></label>
        <span className={`builder-match-result${matches ? ' is-match' : ''}`}>{matches ? <Check /> : <CircleAlert />}{matches ? 'Trigger matched' : 'No keyword match'}</span>
        <div className="builder-comment"><span>KS</span><p><strong>kavya.shop</strong>{testComment || 'Is the price available?'}</p></div>
        {matches && draft.publicReply.enabled && publicReply && <div className="builder-comment is-reply"><img src="/narrial-logo.png" alt="" /><p><strong>{account}</strong>{publicReply}</p></div>}
      </div>}
      {tab === 'dm' && <div className="builder-preview-panel is-dm">
        <p className="builder-simulation-note">Preview only · nothing has been sent</p>
        {isStory && <>
          <label className="builder-test-comment">Test a story reply
            <input id="builder-test-reply" value={testComment} onChange={event => { setTestComment(event.target.value); setChosenReply('') }} />
          </label>
          <span className={`builder-match-result${matches ? ' is-match' : ''}`} role="status">
            {matches ? <Check /> : <CircleAlert />}{matches ? 'Trigger matched' : 'Reply does not match'}
          </span>
        </>}
        <div className="builder-dm-context">{isStory ? 'From a reply to your story' : 'From a comment on your post'}</div>
        {(!isStory || testComment.trim()) && <div className="builder-bubble is-customer">{testComment || 'Can you send the details?'}</div>}
        {!draft.directMessage.enabled && <p className="builder-simulation-note">Direct messages are off.</p>}
        {draft.directMessage.enabled && matches && <>
        <div className="builder-bubble is-business">{draft.directMessage.text || 'Your direct message will appear here.'}</div>
        {draft.directMessage.buttons.map(button => isStory ? <button className="builder-preview-action" type="button" key={button.id}>{button.label || 'Button'}</button>
          : <span className="builder-preview-action" key={button.id}>{button.label} · {button.url}</span>)}
        {!!draft.directMessage.quickReplies.length && <div className="builder-preview-quick">{draft.directMessage.quickReplies.map(reply => isStory
          ? <button type="button" aria-pressed={chosenReply === reply} key={reply} onClick={() => setChosenReply(reply)}>{reply}</button>
          : <span key={reply}>{reply}</span>)}</div>}
        {isStory && chosenReply && draft.directMessage.quickReplies.includes(chosenReply) && <div className="builder-bubble is-customer">{chosenReply}</div>}
        {followUp && <div className="builder-bubble is-business">{followUp}</div>}
        {isStory && !!draft.steps.length && <p className="builder-simulation-note">Draft message steps</p>}
        {draft.steps.map(step => <div className="builder-bubble is-business" key={step.id}>{step.text || 'Additional message step'}</div>)}
        </>}
      </div>}
    </div>
  </aside>
}

export function AutomationEditor({ workspace, connection, connectionLoading = false, type = 'COMMENT_TO_DM', api, onBack, publication, onPublished }: {
  workspace: Workspace
  connection: InstagramConnection | null
  connectionLoading?: boolean
  type?: AutomationType
  api: SalesApi
  onBack: () => void
  publication?: SavedCommentAutomation
  onPublished?: (name: string) => void
}) {
  const isStory = type === 'STORY_REPLY'
  const [history, dispatch] = useReducer(draftHistoryReducer, undefined, () => ({ past: [], present: loadAutomationDraft(workspace.id, type, publication), future: [] }))
  const draft = history.present
  const [openCards, setOpenCards] = useState(() => new Set(isStory ? ['media'] : ['media', 'trigger', 'reply', 'message']))
  const [media, setMedia] = useState<InstagramMedia[]>([])
  const [mediaState, setMediaState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [mediaError, setMediaError] = useState('')
  const [mediaRevision, setMediaRevision] = useState(0)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [previewTab, setPreviewTab] = useState<PreviewTab>(isStory ? 'story' : 'post')
  const [testComment, setTestComment] = useState('Is the price available?')
  const [keywordInput, setKeywordInput] = useState('')
  const [quickReplyInput, setQuickReplyInput] = useState('')
  const [addingQuickReply, setAddingQuickReply] = useState(false)
  const quickReplyField = useRef<HTMLInputElement>(null)
  const [editingName, setEditingName] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const published = useRef(false)
  const [publishIssues, setPublishIssues] = useState<string[]>([])
  const [publishError, setPublishError] = useState('')
  const stepsMenu = useRef<HTMLDetailsElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
    && (!connection.expiresAt || Date.parse(connection.expiresAt) > Date.now())
  const activeAccountId = connected ? connection.externalAccountId : null
  const canReadStories = Boolean(connection?.grantedScopes.includes('instagram_basic'))
  const stories = useActiveStories(api, activeAccountId, isStory && canReadStories && draft.mediaSelectionMode === 'specific')
  const selectedStory = draft.accountId === activeAccountId && draft.mediaSelectionMode === 'specific'
    ? stories.items.find(item => item.id === draft.selectedMediaId) : undefined
  const account = connection?.username ? `@${connection.username}` : workspace.name
  const selectedMedia = (draft.accountId === null || draft.accountId === activeAccountId)
    ? media.find(item => item.id === draft.selectedMediaId) : undefined

  const update = useCallback((recipe: (current: AutomationDraft) => AutomationDraft) => {
    dispatch({ type: 'replace', draft: recipe(history.present) })
  }, [history.present])

  useEffect(() => {
    if (isStory) return
    if (connectionLoading) {
      setMediaState('loading')
      setMediaError('')
      return
    }
    if (!connected || !activeAccountId) {
      setMedia([])
      setMediaError('Connect or reauthorize Instagram to load posts and Reels.')
      setMediaState('error')
      return
    }
    if (!canReadStories) {
      setMedia([])
      setMediaError('Grant Instagram media access to load posts and Reels.')
      setMediaState('error')
      return
    }
    let active = true
    setMediaState('loading')
    setMediaError('')
    void api.get<InstagramMedia[]>('media').then(items => {
      if (!active) return
      setMedia(items)
      setMediaState('ready')
    }, reason => {
      if (!active) return
      setMediaError(reason instanceof Error ? reason.message : 'Could not load Instagram media.')
      setMediaState('error')
    })
    return () => { active = false }
  }, [activeAccountId, api, canReadStories, connected, connectionLoading, isStory, mediaRevision])

  const latestDraft = useRef({ draft, activeAccountId })
  const persistedDraft = useRef<typeof latestDraft.current | null>(null)
  useLayoutEffect(() => { latestDraft.current = { draft, activeAccountId } }, [draft, activeAccountId])
  const persistLatest = useCallback(() => {
    const latest = latestDraft.current
    if (published.current || persistedDraft.current === latest) return
    persistAutomationDraft(workspace.id, {
      ...latest.draft,
      accountId: latest.draft.accountId ?? latest.activeAccountId,
      updatedAt: new Date().toISOString(),
    })
    persistedDraft.current = latest
  }, [workspace.id])
  const save = useCallback(() => {
    try { persistLatest(); setSaveState('saved') }
    catch { setSaveState('failed') }
  }, [persistLatest])
  useEffect(() => {
    setSaveState('saving')
    const timer = window.setTimeout(save, 500)
    return () => window.clearTimeout(timer)
  }, [activeAccountId, draft, save])
  useLayoutEffect(() => {
    const flush = () => { try { persistLatest() } catch { /* The editor offers a retry while open. */ } }
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [persistLatest])

  useEffect(() => { if (editingName) nameInput.current?.select() }, [editingName])
  useEffect(() => { if (addingQuickReply) quickReplyField.current?.focus() }, [addingQuickReply])
  useEffect(() => { if (isStory) heading.current?.focus({ preventScroll: true }) }, [isStory])

  const toggleCard = (id: string) => setOpenCards(current => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const addKeyword = () => {
    const value = keywordInput.trim().toLocaleLowerCase()
    if (!value || draft.keywords.some(keyword => keyword.toLocaleLowerCase() === value)) return
    update(current => ({ ...current, keywords: [...current.keywords, value] }))
    setKeywordInput('')
  }
  const addQuickReply = () => {
    const value = quickReplyInput.trim()
    if (value && !draft.directMessage.quickReplies.some(item => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      update(current => ({ ...current, directMessage: { ...current.directMessage, quickReplies: [...current.directMessage.quickReplies, value] } }))
      setQuickReplyInput('')
    }
  }
  const attemptPublish = async () => {
    if (publishing || published.current) return
    const issues = validateAutomationDraft(draft, connected, {
      accountId: activeAccountId,
      scopes: connection?.grantedScopes ?? [],
      storyAvailable: Boolean(selectedStory && (!selectedStory.expiresAt || Date.parse(selectedStory.expiresAt) > Date.now())),
    })
    if (!isStory && keywordInput.trim() && draft.keywordMode === 'keywords') issues.push('Add the typed keyword or clear the input.')
    setPublishError('')
    setPublishIssues(issues)
    if (issues.length) { setOpenCards(new Set(['media', 'trigger', 'reply', 'message'])); return }
    if (isStory) { save(); setPublishError('Story Reply delivery is unavailable in this integration. You can save and test the draft on this device.'); return }
    setPublishing(true)
    save()
    try {
      const result = await api.post<SavedCommentAutomation>('comment-automations/publish', {
        ...draft, id: draft.publicationId, version: draft.version ?? 0, accountId: activeAccountId,
      })
      if (result.id !== draft.publicationId || !result.publishedAt) throw new Error('Could not confirm publication.')
      published.current = true
      try { clearPublishedDraft(workspace.id, draft) } catch { /* The server has already confirmed publication. */ }
      if (onPublished) onPublished(result.name)
      else onBack()
    } catch (cause) {
      setPublishError(cause instanceof Error ? cause.message : 'Could not publish. Please try again.')
    } finally { setPublishing(false) }
  }
  const issueText = publishIssues.join(' ')
  const addStep = () => {
    update(current => ({ ...current, steps: [...current.steps, { id: crypto.randomUUID(), text: '' }] }))
    if (stepsMenu.current) stepsMenu.current.open = false
  }

  return <div className={`automation-builder${isStory ? ' is-story-builder' : ''}`} inert={publishing} aria-busy={publishing}>
    <header className="builder-header">
      <div className="builder-title-group">
        <button type="button" className="builder-back" aria-label="Back to automations" onClick={onBack}><ArrowLeft /></button>
        <span className="builder-breadcrumb">Automations <b>/</b></span>
        {editingName ? <input ref={nameInput} className="builder-name-input" value={draft.name} maxLength={80} aria-label="Automation name" onChange={event => update(current => ({ ...current, name: event.target.value }))} onBlur={() => setEditingName(false)} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') setEditingName(false) }} />
          : <button className="builder-name" type="button" onClick={() => setEditingName(true)}>{draft.name || 'Untitled automation'}</button>}
        <span className="builder-status">{publication ? 'Editing published automation' : 'Draft'}</span>
      </div>
      <div className="builder-header-actions">
        <span className={`builder-save-state is-${saveState}`} aria-live="polite">{saveState === 'saving' ? <LoaderCircle /> : saveState === 'saved' ? <Check /> : <CircleAlert />}{saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Saved on this device' : 'Save failed'}</span>
        <button type="button" aria-label="Undo" disabled={!history.past.length} onClick={() => dispatch({ type: 'undo' })}><Undo2 /></button>
        <button type="button" aria-label="Redo" disabled={!history.future.length} onClick={() => dispatch({ type: 'redo' })}><Redo2 /></button>
        <button className="builder-preview-toggle" type="button" onClick={() => {
          const preview = document.getElementById('automation-preview')
          preview?.focus({ preventScroll: true })
          preview?.scrollIntoView()
        }}><MonitorSmartphone />Preview</button>
        <button className="builder-publish" type="button" disabled={publishing} onClick={() => void attemptPublish()}>{publishing ? 'Publishing…' : publication ? 'Republish' : 'Publish'}</button>
      </div>
    </header>

    {(publishIssues.length > 0 || publishError) && <div className="builder-validation" role="alert"><CircleAlert /><span><strong>{publishError ? 'Could not publish' : 'Finish setup before publishing'}</strong>{publishError || issueText}</span><button type="button" aria-label="Dismiss publishing message" onClick={() => { setPublishIssues([]); setPublishError('') }}><X /></button></div>}
    {saveState === 'failed' && <div className="builder-save-error" role="alert">The draft could not be saved on this device. <button type="button" onClick={save}>Retry save</button></div>}

    <div className="builder-layout">
      <div className="builder-workspace">
        <div className="builder-intro">
          {!isStory && <span>Comment automation</span>}
          <h1 ref={heading} tabIndex={-1}>{isStory ? 'Instagram Story Replies' : 'Turn comments into conversations'}</h1>
          {!isStory && <p>Choose a post or all posts, then set up a public reply, a direct message, or both.</p>}
        </div>
        <section className="builder-section" aria-labelledby="builder-trigger-title">
          <header><span aria-hidden="true">1</span><div><h2 id="builder-trigger-title">{isStory ? 'Story trigger' : 'Trigger and public reply'}</h2>{!isStory && <p>Choose the Instagram activity that starts this workflow.</p>}</div><div className="builder-delay-top"><Clock3 />Response delay <Switch checked={draft.delay.enabled} label="Enable response delay" onChange={enabled => update(current => ({ ...current, delay: { ...current.delay, enabled } }))} /></div></header>
          {draft.delay.enabled && <div className="builder-delay-control"><label>Wait<input type="number" min="1" max={draft.delay.unit === 'seconds' ? 900 : 15} value={draft.delay.duration} onChange={event => update(current => ({ ...current, delay: { ...current.delay, duration: Number(event.target.value) } }))} /></label><select aria-label="Delay unit" value={draft.delay.unit} onChange={event => update(current => ({ ...current, delay: { ...current.delay, unit: event.target.value as 'seconds' | 'minutes' } }))}><option value="seconds">Seconds</option><option value="minutes">Minutes</option></select><small>Maximum intentional delay: 15 minutes.</small></div>}

          {isStory ? <BuilderCard icon={<ImageIcon />} title="Story"
            summary={draft.mediaSelectionMode === 'any' ? 'Any story' : selectedStory ? 'Story selected' : 'Select story'}
            open={openCards.has('media')} onToggle={() => toggleCard('media')}
            invalid={publishIssues.some(issue => /story|Instagram/.test(issue))}
            headingAction={<select aria-label="Story selection" value={draft.mediaSelectionMode} onChange={event => {
              const mediaSelectionMode = event.target.value === 'any' ? 'any' : 'specific'
              update(current => ({
                ...current, mediaSelectionMode, accountId: activeAccountId,
                selectedMediaId: current.accountId === activeAccountId ? current.selectedMediaId : null,
              }))
              setPreviewTab('story')
            }}>
              <option value="specific">A specific story</option>
              <option value="any">Any story</option>
            </select>}>
            {draft.mediaSelectionMode === 'specific' ? <StoryGallery stories={stories} loadingConnection={connectionLoading}
              message={connectionLoading ? undefined : !connected ? 'Connect or reauthorize Instagram to load stories.'
                : !canReadStories ? 'Grant Instagram media access to load stories.' : undefined}
              selectedId={draft.selectedMediaId} onSelect={id => {
                update(current => ({ ...current, accountId: activeAccountId, selectedMediaId: id }))
                setPreviewTab('story')
              }} /> : <p className="builder-support-note">Applies to eligible replies to any story on the connected account.</p>}
          </BuilderCard> : <BuilderCard icon={<ImageIcon />} title="Post or Reel" summary={draft.mediaSelectionMode === 'specific' ? selectedMedia ? '1 media selected' : 'Select media' : draft.mediaSelectionMode === 'any' ? 'Any post or Reel' : 'Next published post or Reel'} open={openCards.has('media')} onToggle={() => toggleCard('media')} invalid={publishIssues.some(issue => issue.startsWith('Select a post'))}>
            <div className="builder-field-row"><label>Selection mode<select value={draft.mediaSelectionMode} onChange={event => update(current => ({ ...current, accountId: activeAccountId, mediaSelectionMode: event.target.value as AutomationDraft['mediaSelectionMode'], selectedMediaId: null }))}><option value="specific">A specific post or Reel</option><option value="any">All posts and Reels</option>{draft.mediaSelectionMode === 'next' && <option value="next" disabled>Choose a post selection</option>}</select></label></div>
            {draft.mediaSelectionMode === 'specific' && <MediaGallery items={media} selectedId={draft.accountId === activeAccountId || draft.accountId === null ? draft.selectedMediaId : null} loading={mediaState === 'loading'} error={mediaError} onRetry={() => setMediaRevision(value => value + 1)} onSelect={id => { update(current => ({ ...current, accountId: activeAccountId, selectedMediaId: id })); setPreviewTab('post') }} />}
            {draft.mediaSelectionMode !== 'specific' && <p className="builder-support-note"><CircleAlert />{draft.mediaSelectionMode === 'next' ? 'Select one post or all posts to publish.' : 'Matches new comments on existing and future posts and Reels. Specific post rules take priority.'}</p>}
          </BuilderCard>}

          <BuilderCard icon={<MessageCircle />} title={isStory ? 'Trigger' : 'Comment trigger'} summary={draft.keywordMode === 'any' ? isStory ? 'Any story reply' : 'Any comment' : `${draft.keywords.length} ${draft.keywords.length === 1 ? 'keyword' : 'keywords'}`} open={openCards.has('trigger')} onToggle={() => toggleCard('trigger')} invalid={publishIssues.some(issue => issue.includes('trigger keyword'))}>
            <div className="builder-segmented"><button type="button" aria-pressed={draft.keywordMode === 'keywords'} onClick={() => update(current => ({ ...current, keywordMode: 'keywords' }))}>Specific keywords</button><button type="button" aria-pressed={draft.keywordMode === 'any'} onClick={() => update(current => ({ ...current, keywordMode: 'any' }))}>{isStory ? 'Any story reply' : 'Any comment'}</button></div>
            {draft.keywordMode === 'keywords' && <><div className="builder-keyword-input"><input aria-label="Trigger keyword" value={keywordInput} placeholder="Type a keyword and press Enter" onChange={event => setKeywordInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addKeyword() } }} /><button type="button" onClick={addKeyword}>Add</button></div><div className="builder-chips">{draft.keywords.map(keyword => <span key={keyword}>{keyword}<button type="button" aria-label={`Remove ${keyword}`} onClick={() => update(current => ({ ...current, keywords: current.keywords.filter(item => item !== keyword) }))}><X /></button></span>)}</div><label className="builder-inline-label">Match<select value={draft.keywordMatch} onChange={event => update(current => ({ ...current, keywordMatch: event.target.value as AutomationDraft['keywordMatch'] }))}><option value="contains">Contains keyword</option><option value="exact">Exact word</option></select></label></>}
          </BuilderCard>

          {!isStory && <BuilderCard icon={<Sparkles />} title="Public reply to comments" summary={draft.publicReply.enabled ? draft.publicReply.mode === 'ai' ? 'AI reply' : `${draft.publicReply.replies.length} manual ${draft.publicReply.replies.length === 1 ? 'reply' : 'replies'}` : 'Off'} open={openCards.has('reply')} onToggle={() => toggleCard('reply')} invalid={publishIssues.some(issue => issue.includes('public reply') || issue.includes('business instructions'))}>
            <div className="builder-toggle-row"><span><strong>Reply publicly</strong><small>{draft.directMessage.enabled ? 'Posted after Instagram accepts your DM.' : 'Reply directly under the customer’s comment.'}</small></span><Switch checked={draft.publicReply.enabled} label="Enable public replies" onChange={enabled => update(current => ({
              ...current, publicReply: { ...current.publicReply, enabled, replies: current.publicReply.replies.length ? current.publicReply.replies : [''] },
            }))} /></div>
            {draft.publicReply.enabled && <div className="builder-nested">
              <div className="builder-segmented"><button type="button" aria-pressed={draft.publicReply.mode === 'manual'} onClick={() => update(current => ({ ...current, publicReply: { ...current.publicReply, mode: 'manual' } }))}>Manual reply</button><button type="button" aria-pressed={draft.publicReply.mode === 'ai'} disabled>AI reply · Soon</button></div>
              {draft.publicReply.mode === 'manual' ? <div className="builder-reply-list">{draft.publicReply.replies.map((reply, index) => <label key={index}>Reply variation {index + 1}<span><textarea rows={2} value={reply} onChange={event => update(current => ({ ...current, publicReply: { ...current.publicReply, replies: current.publicReply.replies.map((item, position) => position === index ? event.target.value : item) } }))} /><button type="button" aria-label={`Remove reply ${index + 1}`} disabled={draft.publicReply.replies.length === 1} onClick={() => update(current => ({ ...current, publicReply: { ...current.publicReply, replies: current.publicReply.replies.filter((_, position) => position !== index) } }))}><Trash2 /></button></span></label>)}<button className="builder-add-link" type="button" onClick={() => update(current => ({ ...current, publicReply: { ...current.publicReply, replies: [...current.publicReply.replies, ''] } }))}><Plus />Add reply variation</button></div>
                : <div className="builder-ai-fields"><label>Trusted business instructions<textarea rows={4} placeholder="Only use verified prices, availability, offers and policies from our business knowledge." value={draft.publicReply.instructions} onChange={event => update(current => ({ ...current, publicReply: { ...current.publicReply, instructions: event.target.value } }))} /></label><label>Tone<select value={draft.publicReply.tone} onChange={event => update(current => ({ ...current, publicReply: { ...current.publicReply, tone: event.target.value as AutomationDraft['publicReply']['tone'] } }))}><option value="friendly">Friendly</option><option value="concise">Concise</option><option value="professional">Professional</option></select></label><label>Example responses (optional)<textarea rows={3} value={draft.publicReply.examples} onChange={event => update(current => ({ ...current, publicReply: { ...current.publicReply, examples: event.target.value } }))} /></label><p><CircleAlert />Narrial will not invent prices, availability, offers or policies.</p></div>}
            </div>}
          </BuilderCard>}
        </section>

        <section className="builder-section" aria-labelledby="builder-message-title">
          <header><span aria-hidden="true">2</span><div><h2 id="builder-message-title">Direct message</h2>{!isStory && <p>Send one private message when a comment matches.</p>}</div>
            {!isStory && <Switch checked={draft.directMessage.enabled} label="Send direct message" onChange={enabled => update(current => toggleDirectMessage(current, enabled))} />}
          </header>
          {draft.directMessage.enabled && <BuilderCard icon={<Send />} title="Message" summary="Plain text" open={openCards.has('message')} onToggle={() => toggleCard('message')} invalid={publishIssues.some(issue => issue.includes('direct message'))}>
            <label className="builder-message-editor">Message<textarea rows={5} maxLength={1000} value={draft.directMessage.text} onChange={event => update(current => ({ ...current, directMessage: { ...current.directMessage, text: event.target.value } }))} /><small>{draft.directMessage.text.length} / 1,000 · Personalization variables are not supported by the current integration.</small></label>
            <div className="builder-message-actions"><button type="button" onClick={() => update(current => ({ ...current, directMessage: { ...current.directMessage, buttons: [...current.directMessage.buttons, { id: crypto.randomUUID(), label: 'View details', url: '' }] } }))}><Link2 />{isStory ? 'Add button' : 'Add website link'}</button></div>
            {draft.directMessage.buttons.map(button => <div className="builder-button-editor" key={button.id}><input aria-label="Button label" value={button.label} maxLength={20} onChange={event => update(current => ({ ...current, directMessage: { ...current.directMessage, buttons: current.directMessage.buttons.map(item => item.id === button.id ? { ...item, label: event.target.value } : item) } }))} /><input aria-label="Button URL" type="url" placeholder="https://" value={button.url} onChange={event => update(current => ({ ...current, directMessage: { ...current.directMessage, buttons: current.directMessage.buttons.map(item => item.id === button.id ? { ...item, url: event.target.value } : item) } }))} /><button type="button" aria-label="Remove button" onClick={() => update(current => ({ ...current, directMessage: { ...current.directMessage, buttons: current.directMessage.buttons.filter(item => item.id !== button.id) } }))}><Trash2 /></button></div>)}
            {isStory && <div className="builder-message-actions">
              <button type="button" aria-expanded={addingQuickReply} onClick={() => setAddingQuickReply(open => !open)}><Plus />Add quick reply</button>
            </div>}
            {isStory && addingQuickReply && <div className="builder-quick-editor">
              <input ref={quickReplyField} aria-label="Quick reply label" value={quickReplyInput} maxLength={20} placeholder="Quick reply label"
                onChange={event => setQuickReplyInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addQuickReply() } }} />
              <button type="button" disabled={isStory && (!quickReplyInput.trim() || draft.directMessage.quickReplies.some(reply => reply.toLowerCase() === quickReplyInput.trim().toLowerCase()))}
                onClick={addQuickReply}>{isStory ? 'Add' : 'Add quick reply'}</button>
            </div>}
            {!!draft.directMessage.quickReplies.length && <div className="builder-chips">
              {draft.directMessage.quickReplies.map(reply => <span key={reply}>{reply}
                <button type="button" aria-label={`Remove ${reply}`} onClick={() => update(current => {
                  const quickReplyActions = { ...current.directMessage.quickReplyActions }
                  delete quickReplyActions[`reply:${reply}`]
                  return { ...current, directMessage: { ...current.directMessage, quickReplyActions,
                    quickReplies: current.directMessage.quickReplies.filter(item => item !== reply) } }
                })}><X /></button>
              </span>)}
            </div>}
            {isStory && draft.directMessage.quickReplies.map(reply => <label className="builder-quick-action" key={reply}>
              Follow-up for “{reply}” (optional, preview only)
              <textarea rows={2} maxLength={1000} value={draft.directMessage.quickReplyActions?.[`reply:${reply}`] ?? ''}
                onChange={event => update(current => ({ ...current, directMessage: {
                  ...current.directMessage,
                  quickReplyActions: { ...current.directMessage.quickReplyActions, [`reply:${reply}`]: event.target.value },
                } }))} />
            </label>)}
          </BuilderCard>}
          {draft.steps.map((step, index) => <section className="builder-step-card" key={step.id}><span>{index + 2}</span><label>Follow-up message<textarea rows={3} value={step.text} onChange={event => update(current => ({ ...current, steps: current.steps.map(item => item.id === step.id ? { ...item, text: event.target.value } : item) }))} /></label><div><button type="button" aria-label="Move step up" disabled={index === 0} onClick={() => update(current => { const steps = [...current.steps]; [steps[index - 1], steps[index]] = [steps[index], steps[index - 1]]; return { ...current, steps } })}><ArrowUp /></button><button type="button" aria-label="Move step down" disabled={index === draft.steps.length - 1} onClick={() => update(current => { const steps = [...current.steps]; [steps[index], steps[index + 1]] = [steps[index + 1], steps[index]]; return { ...current, steps } })}><ArrowDown /></button><button type="button" aria-label="Remove step" onClick={() => update(current => ({ ...current, steps: current.steps.filter(item => item.id !== step.id) }))}><Trash2 /></button></div></section>)}
          {isStory ? <details className="builder-step-menu" ref={stepsMenu}>
            <summary className="builder-add-step"><Plus />Add step</summary>
            <div><button type="button" onClick={addStep}>Add a draft message step</button><small>Preview only</small></div>
          </details> : null}
        </section>
      </div>
      <InstagramPreview tab={previewTab} setTab={setPreviewTab} draft={draft} media={selectedMedia} story={selectedStory}
        account={account} avatar={isStory ? connection?.profilePictureUrl || '/narrial-logo.png' : '/narrial-logo.png'}
        testComment={testComment} setTestComment={setTestComment} />
    </div>
  </div>
}
