import { useEffect, useRef, useState, type ComponentType } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Blocks,
  Flame,
  LayoutTemplate,
  Sparkles,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'

export type AutomationOptionId = 'comments' | 'stories' | 'messages' | 'flow'
type AutomationCategory = 'popular' | 'all' | 'ai' | 'templates'

type AutomationOption = {
  id: AutomationOptionId
  title: string
  description: string
  categories: AutomationCategory[]
  trigger: string
  action: string
}

export const automationOptions: AutomationOption[] = [
  {
    id: 'comments',
    title: 'Post & Reel Comments',
    description: 'Reply publicly or by DM on one post or all posts and Reels.',
    categories: ['popular', 'all', 'templates'],
    trigger: 'A customer comments on a post or reel',
    action: 'Send a private message, a public reply, or both',
  },
  {
    id: 'stories',
    title: 'Story Replies',
    description: 'Send an automatic DM when someone replies to your story.',
    categories: ['popular', 'all', 'templates'],
    trigger: 'A customer replies to a story',
    action: 'Open a direct conversation with a tailored reply',
  },
  {
    id: 'messages',
    title: 'Incoming Messages',
    description: 'Respond automatically to keywords in direct messages.',
    categories: ['popular', 'all', 'templates'],
    trigger: 'An incoming message contains a chosen keyword',
    action: 'Send the matching reply instantly',
  },
  {
    id: 'flow',
    title: 'Visual Flow Builder',
    description: 'Coming soon. Preview multi-step workflows.',
    categories: ['popular', 'all', 'ai'],
    trigger: 'Choose any supported customer action',
    action: 'Connect messages, conditions, and follow-up steps',
  },
]

export function filterAutomationOptions(category: AutomationCategory) {
  return automationOptions.filter(option => option.categories.includes(category))
}

const categories: { id: AutomationCategory; label: string; icon: ComponentType<{ 'aria-hidden'?: boolean }> }[] = [
  { id: 'popular', label: 'Popular', icon: Flame },
  { id: 'all', label: 'All triggers', icon: Zap },
  { id: 'ai', label: 'Build with AI', icon: WandSparkles },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
]

function AutomationIllustration({ type }: { type: AutomationOptionId }) {
  if (type === 'comments') return <div className="automation-card-art is-comments" aria-hidden="true">
    <span className="automation-post"><i /><i /><i /></span>
    <span className="automation-comment">Love this! <b>♥</b></span>
    <span className="automation-reply">Thanks! Check your DMs <b>✓</b></span>
  </div>

  if (type === 'stories') return <div className="automation-card-art is-stories" aria-hidden="true">
    <span className="automation-story"><i /><i /></span>
    <span className="automation-reaction">🔥</span>
    <span className="automation-story-message">Sent you the details</span>
  </div>

  if (type === 'messages') return <div className="automation-card-art is-messages" aria-hidden="true">
    <span className="automation-inbox-line"><i /><i /></span>
    <span className="automation-typing"><i /><i /><i /></span>
    <span className="automation-message-reply">Here’s your guide <b>↗</b></span>
  </div>

  return <div className="automation-card-art is-flow" aria-hidden="true">
    <svg viewBox="0 0 300 132" preserveAspectRatio="none"><path d="M57 67H112C128 67 128 33 145 33H181M112 67C128 67 128 101 145 101H181M218 33H244M218 101H244" /></svg>
    <span className="flow-node is-start"><Zap /></span>
    <span className="flow-node is-branch-one" />
    <span className="flow-node is-branch-two" />
    <span className="flow-node is-end-one" />
    <span className="flow-node is-end-two" />
  </div>
}

function AutomationCard({ option, selected, disabled, onSelect }: { option: AutomationOption; selected: boolean; disabled: boolean; onSelect: (option: AutomationOption) => void }) {
  return <button className={`automation-option-card${selected ? ' is-selected' : ''}`} type="button" disabled={disabled} onClick={() => onSelect(option)} aria-label={`Choose ${option.title}`}>
    <AutomationIllustration type={option.id} />
    <span className="automation-option-copy"><strong>{option.title}</strong><small>{option.description}</small></span>
    <span className="automation-option-arrow" aria-hidden="true"><ArrowRight /></span>
  </button>
}

