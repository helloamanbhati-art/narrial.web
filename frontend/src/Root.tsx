import { Show, UserButton, useAuth, useClerk, useUser } from '@clerk/react'
import { lazy, Suspense } from 'react'
import { LegalPage } from './LegalPage'
import { getLegalRoute } from './legal-route'
import { ProductHome } from './ProductHome'
import { getInstagramCallbackError } from './instagram-callback-result'

const LandingPage = lazy(() => import('./App'))

function SignedInProductHome() {
  const { getToken } = useAuth()
  const { user } = useUser()
  const clerk = useClerk()
  const search = typeof window === 'undefined' ? '' : window.location.search
  return <ProductHome key={user?.id} profile={<UserButton showName />} account={{
    name: user?.fullName ?? undefined,
    email: user?.primaryEmailAddress?.emailAddress,
    emailVerified: user?.primaryEmailAddress?.verification?.status === 'verified',
    manage: () => clerk.openUserProfile(),
    signOut: () => clerk.signOut(),
  }}
    initialError={getInstagramCallbackError(search)} getToken={getToken} />
}

export function App() {
  const location = typeof window === 'undefined' ? { pathname: '/', search: '', hash: '' } : window.location
  const legalPage = getLegalRoute(location.pathname, location.search, location.hash)
  if (legalPage) return <LegalPage type={legalPage} />

  return <>
    <Show when="signed-in"><SignedInProductHome /></Show>
    <Show when="signed-out">
      <Suspense fallback={<p role="status">Loading Narrial...</p>}><LandingPage /></Suspense>
    </Show>
  </>
}
