export type LegalRoute = 'privacy' | 'terms'

export function getLegalRoute(pathname: string, search: string, hash: string): LegalRoute | undefined {
  const queryRoute = new URLSearchParams(search).get('legal') ?? ''
  const route = queryRoute || hash.replace(/^#\/?/, '').replace(/\/$/, '')
    || pathname.replace(/^\//, '').replace(/\/$/, '')

  return route === 'privacy' || route === 'terms' ? route : undefined
}
