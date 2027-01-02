import { ClerkProvider } from '@clerk/react'
import { App } from './Root'
import { getClerkPublishableKey } from './auth-config'
import './styles.css'
import './dashboard-home.css'
import './stats-screen.css'
import './settings-screen.css'
import './mobile-workspace.css'

try { sessionStorage.removeItem('narrial-dashboard-docs') } catch { /* Storage unavailable */ }

const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
const clerkPublishableKey = getClerkPublishableKey(
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
  import.meta.env.PROD && !isLocalHost,
)

export default function Application() {
  return <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="/">
    <App />
  </ClerkProvider>
}
