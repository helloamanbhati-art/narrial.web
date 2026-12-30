import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowUp, AtSign, Bot, Check, ChevronDown, CircleAlert, Clock3, Copy,
  ExternalLink, GripVertical, Image as ImageIcon, Link2, LoaderCircle, MessageCircle, MonitorSmartphone,
  MoreHorizontal, Plus, Redo2, RotateCcw, Send, Smile, Sparkles, Trash2, Undo2, UserRoundCheck, X,
} from 'lucide-react'
import type { InstagramConnection, Workspace } from './instagram-connection'
import type { SalesApi } from './sales-api'
import {
  addKeywords, createChatAutomationDraft, duplicateStep, newChoice, newTextStep, runChatPreview,
  validateChatAutomation, type ChatAutomationDraft, type ChatChoice, type ChatStep, type ChatStepType,
} from './chat-automation'
import './chat-automation-editor.css'

type History = { past: ChatAutomationDraft[]; present: ChatAutomationDraft; future: ChatAutomationDraft[] }
type Action = { type: 'replace'; value: ChatAutomationDraft } | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; value: ChatAutomationDraft } | { type: 'sync'; value: ChatAutomationDraft }
// Undo changes the content, never the server identity or optimistic lock version.
function restoreContent(current: ChatAutomationDraft, { name, trigger, steps }: ChatAutomationDraft) {
  return { ...current, name, trigger, steps }
}

function historyReducer(state: History, action: Action): History {
  if (action.type === 'reset') return { past: [], present: action.value, future: [] }
  if (action.type === 'sync') return { ...state, present: action.value }
  if (action.type === 'undo' && state.past.length) return { past: state.past.slice(0, -1), present: restoreContent(state.present, state.past.at(-1)!), future: [state.present, ...state.future] }
  if (action.type === 'redo' && state.future.length) return { past: [...state.past, state.present], present: restoreContent(state.present, state.future[0]), future: state.future.slice(1) }
  if (action.type === 'replace') return { past: [...state.past.slice(-49), state.present], present: action.value, future: [] }
  return state
}

const draftSignature = (draft: ChatAutomationDraft) => JSON.stringify({
  name: draft.name, accountId: draft.accountId, trigger: draft.trigger, steps: draft.steps,
})

const variables = [
  ['{{first_name}}', 'First name'], ['{{username}}', 'Username'], ['{{business_name}}', 'Business name'],
] as const

function ChoiceEditor({ choice, steps, onChange, onRemove }: { choice: ChatChoice; steps: ChatStep[]; onChange: (choice: ChatChoice) => void; onRemove: () => void }) {
  return <div className="chat-choice-editor">
    <GripVertical aria-hidden="true" />
    <input aria-label="Choice label" maxLength={20} value={choice.label} placeholder="Choice label" onChange={event => onChange({ ...choice, label: event.target.value })} />
    <select aria-label="Choice action" value={choice.action} onChange={event => onChange({ ...choice, action: event.target.value as ChatChoice['action'], target: null })}>
      <option value="next_step">Continue to step</option><option value="website">Open website</option><option value="handoff">Human assistance</option>
      <option value="automation" disabled>Another automation — soon</option>
    </select>
    {choice.action === 'next_step' && <select aria-label="Next message step" value={choice.target ?? ''} onChange={event => onChange({ ...choice, target: event.target.value || null })}>
      <option value="">Choose a step</option>{steps.map((step, index) => <option value={step.id} key={step.id}>Message {index + 1}</option>)}
    </select>}
    {choice.action === 'website' && <input aria-label="Website address" type="url" value={choice.target ?? ''} placeholder="https://example.com" onChange={event => onChange({ ...choice, target: event.target.value })} />}
    {choice.action === 'handoff' && <span className="chat-choice-note"><UserRoundCheck />Assigns to your team</span>}
    <button type="button" aria-label="Remove choice" onClick={onRemove}><X /></button>
  </div>
}

