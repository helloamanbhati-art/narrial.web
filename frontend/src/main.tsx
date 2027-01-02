import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

// Keep public help pages independent of authentication and workspace data.
const Page = /^\/docs(?:\/|$)/.test(window.location.pathname)
  ? lazy(() => import('./docs/HelpCenter'))
  : lazy(() => import('./Application'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<p role="status">Loading Narrial…</p>}><Page /></Suspense>
  </StrictMode>,
)
