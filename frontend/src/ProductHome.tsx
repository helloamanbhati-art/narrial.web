import type { CSSProperties, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BarChart3, BookOpen, Bot, Check, ChevronDown, ContactRound, Download, Gift, Home, Menu, Plus, Settings, Sparkles, Zap } from 'lucide-react'
import { SupportContacts } from './SupportContacts'
import { WhatsNewDialog } from './WhatsNewDialog'
import { bootstrapWorkspace, disconnectInstagramConnection, getCurrentWorkspace, getInstagramConnection, startInstagramConnection, type InstagramConnection, type Workspace } from './instagram-connection'
import { InstagramConnectionCard, type ConnectionState } from './InstagramConnectionCard'
import { DashboardHome, type DashboardSummary, type MetricRange } from './DashboardHome'
import { useAutomationCovers } from './AutomationCover'
import { useSalesRead } from './use-sales-read'
import { clearInstagramConnectionIntent, hasInstagramConnectionIntent } from './connection-intent'
import { SalesWorkspace } from './SalesWorkspace'
import { salesApi } from './sales-api'
import { AutomationsScreen as AutomationManagementScreen } from './AutomationsScreen'
import { AutomationSelectionModal, type AutomationOptionId } from './AutomationSelectionModal'
import { ContactsScreen } from './ContactsScreen'
import { StatsScreen } from './StatsScreen'
import { SettingsScreen, type SettingsAccount } from './SettingsScreen'

export type WorkspacePage = 'home' | 'automations' | 'automation-editor' | 'story-editor' | 'chat-editor' | 'stats' | 'catalog' | 'inbox' | 'settings'

function isStoryEditorRoute() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('automation') === 'story-reply'
}
function isCommentEditorRoute() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('automation') === 'comment'
}
function isChatEditorRoute() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('automation') === 'chat'
}
type QueueSummary = { contactCount: number; queue: { pending: number; processing: number; failed: number }; lastUpdated: string }

export const calculateRate = (numerator: number, denominator: number) => denominator > 0 ? numerator / denominator * 100 : 0
export const percentagePointChange = (current: number, previous: number) => Number((current - previous).toFixed(2))

const mobileLayout = '(max-width: 820px)'
const minSidebar = 196
const maxSidebar = 320

function defaultWidth() {
  if (typeof window === 'undefined' || !window.matchMedia) return 220
  if (window.matchMedia(mobileLayout).matches) return 0
  return window.matchMedia('(max-width: 1000px)').matches ? 205 : 220
}

export function sidebarWheelStep(event: Pick<WheelEvent, 'ctrlKey' | 'metaKey' | 'deltaX' | 'deltaY' | 'deltaMode'>) {
  if (event.ctrlKey || event.metaKey) return 0
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : -event.deltaY
  if (!delta) return 0
  const step = event.deltaMode === 0 ? Math.min(32, Math.ceil(Math.abs(delta) / 3)) : 24
  return Math.sign(delta) * step
}

function SidebarEdge({ width, resize }: { width: number; resize: (width: number) => void }) {
  const edge = useRef<HTMLDivElement>(null)
  const dragOffset = useRef(0)

  useEffect(() => {
    const node = edge.current
    if (!node) return
    // Only the edge resizes. Leave the menu's native vertical scrolling and browser zoom alone.
    const wheel = (event: WheelEvent) => {
      const step = sidebarWheelStep(event)
      if (!step) return
      event.preventDefault()
      resize(width + step)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [resize, width])

  return <div ref={edge} className="dash-sidebar-edge" role="separator" tabIndex={0}
    aria-label="Resize sidebar" aria-controls="workspace-sidebar" aria-orientation="vertical"
    aria-valuemin={0} aria-valuemax={maxSidebar} aria-valuenow={width}
    title="Scroll or drag to resize the sidebar"
    onPointerDown={event => {
      if (event.button !== 0) return
      dragOffset.current = event.clientX - width
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      const size = Math.round(event.clientX - dragOffset.current)
      resize(size < minSidebar / 2 ? 0 : Math.max(minSidebar, size))
    }}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft') resize(width - 16)
      else if (event.key === 'ArrowRight') resize(width + 16)
      else if (event.key === 'Home') resize(0)
      else if (event.key === 'End') resize(maxSidebar)
      else if (event.key === 'Enter') resize(width ? 0 : defaultWidth())
      else return
      event.preventDefault()
    }} />
}

