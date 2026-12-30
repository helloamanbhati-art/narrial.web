import { useEffect, useState } from 'react'
import type { SalesApi } from './sales-api'

export function useSalesRead<T>(api: SalesApi | null, path: string | null, revision: number, refresh = false) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setData(undefined)
    setError('')
    if (!api || !path) return
    let pending = false
    const load = async () => {
      if (pending) return
      pending = true
      try {
        const value = await api.get<T>(path)
        if (live) { setData(value); setError('') }
      } catch (cause) {
        if (live) setError(cause instanceof Error ? cause.message : 'Could not load this screen.')
      } finally { pending = false }
    }
    void load()
    const refreshVisible = () => { if (document.visibilityState === 'visible') void load() }
    const timer = refresh ? window.setInterval(refreshVisible, 30_000) : undefined
    if (refresh) window.addEventListener('focus', refreshVisible)
    return () => {
      live = false
      if (timer !== undefined) window.clearInterval(timer)
      if (refresh) window.removeEventListener('focus', refreshVisible)
    }
  }, [api, path, revision, refresh])
  return { data, error }
}
