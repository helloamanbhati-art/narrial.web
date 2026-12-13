const instagramConnectionIntentKey = 'narrial:connect-instagram-after-sign-in'

type SessionStorage = Pick<Storage, 'getItem' | 'removeItem' | 'setItem'>

function browserSessionStorage(): SessionStorage | null {
  return typeof window === 'undefined' ? null : window.sessionStorage
}

export function rememberInstagramConnection(storage: SessionStorage | null = browserSessionStorage()) {
  storage?.setItem(instagramConnectionIntentKey, 'true')
}

export function hasInstagramConnectionIntent(storage: SessionStorage | null = browserSessionStorage()) {
  return storage?.getItem(instagramConnectionIntentKey) === 'true'
}

export function clearInstagramConnectionIntent(storage: SessionStorage | null = browserSessionStorage()) {
  storage?.removeItem(instagramConnectionIntentKey)
}
