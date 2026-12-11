import { describe, expect, it } from 'vitest'
import { getClerkPublishableKey } from './auth-config'

describe('Clerk production configuration', () => {
  it('returns a configured production publishable key', () => {
    expect(getClerkPublishableKey('pk_live_example', true)).toBe('pk_live_example')
  })

  it('rejects a missing publishable key instead of silently hiding authentication', () => {
    expect(() => getClerkPublishableKey(undefined, false)).toThrow(
      'VITE_CLERK_PUBLISHABLE_KEY is not configured',
    )
  })

  it('rejects development keys in production instead of silently hiding authentication', () => {
    expect(() => getClerkPublishableKey('pk_test_example', true)).toThrow(
      'Production requires a Clerk pk_live_ publishable key',
    )
  })
})