function MessageStep({ step, index, steps, canDelete, onChange, onDuplicate, onDelete, onMove }: {
  step: ChatStep; index: number; steps: ChatStep[]; canDelete: boolean
  onChange: (step: ChatStep) => void; onDuplicate: () => void; onDelete: () => void; onMove: (direction: -1 | 1) => void
}) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const insertVariable = (value: string) => {
    const field = textarea.current
    const start = field?.selectionStart ?? step.text.length
    onChange({ ...step, text: step.text.slice(0, start) + value + step.text.slice(field?.selectionEnd ?? start) })
    requestAnimationFrame(() => { field?.focus(); field?.setSelectionRange(start + value.length, start + value.length) })
  }
  return <article className="chat-message-step">
    <div className="chat-step-connector" aria-hidden="true"><span>{index + 1}</span></div>
    <section className="chat-message-card" aria-labelledby={`chat-step-${step.id}`}>
      <header><span className="chat-drag" title="Reorder with the arrow buttons"><GripVertical /></span><div><small>Message {index + 1}</small><h2 id={`chat-step-${step.id}`}>Instagram message</h2></div><div className="chat-step-actions">
        <button type="button" aria-label="Move message up" disabled={!index} onClick={() => onMove(-1)}><ArrowUp /></button>
        <button type="button" aria-label="Move message down" disabled={index === steps.length - 1} onClick={() => onMove(1)}><ArrowDown /></button>
        <button type="button" aria-label="Duplicate message" onClick={onDuplicate}><Copy /></button>
        <button type="button" aria-label="Delete message" disabled={!canDelete} onClick={onDelete}><Trash2 /></button>
      </div></header>
      <div className="chat-message-input">
        <textarea ref={textarea} aria-label={`Message ${index + 1} text`} maxLength={1000} rows={4} value={step.text} placeholder="Write your reply…" onChange={event => onChange({ ...step, text: event.target.value })} />
        <footer><span><Smile /> Emoji are supported</span><span>{new TextEncoder().encode(step.text).length}/1,000</span></footer>
      </div>
      <div className="chat-variable-row"><span>Personalize</span>{variables.map(([value, label]) => <button type="button" key={value} onClick={() => insertVariable(value)}><AtSign />{label}</button>)}</div>
      {step.choices.length > 0 && <div className="chat-choice-list" aria-label={`Choices for message ${index + 1}`}>
        {step.choices.map(choice => <ChoiceEditor key={choice.id} choice={choice} steps={steps.filter(item => item.id !== step.id)}
          onChange={next => onChange({ ...step, choices: step.choices.map(item => item.id === choice.id ? next : item) })}
          onRemove={() => onChange({ ...step, choices: step.choices.filter(item => item.id !== choice.id) })} />)}
      </div>}
      <button className="chat-add-choice" type="button" disabled={step.choices.length >= 13} onClick={() => onChange({ ...step, choices: [...step.choices, newChoice()] })}><Plus />Add choice</button>
    </section>
  </article>
}

