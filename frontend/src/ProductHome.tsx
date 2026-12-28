import type { ReactNode } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, BookOpen, Bot, Check, ChevronDown, CircleHelp, ContactRound, Download, Gift, Home, PanelLeftClose, Plus, Settings, Sparkles, Zap } from 'lucide-react'
import { bootstrapWorkspace, disconnectInstagramConnection, getCurrentWorkspace, getInstagramBusinessProfile, getInstagramConnection, startInstagramConnection, type InstagramBusinessProfile, type InstagramConnection, type Workspace } from './instagram-connection'
import { InstagramConnectionCard, type ConnectionState } from './InstagramConnectionCard'
import { InstagramProfileBuilder, type ProfileBuildState } from './InstagramProfileBuilder'
import { clearInstagramConnectionIntent, hasInstagramConnectionIntent } from './connection-intent'
import { SalesWorkspace } from './SalesWorkspace'
import { salesApi } from './sales-api'
import { AutomationsScreen as AutomationManagementScreen } from './AutomationsScreen'
import { AutomationSelectionModal, type AutomationOptionId } from './AutomationSelectionModal'
import { ContactsScreen } from './ContactsScreen'
import { StatsScreen } from './StatsScreen'
import { SettingsScreen, type SettingsAccount } from './SettingsScreen'

const ranges = ['24 hours', '7 days', '30 days', 'All time'] as const
type Range = typeof ranges[number]
export type WorkspacePage = 'home' | 'automations' | 'automation-editor' | 'story-editor' | 'chat-editor' | 'stats' | 'catalog' | 'inbox' | 'settings'

function isStoryEditorRoute() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('automation') === 'story-reply'
}
function isChatEditorRoute() {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('automation') === 'chat'
}
type AutomationItem = { id: string; name: string; keyword: string; post: string; live: boolean }
type AutomationFilter = 'all' | 'live' | 'paused'
type QueueSummary = { queue: { pending: number; processing: number; failed: number }; lastUpdated: string }

export function filterAutomations<T extends AutomationItem>(items: T[], filter: AutomationFilter, query: string) {
  const normalized = query.trim().toLowerCase()
  return items.filter(item => (filter === 'all' || item.live === (filter === 'live')) && (!normalized || `${item.id} ${item.name} ${item.keyword} ${item.post}`.toLowerCase().includes(normalized)))
}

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

