import { describe, expect, it } from 'vitest'
import { getInstagramCallbackError } from './instagram-callback-result'

describe('Instagram callback result', () => {
  it('turns a failed callback into a retryable user message', () => {
    expect(getInstagramCallbackError('?instagram=failed&reason=authorization_failed&requestId=604d82ad-aa7c-4062-87c3-d9504d49b621'))
      .toBe('Instagram could not be connected. Please try again. Reference: 604d82ad-aa7c-4062-87c3-d9504d49b621')
  })

  it('explains when the user declined access without exposing unknown query values', () => {
    expect(getInstagramCallbackError('?instagram=failed&reason=access_denied'))
      .toBe('Instagram access was not approved. You can try again.')
    expect(getInstagramCallbackError('?instagram=connected&reason=provider-secret'))
      .toBeNull()
  })
})
