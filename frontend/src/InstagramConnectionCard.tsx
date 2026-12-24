import type { InstagramConnection, Workspace } from './instagram-connection'

export type ConnectionState = 'loading' | 'ready' | 'connecting' | 'disconnecting'

type Props = {
  workspace: Workspace | null
  connection: InstagramConnection | null
  state: ConnectionState
  error: string | null
  onConnect: () => void
  onDisconnect: () => void
}

export function InstagramConnectionCard({ workspace, connection, state, error, onConnect, onDisconnect }: Props) {
  const connected = connection?.state === 'ACTIVE' && !connection.requiresReauthorization
  const description = state === 'loading'
    ? 'Checking your account…'
    : connected
      ? 'Narrial can securely access this professional account.'
      : connection?.requiresReauthorization
        ? 'Reconnect your professional account to restore access.'
        : workspace
          ? 'Allow profile and media access, comment and message management, and content publishing. Advertising permissions are excluded.'
          : 'No workspace is assigned to this account.'

  return (
    <section className="dash-onboarding instagram-connect" aria-live="polite">
      <span className="dash-progress">{connected ? '1/5' : '0/5'}</span>
      <span>
        <strong>{connected ? `Instagram @${connection.username ?? connection.externalAccountId} connected` : 'Connect Instagram'}</strong>
        {error ? <small role="alert">{error}</small> : <small>{description}</small>}
      </span>
      {workspace?.role === 'OWNER' && state !== 'loading' && (
        <div className="instagram-connect-actions">
          {connection && (
            <button className="instagram-disconnect" type="button" disabled={state !== 'ready'} onClick={onDisconnect}>
              {state === 'disconnecting' ? 'Disconnecting…' : 'Disconnect'}
            </button>
          )}
          {!connected && (
            <button className="dash-primary" type="button" disabled={state !== 'ready'} onClick={onConnect}>
              {state === 'connecting' ? 'Opening Instagram…' : connection?.requiresReauthorization ? 'Reconnect' : 'Connect Instagram'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
