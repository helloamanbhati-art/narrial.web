import { ClerkProvider } from '@clerk/react'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './Root'
import { getClerkPublishableKey } from './auth-config'
import './styles.css'
import './dashboard-home.css'
import './stats-screen.css'
import './settings-screen.css'
import './mobile-workspace.css'

const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
const clerkPublishableKey = getClerkPublishableKey(
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
  import.meta.env.PROD && !isLocalHost,
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ClerkProvider publishableKey={clerkPublishableKey} afterSignOutUrl="/">
      <App />
    </ClerkProvider>
  </React.StrictMode>,
)
