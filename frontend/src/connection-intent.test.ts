import { describe, expect, it } from 'vitest'
import { clearInstagramConnectionIntent, hasInstagramConnectionIntent, rememberInstagramConnection } from './connection-intent'

function createStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

describe('Instagram connection intent', () => {
  it('survives Clerk authentication and can be consumed before OAuth', () => {
    const storage = createStorage()
    rememberInstagramConnection(storage)
    expect(hasInstagramConnectionIntent(storage)).toBe(true)
    clearInstagramConnectionIntent(storage)
    expect(hasInstagramConnectionIntent(storage)).toBe(false)
  })
})
