import { describe, expect, it } from 'vitest'
import { getLegalRoute } from './legal-route'

describe('legal page routing', () => {
  it('uses query routes on static hosts', () => {
    expect(getLegalRoute('/', '?legal=privacy', '')).toBe('privacy')
    expect(getLegalRoute('/', '?legal=terms', '')).toBe('terms')
  })

  it('continues to support clean paths with SPA rewrites', () => {
    expect(getLegalRoute('/privacy', '', '')).toBe('privacy')
    expect(getLegalRoute('/terms/', '', '')).toBe('terms')
  })

  it('ignores unrelated routes', () => {
    expect(getLegalRoute('/', '', '')).toBeUndefined()
    expect(getLegalRoute('/pricing', '', '#features')).toBeUndefined()
  })
})
