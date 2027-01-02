import { lazy, StrictMode, Suspense } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

// Keep public help pages independent of authentication and workspace data.
const root = document.getElementById('root')!
const docs = /^\/docs(?:\/|$)/.test(window.location.pathname)
if (docs && root.hasChildNodes()) {
  void import('./docs/HelpCenter').then(({ default: HelpCenter }) => {
    hydrateRoot(root, <StrictMode><HelpCenter prerendered /></StrictMode>)
  })
} else {
  const Page = docs ? lazy(() => import('./docs/HelpCenter')) : lazy(() => import('./Application'))
  createRoot(root).render(
    <StrictMode>
      <Suspense fallback={<p role="status">Loading Narrial…</p>}><Page /></Suspense>
    </StrictMode>,
  )
}