function ConfigurationHandoff({ option, onBack, onContinue }: { option: AutomationOption; onBack: () => void; onContinue?: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])

  return <div className="automation-config-view">
    <button className="automation-config-back" type="button" onClick={onBack}><ArrowLeft />All automations</button>
    <div className="automation-config-layout">
      <div className="automation-config-preview"><AutomationIllustration type={option.id} /></div>
      <div className="automation-config-copy">
        <span className="automation-config-eyebrow"><Sparkles />{onContinue ? 'Selected automation' : 'Setup preview'}</span>
        <h2 id="new-automation-title" ref={heading} tabIndex={-1}>{onContinue ? `Set up ${option.title}` : option.title}</h2>
        <p>{option.description}</p>
        <dl className="automation-config-summary">
          <div><dt><Zap />When this happens</dt><dd>{option.trigger}</dd></div>
          <div><dt><Blocks />Narrial will</dt><dd>{option.action}</dd></div>
        </dl>
        {onContinue ? <button className="automation-config-continue" type="button" onClick={onContinue}>Continue setup <ArrowRight /></button>
          : <p>This automation’s setup is currently unavailable.</p>}
      </div>
    </div>
  </div>
}

export function AutomationSelectionModal({ onClose, onSelect }: { onClose: () => void; onSelect?: (option: AutomationOptionId) => void }) {
  const dialog = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const activeCategoryButton = useRef<HTMLButtonElement>(null)
  const [category, setCategory] = useState<AutomationCategory>('popular')
  const [selected, setSelected] = useState<AutomationOption | null>(null)
  const [committing, setCommitting] = useState<AutomationOptionId | null>(null)
  const [closing, setClosing] = useState(false)
  const pending = useRef<number | null>(null)
  const options = filterAutomationOptions(category)
  useEffect(() => () => { if (pending.current !== null) window.clearTimeout(pending.current) }, [])

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButton.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') return onClose()
      if (event.key !== 'Tab' || !dialog.current) return
      const focusable = [...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [onClose])

  const commit = (id: AutomationOptionId) => {
    if (!onSelect || pending.current !== null) return
    setCommitting(id)
    setClosing(true)
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180
    pending.current = window.setTimeout(() => { onSelect(id); onClose() }, duration)
  }
  const choose = (option: AutomationOption) => {
    if ((option.id === 'comments' || option.id === 'stories') && onSelect) commit(option.id)
    else setSelected(option)
  }
  const currentCategory = categories.find(item => item.id === category)?.label ?? 'Automations'
  return <div className={`automation-dialog-backdrop${closing ? ' is-closing' : ''}`} role="presentation" onMouseDown={event => event.target === event.currentTarget && !committing && onClose()}>
    <section ref={dialog} className={`automation-dialog automation-selection-dialog${selected ? ' is-configuring' : ''}`} role="dialog" aria-modal="true" aria-labelledby="new-automation-title">
      <button ref={closeButton} className="automation-dialog-close" type="button" aria-label="Close new automation dialog" onClick={onClose}><X /></button>
      {selected ? <ConfigurationHandoff option={selected} onBack={() => {
        setSelected(null)
        window.requestAnimationFrame(() => activeCategoryButton.current?.focus())
      }} onContinue={selected.id === 'flow' ? undefined : onSelect && (() => commit(selected.id))} /> : <>
        <aside className="automation-dialog-sidebar" aria-label="Automation library">
          <nav aria-label="Automation categories">
            {categories.map(({ id, label, icon: Icon }) => {
              const isActive = category === id
              return <button
                key={id}
                ref={isActive ? activeCategoryButton : null}
                className={isActive ? 'is-active' : undefined}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setCategory(id)}
              >
                <Icon aria-hidden={true} /><span>{label}</span>
              </button>
            })}
          </nav>
        </aside>
        <div className="automation-dialog-content">
          <header><span className="automation-dialog-kicker">Automation library</span><h2 id="new-automation-title">{currentCategory}</h2><p>Choose how a customer starts the conversation.</p></header>
          <div className="automation-options-grid" key={category}>
            {options.map(option => <AutomationCard option={option} selected={committing === option.id} disabled={Boolean(committing)} onSelect={choose} key={option.id} />)}
          </div>
        </div>
      </>}
    </section>
  </div>
}