function QueueState({ workspace, getToken }: { workspace: Workspace; getToken: () => Promise<string | null> }) {
  const [summary, setSummary] = useState<QueueSummary | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    const api = salesApi(workspace, getToken)
    const load = () => {
      if (document.visibilityState === 'hidden') return
      void api.get<QueueSummary>('summary?range=24h').then(value => {
        if (active) { setSummary(value); setError(false) }
      }, () => { if (active) setError(true) })
    }
    load()
    const timer = window.setInterval(load, 30_000)
    window.addEventListener('focus', load)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', load) }
  }, [getToken, workspace])

  const queue = summary?.queue
  const count = queue ? queue.pending + queue.processing + queue.failed : 0
  const state = error ? 'Queue status unavailable' : !queue ? 'Checking queue' : queue.failed ? 'Needs attention'
    : queue.processing ? 'Processing' : queue.pending ? 'Queued work' : 'All caught up'
  const detail = error ? 'Open Sales activity and retry.' : !queue ? 'Loading current work…'
    : queue.failed ? `${queue.failed} failed ${queue.failed === 1 ? 'action' : 'actions'}`
      : queue.processing ? `${queue.processing} ${queue.processing === 1 ? 'action' : 'actions'} processing`
        : queue.pending ? `${queue.pending} ${queue.pending === 1 ? 'item' : 'items'} waiting`
          : 'No pending or failed actions'
  return <section className={`dash-queue${queue?.failed ? ' dash-queue--failed' : ''}`} aria-label="Automation queue" aria-live="polite">
    <header><i />{state}<b>{count}</b></header><div><span><Check /></span><p><strong>{detail}</strong>
      <small>{summary ? `Updated ${new Date(summary.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Uses persisted delivery state'}</small></p></div>
  </section>
}

function Sidebar({ collapsed, page, profile, connection, workspace, getToken, onPageChange }: { collapsed: boolean; page: WorkspacePage; profile?: ReactNode; connection: InstagramConnection | null; workspace: Workspace | null; getToken: () => Promise<string | null>; onPageChange: (page: WorkspacePage) => void }) {
  const links = [[Home, 'Home', 'home'], [Zap, 'Automations', 'automations'], [Bot, 'AI Agents', 'catalog'], [ContactRound, 'Contacts', 'inbox'], [BarChart3, 'Stats', 'stats']] as const
  const utilities = [[Sparkles, "What's new"], [Settings, 'Settings'], [BookOpen, 'Documentation'], [Download, 'Install app'], [CircleHelp, 'Help and support']] as const
  return <aside className={`dash-sidebar${collapsed ? ' is-collapsed' : ''}`}><button className="dash-account" type="button"><span><strong>{workspace?.name ?? 'Narrial AI'}</strong><small>{connection ? `@${connection.username ?? connection.externalAccountId}` : 'No account connected'}</small></span><ChevronDown /></button><nav className="dash-nav" aria-label="Workspace navigation">{links.map(([Icon, label, target]) => {
    const comingSoon = label === 'AI Agents'
    return <button className={comingSoon ? 'is-coming-soon' : page === target ? 'is-active' : ''} type="button" aria-current={!comingSoon && page === target ? 'page' : undefined} disabled={comingSoon} title={comingSoon ? 'Coming soon' : undefined} onClick={comingSoon ? undefined : () => onPageChange(target)} key={label}><Icon /><span>{label}</span>{comingSoon && <b>Soon</b>}</button>
  })}<button type="button" disabled title="Coming soon"><Gift /><span>Refer and earn</span></button></nav><div className="dash-sidebar-bottom">{workspace && <QueueState workspace={workspace} getToken={getToken} />}<section className="dash-plan" aria-label="Current plan"><header><strong>Free plan</strong><span>0% used</span></header><p>Contacts <span><b>1</b> / 2,000</span></p><i><b /></i><button type="button"><Sparkles />Upgrade to Pro</button></section><nav className="dash-nav dash-nav--utility" aria-label="Support and settings">{utilities.map(([Icon, label]) => label === 'Settings'
    ? <button className={page === 'settings' ? 'is-active' : ''} type="button" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => onPageChange('settings')} key={label}><Icon /><span>{label}</span></button>
    : <button type="button" disabled title="Coming soon" key={label}><Icon /><span>{label}</span></button>)}</nav>{profile && <div className="dash-user" aria-label="Signed-in user account">{profile}</div>}</div></aside>
}

function EmptyPerformance() {
  const metrics = ['DMs sent', 'Comments replied', 'New contacts', 'Link clicks']
  return <section className="dash-performance" id="performance"><header className="dash-section-head"><div><h2>Performance</h2><span>No activity yet</span></div></header><div className="dash-performance-card"><div className="dash-metric-row">{metrics.map(label => <article key={label}><small>{label}</small><strong>0</strong><svg className="dash-sparkline" viewBox="0 0 220 38" role="img" aria-label={`${label} trend: no activity`}><path d="M0 31H220" /></svg></article>)}</div></div></section>
}

function HomeScreen({ range, setRange, workspace, connection, connectionState, error, profile, profileState, profileError, onConnect, onDisconnect, onRetryProfile, onNewAutomation }: { range: Range; setRange: (range: Range) => void; workspace: Workspace | null; connection: InstagramConnection | null; connectionState: ConnectionState; error: string | null; profile: InstagramBusinessProfile | null; profileState: ProfileBuildState; profileError: string | null; onConnect: () => void; onDisconnect: () => void; onRetryProfile: () => void; onNewAutomation: () => void }) {
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
  return <><header className="dash-topbar"><div><span>Home</span></div><button className="dash-primary" type="button" aria-haspopup="dialog" onClick={onNewAutomation}><Plus />New automation</button></header><div className="dash-content"><section className="dash-welcome"><div><p>Welcome,</p><h1>No activity yet</h1></div><div className="dash-ranges" aria-label="Analytics date range">{ranges.map(item => <button type="button" aria-pressed={range === item} onClick={() => setRange(item)} key={item}>{item}</button>)}</div></section><InstagramConnectionCard workspace={workspace} connection={connection} state={connectionState} error={error} onConnect={onConnect} onDisconnect={onDisconnect} />{connected && <InstagramProfileBuilder connection={connection} profile={profile} state={profileState} error={profileError} onRetry={onRetryProfile} />}<section className="dash-insights" aria-label="Dashboard insights"><article><strong>0 min</strong><p>Time saved will appear after your first reply</p></article><article><strong>Not enough data</strong><p>Posting insights will appear after activity</p></article><article><strong>No link clicks yet</strong><p>Tracked link clicks will appear here</p></article></section><section className="dash-latest"><header className="dash-section-head"><div><h2>Latest automations</h2><span>newest first</span></div></header><div className="auto-empty"><strong>No automations yet</strong><p>Create your first automation to start replying to customers.</p></div></section><EmptyPerformance /></div></>
}

function AutomationsScreen() {
  return <><header className="dash-topbar auto-topbar"><div><h1>Automations</h1></div><button className="dash-primary" type="button"><Plus />New automation</button></header><div className="auto-content"><section className="auto-toolbar" aria-label="Automation controls"><div className="auto-tabs"><button type="button" aria-pressed="true">All <span>0</span></button><button type="button" aria-pressed="false">Live <span>0</span></button><button type="button" aria-pressed="false">Paused <span>0</span></button></div><div className="auto-tools"><label><span className="sr-only">Search automations</span><input placeholder="Search name, keyword or post" disabled /></label></div></section><section className="auto-starter"><div><header><strong>Conversation starter</strong></header><p>Greet everyone who opens a DM with quick-reply buttons.</p></div><button className="auto-setup" type="button">Set up starter</button></section><section className="auto-table" aria-label="Automations"><div className="auto-table-head"><span>Automation</span><span>Status · last modified</span><span>Hits</span><span>Clicks</span><span>Click rate</span><span>7 days</span></div><div className="auto-empty"><strong>No automations yet</strong><p>Create your first automation to start replying to customers.</p></div></section></div></>
}

const noToken = async () => null

export function ProductHome({ profile, account, initialPage = 'home', initialError = null, getToken = noToken }: {
  profile?: ReactNode
  account?: SettingsAccount
  initialPage?: WorkspacePage
  initialError?: string | null
  getToken?: () => Promise<string | null>
}) {
  const [range, setRange] = useState<Range>('7 days')
  const [collapsed, setCollapsed] = useState(() => (isStoryEditorRoute() || isChatEditorRoute()) && window.matchMedia('(max-width: 820px)').matches)
  const [page, setPage] = useState<WorkspacePage>(() => isStoryEditorRoute() ? 'story-editor' : isChatEditorRoute() ? 'chat-editor' : initialPage)
  const [showNewAutomation, setShowNewAutomation] = useState(false)
  const openNewAutomation = () => setShowNewAutomation(true)
  const closeNewAutomation = useCallback(() => setShowNewAutomation(false), [])
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [connection, setConnection] = useState<InstagramConnection | null>(null)
  const [connectionState, setConnectionState] = useState<ConnectionState>('loading')
  const [businessProfile, setBusinessProfile] = useState<InstagramBusinessProfile | null>(null)
  const [profileState, setProfileState] = useState<ProfileBuildState>('loading')
  const [profileError, setProfileError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(initialError)
  const resumedInstagramIntent = useRef(false)

  const navigate = (target: WorkspacePage) => {
    if ((target === 'story-editor') !== isStoryEditorRoute() || (target === 'chat-editor') !== isChatEditorRoute()) {
      const url = new URL(window.location.href)
      if (target === 'story-editor') url.searchParams.set('automation', 'story-reply')
      else if (target === 'chat-editor') url.searchParams.set('automation', 'chat')
      else url.searchParams.delete('automation')
      window.history.pushState(window.history.state, '', url)
    }
    if ((target === 'story-editor' || target === 'chat-editor') && window.matchMedia('(max-width: 820px)').matches) setCollapsed(true)
    setPage(target)
  }
  const createAutomation = (type: AutomationOptionId) => {
    if (type === 'stories') navigate('story-editor')
    if (type === 'comments') navigate('automation-editor')
    if (type === 'messages') navigate('chat-editor')
  }

  useEffect(() => {
    const restorePage = () => setPage(current => isStoryEditorRoute() ? 'story-editor' : isChatEditorRoute() ? 'chat-editor' : ['story-editor', 'chat-editor'].includes(current) ? 'automations' : current)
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
  }, [getToken])

  useEffect(() => {
    if (connectionState !== 'ready' || !workspace || (connection && !connection.requiresReauthorization)) return
    if (resumedInstagramIntent.current || !hasInstagramConnectionIntent()) return
    resumedInstagramIntent.current = true
    clearInstagramConnectionIntent()
    void connectInstagram()
  }, [connection, connectionState, workspace])

  useEffect(() => {
    const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
    if (!workspace || !connected) {
      setBusinessProfile(null)
      setProfileError(null)
      setProfileState('loading')
      return
    }
    let active = true
    setBusinessProfile(null)
    setProfileError(null)
    setProfileState('loading')
    void getInstagramBusinessProfile(workspace.id, getToken)
      .then(profile => {
        if (!active) return
        setBusinessProfile(profile)
        setProfileState('ready')
      })
      .catch(reason => {
        if (!active) return
        setProfileError(reason instanceof Error ? reason.message : 'Unable to build your Instagram profile.')
        setProfileState('error')
      })
    return () => { active = false }
  }, [connection?.externalAccountId, connection?.requiresReauthorization, connection?.state, getToken, workspace?.id])

  async function retryInstagramProfile() {
    if (!workspace || !connection || profileState === 'loading') return
    setProfileError(null)
    setProfileState('loading')
    try {
      setBusinessProfile(await getInstagramBusinessProfile(workspace.id, getToken))
      setProfileState('ready')
    } catch (reason) {
      setProfileError(reason instanceof Error ? reason.message : 'Unable to build your Instagram profile.')
      setProfileState('error')
    }
  }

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
      setBusinessProfile(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to disconnect Instagram.')
    } finally {
      setConnectionState('ready')
    }
  }

  return <div className={`dash-workspace${collapsed ? ' dash-workspace--collapsed' : ''}${workspace ? ' dash-workspace--sales' : ''}${page === 'story-editor' ? ' dash-workspace--story-editor' : ''}${page === 'chat-editor' ? ' dash-workspace--chat-editor' : ''}`} aria-label="Narrial workspace">
    <WorkspaceRail connection={connection} />
    <Sidebar collapsed={collapsed} page={page === 'story-editor' || page === 'automation-editor' || page === 'chat-editor' ? 'automations' : page} profile={profile} connection={connection} workspace={workspace} getToken={getToken} onPageChange={navigate} />
    <main className="dash-main">
      <button className="dash-collapse" type="button" aria-label="Collapse sidebar" aria-pressed={collapsed} onClick={() => setCollapsed(value => !value)}><PanelLeftClose /></button>
      {page === 'settings' ? <SettingsScreen account={account} workspace={workspace} connection={connection}
        connectionState={connectionState} connectionError={error} onConnect={connectInstagram} onDisconnect={disconnectInstagram} /> : workspace ? <>
        <SalesWorkspace key={workspace.id} page={page} workspace={workspace} connection={connection} connectionLoading={connectionState === 'loading'} getToken={getToken} onPageChange={navigate} onNewAutomation={openNewAutomation} onCreateAutomation={createAutomation}
          homeSetup={page === 'home' && (connection?.state !== 'ACTIVE' || connection.requiresReauthorization || error) ?
            <InstagramConnectionCard workspace={workspace} connection={connection} state={connectionState} error={error} onConnect={connectInstagram} onDisconnect={disconnectInstagram} /> : undefined} />
      </> : page === 'inbox' ? <ContactsScreen /> : page === 'home' ? <HomeScreen range={range} setRange={setRange} workspace={workspace} connection={connection} connectionState={connectionState} error={error}
          profile={businessProfile} profileState={profileState} profileError={profileError} onConnect={connectInstagram} onDisconnect={disconnectInstagram} onRetryProfile={retryInstagramProfile} onNewAutomation={openNewAutomation} />
        : page === 'automations' ? <AutomationManagementScreen onCreateAutomation={createAutomation} /> : page === 'stats' ? <StatsScreen /> : page === 'story-editor' && !error
          ? <div className="builder-media-skeleton is-story" role="status" aria-label="Loading Instagram account"><i /><i /><i /></div>
          : <p role="status">{error ?? 'Loading workspace…'}</p>}
      {showNewAutomation && <AutomationSelectionModal onClose={closeNewAutomation} onSelect={createAutomation} />}
    </main>
  </div>
}
