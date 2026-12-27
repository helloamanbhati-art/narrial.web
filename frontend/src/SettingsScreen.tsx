import { useState, type ReactNode } from 'react'
import { AppWindow, Camera, CaseUpper, CreditCard, KeyRound, LogOut, Mail, Sparkles, Trash2, UserRound, UsersRound } from 'lucide-react'
import { InstagramConnectionCard, type ConnectionState } from './InstagramConnectionCard'
import type { InstagramConnection, Workspace } from './instagram-connection'
import { readPublishPopup, savePublishPopup } from './publish-popup'

export type SettingsAccount = {
  name?: string
  email?: string
  emailVerified: boolean
  manage: () => void
  signOut: () => Promise<void>
}

type SettingsProps = {
  account?: SettingsAccount
  workspace: Workspace | null
  connection: InstagramConnection | null
  connectionState: ConnectionState
  connectionError: string | null
  onConnect: () => void
  onDisconnect: () => void
}

const groups = [
  { label: 'Account', items: [
    { id: 'profile', label: 'Profile', icon: UserRound },
    { id: 'billing', label: 'Billing', icon: CreditCard },
  ] },
  { label: 'Workspace', items: [
    { id: 'connected', label: 'Connected accounts', icon: Camera },
    { id: 'team', label: 'Team members', icon: UsersRound },
  ] },
  { label: 'Integrations', items: [
    { id: 'apps', label: 'Apps', icon: AppWindow },
    { id: 'keys', label: 'API keys', icon: KeyRound },
  ] },
] as const

type Section = typeof groups[number]['items'][number]['id']

function Panel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="settings-panel" aria-labelledby="settings-section-title">
    <header>
      <h2 id="settings-section-title">{title}</h2>
      <p>{description}</p>
    </header>
    <div className="settings-rows">{children}</div>
  </section>
}

function Row({ title, icon: Icon, children, action, danger = false }: {
  title: string
  icon: typeof UserRound
  children: ReactNode
  action?: ReactNode
  danger?: boolean
}) {
  return <div className={`settings-row${danger ? ' settings-row--danger' : ''}`}>
    <span className="settings-row-icon" aria-hidden="true"><Icon /></span>
    <div className="settings-row-copy"><h3>{title}</h3><div>{children}</div></div>
    {action && <div className="settings-row-action">{action}</div>}
  </div>
}

function ProfileSettings({ account }: { account?: SettingsAccount }) {
  const [publishPopup, setPublishPopup] = useState(readPublishPopup)
  const [preferenceError, setPreferenceError] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)

  function togglePublishPopup() {
    const enabled = !publishPopup
    const saved = savePublishPopup(enabled)
    setPreferenceError(!saved)
    if (saved) setPublishPopup(enabled)
  }

  async function signOut() {
    if (!account || signingOut) return
    setSigningOut(true)
    setSignOutError(false)
    try {
      await account.signOut()
    } catch {
      setSignOutError(true)
    } finally {
      setSigningOut(false)
    }
  }

  return <Panel title="Profile" description="Your personal details and preferences.">
    <Row title="Name" icon={CaseUpper} action={<button type="button" aria-label="Edit name" disabled={!account} onClick={account?.manage}>Edit</button>}>
      <p>{account?.name || 'No name set'}</p>
    </Row>
    <Row title="Email" icon={Mail} action={<button type="button" aria-label="Edit email" disabled={!account} onClick={account?.manage}>Edit</button>}>
      <p className="settings-email">
        {account?.email || 'No email address available'}
        {account?.email && <span className={account.emailVerified ? 'is-verified' : undefined}>
          {account.emailVerified ? 'Verified' : 'Not verified'}
        </span>}
      </p>
    </Row>
    <Row title="Publish success popup" icon={Sparkles} action={
      <button className="settings-toggle" type="button" role="switch" aria-checked={publishPopup}
        aria-label="Show publish success popup" onClick={togglePublishPopup}><i /></button>
    }>
      <p>Show a confirmation after you enable an automation. Saved on this device.</p>
      {preferenceError && <p className="settings-error" role="alert">This browser could not save your preference.</p>}
    </Row>
    <Row title="Log out" icon={LogOut} action={
      <button type="button" onClick={() => void signOut()} disabled={!account || signingOut}>{signingOut ? 'Logging out…' : 'Log out'}</button>
    }>
      <p>Sign out of Narrial on this device.</p>
      {signOutError && <p className="settings-error" role="alert">Could not log out. Please try again.</p>}
    </Row>
    <Row title="Delete account" icon={Trash2} danger action={
      <a href="mailto:hello@narrial.com?subject=Narrial%20account%20deletion%20request">Request deletion</a>
    }>
      <p>Email Narrial support to request permanent deletion of your account and associated data.</p>
    </Row>
  </Panel>
}

export function SettingsScreen(props: SettingsProps) {
  const { account, workspace, connection, connectionState, connectionError, onConnect, onDisconnect } = props
  const [section, setSection] = useState<Section>('profile')
  const role = workspace && ({ OWNER: 'Owner', OPERATOR: 'Operator', VIEWER: 'Viewer' } as const)[workspace.role]
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization

  return <>
    <header className="dash-topbar settings-topbar"><h1>Settings</h1></header>
    <div className="settings-shell">
      <nav className="settings-nav" aria-label="Settings sections">
        {groups.map(group => <div className="settings-nav-group" key={group.label}>
          <p>{group.label}</p>
          {group.items.map(({ id, label, icon: Icon }) => <button key={id} type="button"
            aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}>
            <Icon aria-hidden="true" /><span>{label}</span>
          </button>)}
        </div>)}
      </nav>
      <div className="settings-content">
        {section === 'profile' && <ProfileSettings account={account} />}
        {section === 'billing' && <Panel title="Billing" description="View your Narrial plan.">
          <Row title="Free plan" icon={CreditCard}><p>Paid plans and self-service billing are currently unavailable.</p></Row>
        </Panel>}
        {section === 'connected' && <Panel title="Connected accounts" description="Manage Instagram access for your workspace.">
          <InstagramConnectionCard workspace={workspace} connection={connection} state={connectionState} error={connectionError}
            onConnect={onConnect} onDisconnect={() => {
              if (window.confirm('Disconnect Instagram from this workspace?')) onDisconnect()
            }} />
        </Panel>}
        {section === 'team' && <Panel title="Team members" description="View your access to this workspace.">
          <Row title={account?.name || account?.email || 'Your account'} icon={UsersRound}>
            <p>{role && workspace ? `${role} · ${workspace.name}` : connectionState === 'loading' ? 'Checking your workspace access…' : 'Workspace access is unavailable.'}</p>
            <p>Member invitations and role changes are currently unavailable here.</p>
          </Row>
        </Panel>}
        {section === 'apps' && <Panel title="Apps" description="View integrations available for your workspace.">
          <Row title="Instagram" icon={Camera} action={<button type="button" onClick={() => setSection('connected')}>Manage</button>}>
            <p>{connected ? 'Connected to this workspace.' : 'Connect a professional Instagram account to use Narrial automations.'}</p>
          </Row>
        </Panel>}
        {section === 'keys' && <Panel title="API keys" description="Manage access for custom integrations.">
          <Row title="API access unavailable" icon={KeyRound}><p>Narrial does not currently issue workspace API keys.</p></Row>
        </Panel>}
      </div>
    </div>
  </>
}
