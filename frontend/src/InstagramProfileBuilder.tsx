import { BrainCircuit, Check, RefreshCw, Sparkles } from 'lucide-react'
import type { InstagramBusinessProfile, InstagramConnection } from './instagram-connection'

export type ProfileBuildState = 'loading' | 'ready' | 'error'

type Props = {
  connection: InstagramConnection
  profile: InstagramBusinessProfile | null
  state: ProfileBuildState
  error: string | null
  onRetry: () => void
}

const number = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })

export function InstagramProfileBuilder({ connection, profile, state, error, onRetry }: Props) {
  const username = connection.username ?? connection.externalAccountId
  const ready = state === 'ready' && profile !== null

  return (
    <section className={`profile-builder is-${state}`} aria-live="polite" aria-busy={state === 'loading'}>
      <span className="dash-progress profile-builder-progress">{ready ? <Check aria-label="Complete" /> : '2/5'}</span>
      <div className="profile-builder-copy">
        <span className="profile-builder-eyebrow"><Sparkles aria-hidden="true" /> Step 2 · Account intelligence</span>
        <strong>
          {state === 'loading' && `Narrial AI is learning @${username}`}
          {ready && `Your @${profile.username} profile is ready`}
          {state === 'error' && 'Narrial needs another try'}
        </strong>
        <small>
          {state === 'loading' && 'Reading your bio, audience signals and recent content to understand your brand.'}
          {ready && `Built from your profile and ${profile.contentSampleSize} recent ${profile.contentSampleSize === 1 ? 'post' : 'posts'}.`}
          {state === 'error' && (error ?? 'Your Instagram profile could not be read right now.')}
        </small>
      </div>

      {state === 'loading' && (
        <div className="profile-builder-scan" aria-hidden="true">
          <span><BrainCircuit /></span>
          <i /><i /><i />
        </div>
      )}

      {state === 'error' && (
        <button className="profile-builder-retry" type="button" onClick={onRetry}>
          <RefreshCw aria-hidden="true" /> Try again
        </button>
      )}

      {ready && (
        <details className="profile-builder-details">
          <summary>View profile</summary>
          <div className="profile-builder-panel">
            <div className="profile-builder-identity">
              {profile.profilePictureUrl
                ? <img src={profile.profilePictureUrl} alt="" referrerPolicy="no-referrer" />
                : <span aria-hidden="true"><BrainCircuit /></span>}
              <p><strong>{profile.name ?? `@${profile.username}`}</strong><small>@{profile.username}</small></p>
            </div>
            {profile.biography && <p className="profile-builder-bio">{profile.biography}</p>}
            <dl className="profile-builder-stats">
              <div><dt>Followers</dt><dd>{number.format(profile.followersCount)}</dd></div>
              <div><dt>Following</dt><dd>{number.format(profile.followsCount)}</dd></div>
              <div><dt>Posts</dt><dd>{number.format(profile.mediaCount)}</dd></div>
              <div><dt>Content learned</dt><dd>{profile.contentSampleSize}</dd></div>
            </dl>
            {profile.website && <a href={profile.website} target="_blank" rel="noreferrer">Visit connected website</a>}
          </div>
        </details>
      )}
    </section>
  )
}