function ChatPreview({ draft, account, avatar }: { draft: ChatAutomationDraft; account: string; avatar: string }) {
  const [input, setInput] = useState(draft.trigger.keywords[0] ?? 'Hi')
  const [sample, setSample] = useState(draft.trigger.keywords[0] ?? 'Hi')
  const [choice, setChoice] = useState<string>()
  const [typing, setTyping] = useState(false)
  const result = useMemo(() => runChatPreview(draft, sample || 'Hi', { firstName: 'Maya', username: 'maya', businessName: account.replace(/^@/, '') }, choice), [account, choice, draft, sample])
  const send = () => {
    const next = input.trim(); if (!next) return
    setSample(next); setChoice(undefined); setTyping(true); setInput('')
    window.setTimeout(() => setTyping(false), 550)
  }
  return <aside className="chat-preview" aria-label="Live conversation preview">
    <header><div><span className="chat-live-dot" /><div><strong>Live preview</strong><small>Simulation only — no message will be sent</small></div></div><button type="button" aria-label="Reset preview" onClick={() => { setSample(draft.trigger.keywords[0] ?? 'Hi'); setChoice(undefined) }}><RotateCcw /></button></header>
    <div className="chat-phone">
      <div className="chat-phone-header"><ArrowLeft /><img src={avatar} alt="" referrerPolicy="no-referrer" /><span><strong>{account}</strong><small>Active now</small></span><MessageCircle /><MoreHorizontal /></div>
      <div className="chat-phone-thread" role="log" aria-live="polite"><time>Today, 2:14 PM</time>
        {result.messages.map((message, index) => <div className={`chat-preview-bubble is-${message.sender}`} key={`${message.sender}-${index}`}>{message.sender === 'business' && index === 1 && <img src={avatar} alt="" />}<p>{/^https:\/\//.test(message.text) ? <a href={message.text} target="_blank" rel="noreferrer">Open website <ExternalLink /></a> : message.text}</p></div>)}
        {typing && <div className="chat-typing" aria-label={`${account} is typing`}><i /><i /><i /></div>}
        {!typing && result.matched && result.choices.length > 0 && <div className="chat-preview-choices">{result.choices.map(item => <button type="button" key={item.id} onClick={() => setChoice(item.id)}>{item.label || 'Untitled choice'}{item.action === 'website' && <ExternalLink />}</button>)}</div>}
        {!result.matched && <p className="chat-no-match"><CircleAlert />This sample does not match the current trigger.</p>}
      </div>
      <form className="chat-phone-composer" onSubmit={event => { event.preventDefault(); send() }}><button type="button" aria-label="Add photo"><ImageIcon /></button><input aria-label="Sample customer message" value={input} placeholder="Message…" onChange={event => setInput(event.target.value)} /><button type="submit" aria-label="Send sample message"><Send /></button></form>
    </div>
  </aside>
}

export function ChatAutomationEditor({ workspace, connection, api, editId, onBack, onPublished }: {
  workspace: Workspace; connection: InstagramConnection | null; api: SalesApi; editId?: string
  onBack: () => void; onPublished: (name: string) => void
}) {
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
  const accountId = connected ? connection.externalAccountId : null
  const initial = useMemo(() => createChatAutomationDraft(accountId), [accountId])
  const [history, dispatch] = useReducer(historyReducer, { past: [], present: initial, future: [] })
  const draft = history.present
  const [publishing, setPublishing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'failed'>('saved')
  const [error, setError] = useState('')
  const [keyword, setKeyword] = useState('')
  const [editingName, setEditingName] = useState(false)
  const [stepMenu, setStepMenu] = useState(false)
  const [moreMenu, setMoreMenu] = useState(false)
  const [mobileView, setMobileView] = useState<'builder' | 'preview'>('builder')
  const latest = useRef(draft)
  const persisted = useRef('')
  const saving = useRef(false)
  const didLoad = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const issues = validateChatAutomation(draft)
  if (draft.accountId && accountId !== draft.accountId) {
    issues.push({ field: 'accountId', message: 'Reconnect the Instagram account used for this draft.' })
  } else if (connected && !connection?.grantedScopes.includes('instagram_manage_messages')) {
    issues.push({ field: 'accountId', message: 'Reconnect Instagram and grant messaging permission.' })
  }
  const update = useCallback((recipe: (value: ChatAutomationDraft) => ChatAutomationDraft) => dispatch({ type: 'replace', value: recipe(latest.current) }), [])
  useEffect(() => { latest.current = draft }, [draft])
  useEffect(() => { if (editingName) nameInput.current?.select() }, [editingName])

  useEffect(() => {
    let live = true
    setLoading(true)
    didLoad.current = false
    void api.get<ChatAutomationDraft | null>(editId ? `chat-automations/${encodeURIComponent(editId)}` : 'chat-automations/draft').then(saved => {
      if (!live) return
      if (editId && !saved) { setError('Automation not found.'); return }
      const value = saved ?? createChatAutomationDraft(accountId)
      persisted.current = saved ? draftSignature(saved) : ''
      dispatch({ type: 'reset', value })
      didLoad.current = true
    }, cause => { if (live) { setError(cause instanceof Error ? cause.message : 'Could not load the draft.') } })
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [accountId, api, editId])

  const save = useCallback(async (value: ChatAutomationDraft) => {
    if (saving.current || !connected || !value.accountId) return
    if (draftSignature(value) === persisted.current) { setSaveState('saved'); return }
    saving.current = true
    let savedCurrent = false
    setSaveState('saving'); setError('')
    try {
      const saved = await api.post<ChatAutomationDraft>(value.id ? `chat-automations/${value.id}` : 'chat-automations', value)
      persisted.current = draftSignature(saved)
      const next = latest.current === value ? saved : restoreContent(saved, latest.current)
      latest.current = next
      dispatch({ type: 'sync', value: next })
      setSaveState(draftSignature(next) === persisted.current ? 'saved' : 'saving')
      savedCurrent = true
    } catch (cause) {
      setSaveState('failed'); setError(cause instanceof Error ? cause.message : 'Unable to save this draft.')
    } finally {
      saving.current = false
      if (savedCurrent && draftSignature(latest.current) !== persisted.current) window.setTimeout(() => void save(latest.current), 0)
    }
  }, [api, connected])
  useEffect(() => {
    if (!didLoad.current || loading) return
    if (saving.current) return
    if (draftSignature(draft) === persisted.current) { setSaveState('saved'); return }
    if (!connected || !draft.accountId) { setSaveState('failed'); return }
    setSaveState('saving')
    const timer = window.setTimeout(() => void save(latest.current), 900)
    return () => window.clearTimeout(timer)
  }, [connected, draft, loading, save])

  const addKeyword = (input = keyword) => {
    const next = addKeywords(draft.trigger.keywords, input)
    if (next.length !== draft.trigger.keywords.length) update(value => ({ ...value, trigger: { ...value.trigger, keywords: next } }))
    setKeyword('')
  }
  const editStep = (id: string, next: ChatStep) => update(value => ({ ...value, steps: value.steps.map(step => step.id === id ? next : step) }))
  const moveStep = (index: number, direction: -1 | 1) => update(value => {
    const steps = [...value.steps]; const target = index + direction; [steps[index], steps[target]] = [steps[target], steps[index]]
    return { ...value, steps }
  })
  const publish = async () => {
    if (publishing || saving.current || issues.length || !draft.id || saveState !== 'saved' || draftSignature(draft) !== persisted.current) return
    setPublishing(true)
    setError('')
    try {
      const published = await api.post<ChatAutomationDraft>(`chat-automations/${draft.id}/publish`, { version: draft.version })
      if (published.status !== 'PUBLISHED' || !published.publishedAt) throw new Error('Could not confirm publication.')
      onPublished(published.name)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not publish this automation.') }
    finally { setPublishing(false) }
  }
  const changeStatus = async (action: 'pause' | 'resume') => {
    if (!draft.id) return
    try {
      const saved = await api.post<ChatAutomationDraft>(`chat-automations/${draft.id}/${action}`, {})
      persisted.current = draftSignature(saved); latest.current = saved; dispatch({ type: 'sync', value: saved }); setMoreMenu(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : `Could not ${action} this automation.`) }
  }
  const duplicate = async () => {
    if (!draft.id) return
    try {
      const saved = await api.post<ChatAutomationDraft>(`chat-automations/${draft.id}/duplicate`, {})
      persisted.current = draftSignature(saved); latest.current = saved; dispatch({ type: 'reset', value: saved }); setMoreMenu(false)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not duplicate this automation.') }
  }
  const remove = async () => {
    if (!draft.id || !window.confirm(`Delete “${draft.name}”? This cannot be undone.`)) return
    try { await api.post(`chat-automations/${draft.id}/delete`, { confirmed: true }); onBack() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete this automation.') }
  }
  const account = connection?.username ? `@${connection.username}` : workspace.name
  const avatar = connection?.profilePictureUrl || '/narrial-logo.png'
  if (loading) return <div className="chat-editor-loading" role="status"><i /><i /><span>Loading chat automation…</span></div>

  if (!didLoad.current) return <div className="chat-editor-alert" role="alert">{error}<button type="button" onClick={onBack}>Back to automations</button></div>

  return <div className={`chat-editor is-${mobileView}`} inert={publishing} aria-busy={publishing}>
    <header className="chat-editor-header">
      <div className="chat-editor-title"><button type="button" aria-label="Back to automations" onClick={onBack}><ArrowLeft /></button><span>Automations <b>/</b> Chat <b>/</b></span>
        {editingName ? <input ref={nameInput} aria-label="Automation name" maxLength={80} value={draft.name} onChange={event => update(value => ({ ...value, name: event.target.value }))} onBlur={() => setEditingName(false)} onKeyDown={event => event.key === 'Enter' && setEditingName(false)} />
          : <button className="chat-editor-name" type="button" onClick={() => setEditingName(true)}>{draft.name || 'Untitled'}</button>}
        <span className={`chat-status is-${draft.status.toLowerCase()}`}>{draft.status === 'PUBLISHED' ? 'Published · Republish edits' : draft.status === 'PAUSED' ? 'Paused' : 'Draft'}</span>
      </div>
      <div className="chat-editor-actions"><span className={`chat-save is-${saveState}`} aria-live="polite">{saveState === 'saving' ? <LoaderCircle /> : saveState === 'failed' ? <CircleAlert /> : <Check />}{saveState === 'saving' ? 'Saving…' : saveState === 'failed' ? 'Unable to save' : 'All changes saved'}</span>
        <button type="button" aria-label="Undo" disabled={!history.past.length} onClick={() => dispatch({ type: 'undo' })}><Undo2 /></button><button type="button" aria-label="Redo" disabled={!history.future.length} onClick={() => dispatch({ type: 'redo' })}><Redo2 /></button>
        <button className="chat-test" type="button" onClick={() => {
          setMobileView('preview')
          requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.chat-phone-composer input')?.select())
        }}><MonitorSmartphone />Test automation</button>
        <button className="chat-publish" type="button" disabled={publishing || Boolean(issues.length) || !draft.id || saveState !== 'saved'} title={issues[0]?.message} onClick={() => void publish()}>{publishing ? 'Publishing…' : 'Publish'}</button>
        <div className="chat-more-wrap"><button type="button" aria-label="More automation actions" aria-expanded={moreMenu} onClick={() => setMoreMenu(value => !value)}><MoreHorizontal /></button>{moreMenu && <div className="chat-more-menu">
          {draft.status === 'PUBLISHED' && <button type="button" onClick={() => void changeStatus('pause')}>Pause automation</button>}
          {draft.status === 'PAUSED' && <button type="button" onClick={() => void changeStatus('resume')}>Resume automation</button>}
          <button type="button" disabled={!draft.id || saveState !== 'saved'} onClick={() => void duplicate()}><Copy />Duplicate</button>
          <button className="is-danger" type="button" disabled={!draft.id} onClick={() => void remove()}><Trash2 />Delete</button>
        </div>}</div>
      </div>
    </header>
    {error && <div className="chat-editor-alert" role="alert"><CircleAlert /><span>{error}</span>{saveState === 'failed' && <button type="button" onClick={() => void save(draft)}>Retry</button>}<button type="button" aria-label="Dismiss" onClick={() => setError('')}><X /></button></div>}
    <div className="chat-mobile-tabs" role="tablist"><button role="tab" aria-selected={mobileView === 'builder'} onClick={() => setMobileView('builder')}>Builder</button><button role="tab" aria-selected={mobileView === 'preview'} onClick={() => setMobileView('preview')}>Preview</button></div>
    <div className="chat-editor-layout">
      <div className="chat-builder">
        <section className="chat-trigger" aria-labelledby="chat-trigger-title"><div className="chat-trigger-heading"><span><Sparkles /></span><div><small>Conversation trigger</small><h1 id="chat-trigger-title">What starts this conversation?</h1><p>Choose the messages that should wake this automation up.</p></div></div>
          <label className="chat-account"><span>Instagram account</span><div><img src={avatar} alt="" /><strong>{connected ? account : 'No account connected'}</strong><small>{connected ? 'Connected to this workspace' : 'Connect Instagram in Settings before publishing'}</small><ChevronDown /></div></label>
          <fieldset className="chat-match"><legend>Match incoming messages</legend><select aria-label="Match incoming messages" value={draft.trigger.mode} onChange={event => update(value => ({ ...value, trigger: { ...value.trigger, mode: event.target.value as ChatAutomationDraft['trigger']['mode'] } }))}>
            <option value="exact">Exact match</option><option value="contains">Contains keyword</option><option value="starts_with">Starts with keyword</option><option value="any">Any incoming message</option>
          </select><label className="chat-check"><input type="checkbox" checked={draft.trigger.caseInsensitive} onChange={event => update(value => ({ ...value, trigger: { ...value.trigger, caseInsensitive: event.target.checked } }))} />Ignore uppercase and lowercase</label></fieldset>
          {draft.trigger.mode !== 'any' && <div className="chat-keywords"><label htmlFor="chat-keyword-input">Keywords</label><div className="chat-keyword-box">{draft.trigger.keywords.map(value => <span key={value}>{value}<button type="button" aria-label={`Remove ${value}`} onClick={() => update(current => ({ ...current, trigger: { ...current.trigger, keywords: current.trigger.keywords.filter(item => item !== value) } }))}><X /></button></span>)}<input id="chat-keyword-input" value={keyword} placeholder={draft.trigger.keywords.length ? 'Add another…' : 'Type a keyword…'} onChange={event => { const value = event.target.value; if (value.includes(',')) addKeyword(value); else setKeyword(value) }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); addKeyword() } }} onBlur={() => addKeyword()} /></div><small>Press Enter or comma after each keyword. Empty and duplicate keywords are ignored.</small></div>}
        </section>
        <div className="chat-flow-line" aria-hidden="true" />
        <section className="chat-steps" aria-label="Conversation steps">{draft.steps.map((step, index) => <MessageStep key={step.id} step={step} index={index} steps={draft.steps} canDelete={draft.steps.length > 1}
          onChange={next => editStep(step.id, next)} onDuplicate={() => update(value => ({ ...value, steps: [...value.steps.slice(0, index + 1), duplicateStep(step), ...value.steps.slice(index + 1)] }))}
          onDelete={() => update(value => ({ ...value, steps: value.steps.filter(item => item.id !== step.id).map(item => ({ ...item, choices: item.choices.filter(choice => choice.target !== step.id) })) }))}
          onMove={direction => moveStep(index, direction)} />)}</section>
        <div className="chat-add-step-wrap"><button className="chat-add-step" type="button" aria-expanded={stepMenu} onClick={() => setStepMenu(value => !value)}><Plus />Add step<ChevronDown /></button>{stepMenu && <div className="chat-step-menu">
          <button type="button" onClick={() => { update(value => ({ ...value, steps: [...value.steps, newTextStep()] })); setStepMenu(false) }}><MessageCircle /><span><strong>Text message</strong><small>Send an Instagram DM</small></span></button>
          {([[ImageIcon, 'Image message'], [Link2, 'Website link'], [Clock3, 'Time delay'], [Bot, 'AI response'], [UserRoundCheck, 'Human handoff']] as const).map(([Icon, label]) => <button type="button" disabled title="Backend execution is not available yet" key={label}><Icon /><span><strong>{label}</strong><small>Coming soon</small></span></button>)}
        </div>}</div>
        {issues.length > 0 && <section className="chat-validation" aria-live="polite"><CircleAlert /><div><strong>{issues.length} item{issues.length === 1 ? '' : 's'} to fix before publishing</strong>{issues.slice(0, 3).map(issue => <p key={issue.field}>{issue.message}</p>)}</div></section>}
      </div>
      <ChatPreview draft={draft} account={account} avatar={avatar} />
    </div>
  </div>
}