export function WorkspaceRail({ connection, expanded, onToggle }: {
  connection: InstagramConnection | null; expanded?: boolean; onToggle?: () => void
}) {
  const [failedPictureUrl, setFailedPictureUrl] = useState<string | null>(null)
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
  const pictureUrl = connected ? connection.profilePictureUrl : null
  const profilePicture = pictureUrl && pictureUrl !== failedPictureUrl ? pictureUrl : null
  const label = connected ? `Narrial workspace, Instagram @${connection.username ?? connection.externalAccountId}` : 'Narrial workspace'

  return <aside className="dash-rail" aria-label="Workspace switcher">
    <span className="dash-active-rail" />
    <button className={`dash-workspace-logo${profilePicture ? ' has-profile-picture' : ''}`} type="button" aria-label={label}>
      {profilePicture
        ? <img src={profilePicture} alt="" referrerPolicy="no-referrer" onError={() => setFailedPictureUrl(profilePicture)} />
        : <img src="/narrial-logo.png" alt="" />}
      <span className="dash-workspace-platform" aria-hidden="true">
        <img src="/instagram-logo.png" alt="" />
      </span>
    </button>
    <button className="dash-rail-add" type="button" aria-label="Add workspace"><Plus /></button>
    <button className="dash-help-orb" type="button" aria-label={expanded ? "Close navigation" : "Open navigation"}
      aria-controls="workspace-sidebar" aria-expanded={expanded} onClick={onToggle}><span /></button>
  </aside>
}

export function MobileNavigation({ page, expanded, onNavigate, onToggle }: {
  page: WorkspacePage; expanded: boolean; onNavigate: (page: WorkspacePage) => void; onToggle: () => void
}) {
  const items = [[Home, 'Home', 'home'], [Zap, 'Automations', 'automations'],
    [ContactRound, 'Contacts', 'inbox'], [BarChart3, 'Stats', 'stats']] as const
  const activePage = ['story-editor', 'automation-editor', 'chat-editor'].includes(page) ? 'automations' : page
  return <nav className="dash-mobile-nav" aria-label="Mobile workspace navigation">
    {items.map(([Icon, label, target]) => <button key={target} type="button"
      aria-current={activePage === target ? 'page' : undefined} onClick={() => onNavigate(target)}>
      <Icon aria-hidden="true" /><span>{label}</span>
    </button>)}
    <button type="button" aria-controls="workspace-sidebar" aria-expanded={expanded}
      aria-label={expanded ? 'Close menu' : 'Open menu'} onClick={onToggle}>
      <Menu aria-hidden="true" /><span>Menu</span>
    </button>
  </nav>
}

type QueueResult = { data?: QueueSummary; error: string }

