import type { ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BarChart3, BookOpen, Bot, Check, ChevronDown, CircleHelp, ContactRound, Download, Gift, Home, PanelLeftClose, Plus, Settings, Sparkles, Zap } from 'lucide-react'
import { bootstrapWorkspace, disconnectInstagramConnection, getCurrentWorkspace, getInstagramConnection, startInstagramConnection, type InstagramConnection, type Workspace } from './instagram-connection'
import { InstagramConnectionCard, type ConnectionState } from './InstagramConnectionCard'
import { DashboardHome, type DashboardSummary, type MetricRange } from './DashboardHome'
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

export function WorkspaceRail({ connection }: { connection: InstagramConnection | null }) {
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
    <button className="dash-help-orb" type="button" aria-label="Open navigation"><span /></button>
  </aside>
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
  const utilities = [[Sparkles, "What's new"], [Settings, 'Settings'], [BookOpen, 'Documentation'], [Download, 'Install app'], [CircleHelp, 'Help and support']] as const
  return <aside className={`dash-sidebar${collapsed ? ' is-collapsed' : ''}`}><button className="dash-account" type="button"><span><strong>{workspace?.name ?? 'Narrial AI'}</strong><small>{connection ? `@${connection.username ?? connection.externalAccountId}` : checking ? 'Checking Instagram...' : 'No account connected'}</small></span><ChevronDown /></button><nav className="dash-nav" aria-label="Workspace navigation">{links.map(([Icon, label, target]) => {
    const comingSoon = label === 'AI Agents'
    return <button className={comingSoon ? 'is-coming-soon' : page === target ? 'is-active' : ''} type="button" aria-current={!comingSoon && page === target ? 'page' : undefined} disabled={comingSoon} title={comingSoon ? 'Coming soon' : undefined} onClick={comingSoon ? undefined : () => onPageChange(target)} key={label}><Icon /><span>{label}</span>{comingSoon && <b>Soon</b>}</button>
  })}<button type="button" disabled title="Coming soon"><Gift /><span>Refer and earn</span></button></nav><div className="dash-sidebar-bottom">{workspace && <QueueState {...queue} />}<nav className="dash-nav dash-nav--utility" aria-label="Support and settings">{utilities.map(([Icon, label]) => label === 'Settings'
    ? <button className={page === 'settings' ? 'is-active' : ''} type="button" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => onPageChange('settings')} key={label}><Icon /><span>{label}</span></button>
    : <button type="button" disabled title="Coming soon" key={label}><Icon /><span>{label}</span></button>)}</nav>{profile && <div className="dash-user" aria-label="Signed-in user account">{profile}</div>}</div></aside>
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
  const [collapsed, setCollapsed] = useState(() => (isCommentEditorRoute() || isStoryEditorRoute() || isChatEditorRoute()) && window.matchMedia('(max-width: 820px)').matches)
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
  const dashboard = useSalesRead<DashboardSummary & QueueSummary>(api,
    showMetrics ? `summary?range=${range}&include=automations` : null, revision, true)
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
    if ((target === 'automation-editor' || target === 'story-editor' || target === 'chat-editor') && window.matchMedia('(max-width: 820px)').matches) setCollapsed(true)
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

  return <div className={`dash-workspace${collapsed ? ' dash-workspace--collapsed' : ''}${workspace ? ' dash-workspace--sales' : ''}${page === 'story-editor' ? ' dash-workspace--story-editor' : ''}${page === 'chat-editor' ? ' dash-workspace--chat-editor' : ''}`} aria-label="Narrial workspace">
    <WorkspaceRail connection={connection} />
    <Sidebar collapsed={collapsed} page={page === 'story-editor' || page === 'automation-editor' || page === 'chat-editor' ? 'automations' : page} profile={profile} connection={connection} workspace={workspace} queue={showMetrics ? dashboard : queue} checking={connectionState === 'loading'} onPageChange={navigate} />
    <main className="dash-main">
      <button className="dash-collapse" type="button" aria-label="Collapse sidebar" aria-pressed={collapsed} onClick={() => setCollapsed(value => !value)}><PanelLeftClose /></button>
      {page === 'settings' ? <SettingsScreen account={account} workspace={workspace} connection={connection}
        connectionState={connectionState} connectionError={error} onConnect={connectInstagram} onDisconnect={disconnectInstagram} />
        : page === 'home' ? <section className="sales-panel sales-panel--home" aria-label="Workspace overview">
          <DashboardHome {...metrics} workspace={workspace} setup={setup} onPageChange={navigate} onNewAutomation={openNewAutomation} />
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