function QueueState({ data: summary, error }: QueueResult) {
  const queue = summary?.queue
  const count = queue ? queue.pending + queue.processing + queue.failed : 0
  const state = error ? 'Queue status unavailable' : !queue ? 'Checking queue' : queue.failed ? 'Needs attention'
    : queue.processing ? 'Processing' : queue.pending ? 'Queued work' : 'All caught up'
  const detail = error ? 'Open Sales activity and retry.' : !queue ? 'Loading current work…'
    : queue.failed ? `${queue.failed} failed ${queue.failed === 1 ? 'action' : 'actions'}`
      : queue.processing ? `${queue.processing} ${queue.processing === 1 ? 'action' : 'actions'} processing`
        : queue.pending ? `${queue.pending} ${queue.pending === 1 ? 'item' : 'items'} waiting`
          : 'No pending or failed actions'
  return <><section className={`dash-queue${queue?.failed ? ' dash-queue--failed' : ''}`} aria-label="Automation queue" aria-live="polite">
    <header><i />{state}<b>{queue && !error ? count : '—'}</b></header><div><span><Check /></span><p><strong>{detail}</strong>
      <small>{summary ? `Updated ${new Date(summary.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Uses persisted delivery state'}</small></p></div>
  </section>
    {summary && !error && summary.contactCount != null && <section className="dash-plan" aria-label="Workspace contacts">
      <header><strong>Contacts</strong><span>{summary.contactCount.toLocaleString()}</span></header>
    </section>}
  </>
}

function Sidebar({ collapsed, page, profile, connection, workspace, queue, checking, onPageChange }: { collapsed: boolean; page: WorkspacePage; profile?: ReactNode; connection: InstagramConnection | null; workspace: Workspace | null; queue: QueueResult; checking: boolean; onPageChange: (page: WorkspacePage) => void }) {
  const links = [[Home, 'Home', 'home'], [Zap, 'Automations', 'automations'], [Bot, 'AI Agents', 'catalog'], [ContactRound, 'Contacts', 'inbox'], [BarChart3, 'Stats', 'stats']] as const
  const [showUpdates, setShowUpdates] = useState(false)
  const openWebsite = () => {
    onPageChange('home')
    requestAnimationFrame(() => {
      const card = document.querySelector('.dash-website')
      card?.scrollIntoView({ block: 'center' })
      card?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
    })
  }
  return <><aside id="workspace-sidebar" className={`dash-sidebar${collapsed ? ' is-collapsed' : ''}`}><button className="dash-account" type="button"><span><strong>{workspace?.name ?? 'Narrial AI'}</strong><small>{connection ? `@${connection.username ?? connection.externalAccountId}` : checking ? 'Checking Instagram...' : 'No account connected'}</small></span><ChevronDown /></button><nav className="dash-nav" aria-label="Workspace navigation">{links.map(([Icon, label, target]) => {
    const comingSoon = label === 'AI Agents'
    return <button className={comingSoon ? 'is-coming-soon' : page === target ? 'is-active' : ''} type="button" aria-current={!comingSoon && page === target ? 'page' : undefined} disabled={comingSoon} title={comingSoon ? 'Coming soon' : undefined} onClick={comingSoon ? undefined : () => onPageChange(target)} key={label}><Icon /><span>{label}</span>{comingSoon && <b>Soon</b>}</button>
  })}<button type="button" disabled title="Coming soon"><Gift /><span>Refer and earn</span></button></nav><div className="dash-sidebar-bottom">{workspace && <QueueState {...queue} />}<nav className="dash-nav dash-nav--utility" aria-label="Support and settings">
    <button type="button" aria-haspopup="dialog" onClick={() => setShowUpdates(true)}><Sparkles /><span>What's new</span></button>
    <button className={page === 'settings' ? 'is-active' : ''} type="button" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => onPageChange('settings')}><Settings /><span>Settings</span></button>
    <a href="/docs/?from=dashboard" target="_blank" rel="noopener"><BookOpen /><span>Documentation</span></a>
    <button type="button" disabled title="Coming soon"><Download /><span>Install app</span></button>
    {!collapsed && <SupportContacts />}
  </nav>{profile && <div className="dash-user" aria-label="Signed-in user account">{profile}</div>}</div>
  </aside>
    {showUpdates && <WhatsNewDialog onClose={() => setShowUpdates(false)} onConnect={workspace?.role === 'OWNER' ? openWebsite : undefined} />}
  </>
}

const noToken = async () => null

export function ProductHome({ profile, account, initialPage = 'home', initialError = null, getToken = noToken }: {
  profile?: ReactNode
  account?: SettingsAccount
  initialPage?: WorkspacePage
  initialError?: string | null
  getToken?: () => Promise<string | null>
}) {
  const [range, setRange] = useState<MetricRange>('7d')
  const [sidebarWidth, setSidebarWidth] = useState(defaultWidth)
  const collapsed = sidebarWidth === 0
  const toggleNavigation = () => setSidebarWidth(collapsed ? defaultWidth() || 240 : 0)
  const resize = useCallback((size: number) => {
    setSidebarWidth(previous => {
      if (size <= 0 || (previous === minSidebar && size < minSidebar)) return 0
      return Math.max(minSidebar, Math.min(size, maxSidebar))
    })
  }, [])
  useEffect(() => {
    const mobile = window.matchMedia(mobileLayout)
    const reset = () => setSidebarWidth(defaultWidth())
    const escape = (event: KeyboardEvent) => {
      if (mobile.matches && event.key === 'Escape') setSidebarWidth(0)
    }
    mobile.addEventListener('change', reset)
    window.addEventListener('keydown', escape)
    return () => {
      mobile.removeEventListener('change', reset)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const [page, setPage] = useState<WorkspacePage>(() => isCommentEditorRoute() ? 'automation-editor' : isStoryEditorRoute() ? 'story-editor' : isChatEditorRoute() ? 'chat-editor' : initialPage)
  const [showNewAutomation, setShowNewAutomation] = useState(false)
  const openNewAutomation = () => setShowNewAutomation(true)
  const closeNewAutomation = useCallback(() => setShowNewAutomation(false), [])
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [connection, setConnection] = useState<InstagramConnection | null>(null)
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading')
  const [revision, setRevision] = useState(0)
  const [workspaceAttempt, setWorkspaceAttempt] = useState(0)
  const api = useMemo(() => workspace && salesApi(workspace, getToken), [workspace, getToken])
  const showMetrics = page === 'home' || page === 'stats'
  const activity = page === 'stats' ? `&activity=1&timeZone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}` : ''
  const dashboard = useSalesRead<DashboardSummary & QueueSummary>(api,
    showMetrics ? `summary?range=${range}&include=automations${activity}` : null, revision, true)
  const latestMedia = useAutomationCovers(api, connection?.state === 'ACTIVE' && !connection.requiresReauthorization ? connection.externalAccountId : null, page === 'home' ? dashboard.data?.automations.slice(0, 1) : undefined)
  const queue = useSalesRead<QueueSummary>(api, showMetrics ? null : 'queue', 0, true)
  const [error, setError] = useState<string | null>(initialError)
  const resumedInstagramIntent = useRef(false)

  const navigate = (target: WorkspacePage, editId?: string) => {
    if ((target === 'automation-editor') !== isCommentEditorRoute() || (target === 'story-editor') !== isStoryEditorRoute() || (target === 'chat-editor') !== isChatEditorRoute()) {
      const url = new URL(window.location.href)
      if (target === 'automation-editor') url.searchParams.set('automation', 'comment')
      else if (target === 'story-editor') url.searchParams.set('automation', 'story-reply')
      else if (target === 'chat-editor') url.searchParams.set('automation', 'chat')
      else url.searchParams.delete('automation')
      if ((target === 'chat-editor' || target === 'automation-editor') && editId) url.searchParams.set('editId', editId)
      else url.searchParams.delete('editId')
      window.history.pushState(window.history.state, '', url)
    }
    if (window.matchMedia(mobileLayout).matches) setSidebarWidth(0)
    setPage(target)
  }
  const createAutomation = (type: AutomationOptionId) => {
    if (type === 'stories') navigate('story-editor')
    if (type === 'comments') navigate('automation-editor')
    if (type === 'messages') navigate('chat-editor')
  }

  useEffect(() => {
    const restorePage = () => setPage(current => isCommentEditorRoute() ? 'automation-editor' : isStoryEditorRoute() ? 'story-editor' : isChatEditorRoute() ? 'chat-editor' : ['story-editor', 'chat-editor', 'automation-editor'].includes(current) ? 'automations' : current)
    window.addEventListener('popstate', restorePage)
    return () => window.removeEventListener('popstate', restorePage)
  }, [])

  useEffect(() => {
    let active = true
    void getCurrentWorkspace(getToken).then(async current => {
      if (!active) return
      const readyWorkspace = current ?? await bootstrapWorkspace(getToken)
      if (!active) return
      setWorkspace(readyWorkspace)
      const readyConnection = await getInstagramConnection(readyWorkspace.id, getToken)
      if (active) setConnection(readyConnection)
    }).catch(reason => active && setError(reason instanceof Error ? reason.message : 'Unable to load Instagram connection.'))
      .finally(() => active && setConnectionState('ready'))
    return () => { active = false }
  }, [getToken, workspaceAttempt])

  useEffect(() => {
    if (connectionState !== 'ready' || !workspace || (connection && !connection.requiresReauthorization)) return
    if (resumedInstagramIntent.current || !hasInstagramConnectionIntent()) return
    resumedInstagramIntent.current = true
    clearInstagramConnectionIntent()
    void connectInstagram()
  }, [connection, connectionState, workspace])

  async function connectInstagram() {
    if (workspace?.role !== 'OWNER' || connectionState !== 'ready') return
    setError(null)
    setConnectionState('connecting')
    try { window.location.assign(await startInstagramConnection(workspace.id, getToken)) }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to open Instagram.')
      setConnectionState('ready')
    }
  }

  async function disconnectInstagram() {
    if (workspace?.role !== 'OWNER' || !connection || connectionState !== 'ready') return
    setError(null)
    setConnectionState('disconnecting')
    try {
      await disconnectInstagramConnection(workspace.id, getToken)
      clearInstagramConnectionIntent()
      setConnection(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to disconnect Instagram.')
    } finally {
      setConnectionState('ready')
    }
  }

  const summary = dashboard.data?.range === range ? dashboard.data : undefined
  const metricsError = workspace ? dashboard.error : error && connectionState === 'ready' ? error : ''
  const metrics = {
    summary, range, onRangeChange: setRange, loading: !summary && !metricsError, error: metricsError,
    onRetry: () => {
      if (workspace) setRevision(value => value + 1)
      else {
        setError(null)
        setConnectionState('loading')
        setWorkspaceAttempt(value => value + 1)
      }
    },
  }
  const setup = (workspace && connectionState !== 'loading' && (connection?.state !== 'ACTIVE' || connection.requiresReauthorization || error))
    || (!workspace && error && connectionState === 'loading')
    ? <InstagramConnectionCard workspace={workspace} connection={connection} state={connectionState} error={error}
        onConnect={connectInstagram} onDisconnect={disconnectInstagram} /> : undefined

  return <div className={`dash-workspace${workspace ? ' dash-workspace--sales' : ''}${page === 'story-editor' ? ' dash-workspace--story-editor' : ''}${page === 'chat-editor' ? ' dash-workspace--chat-editor' : ''}`} aria-label="Narrial workspace" style={{ '--sidebar-width': sidebarWidth + 'px' } as CSSProperties}>
    <WorkspaceRail connection={connection} expanded={!collapsed}
      onToggle={toggleNavigation} />
    <MobileNavigation page={page} expanded={!collapsed} onNavigate={navigate} onToggle={toggleNavigation} />
    {!collapsed && <button type="button" className="dash-mobile-scrim" aria-label="Dismiss navigation" onClick={() => setSidebarWidth(0)} />}
    <Sidebar collapsed={collapsed} page={page === 'story-editor' || page === 'automation-editor' || page === 'chat-editor' ? 'automations' : page} profile={profile} connection={connection} workspace={workspace} queue={showMetrics ? dashboard : queue} checking={connectionState === 'loading'} onPageChange={navigate} />
    <SidebarEdge width={sidebarWidth} resize={resize} />
    <main className="dash-main">
      {page === 'settings' ? <SettingsScreen account={account} workspace={workspace} connection={connection}
        connectionState={connectionState} connectionError={error} onConnect={connectInstagram} onDisconnect={disconnectInstagram} />
        : page === 'home' ? <section className="sales-panel sales-panel--home" aria-label="Workspace overview">
          <DashboardHome {...metrics} workspace={workspace} api={api} media={latestMedia} setup={setup} onPageChange={navigate} onNewAutomation={openNewAutomation} />
        </section>
        : page === 'stats' ? <StatsScreen {...metrics} />
        : workspace ? <SalesWorkspace key={workspace.id} page={page}
          editId={isChatEditorRoute() || isCommentEditorRoute() ? new URLSearchParams(window.location.search).get('editId') ?? undefined : undefined}
          workspace={workspace} connection={connection} connectionLoading={connectionState === 'loading'} getToken={getToken}
          onPageChange={navigate} onCreateAutomation={createAutomation} />
        : page === 'inbox' ? <ContactsScreen error={error ?? ''} />
        : page === 'automations' ? <AutomationManagementScreen loading={!error} error={error ?? ''} /> : page === 'story-editor' && !error
          ? <div className="builder-media-skeleton is-story" role="status" aria-label="Loading Instagram account"><i /><i /><i /></div>
          : <p role="status">{error ?? 'Loading workspace…'}</p>}
      {showNewAutomation && <AutomationSelectionModal onClose={closeNewAutomation} onSelect={createAutomation} />}
    </main>
  </div>
}
