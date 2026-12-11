import { describe, expect, it } from 'vitest'
import {
  assertCommentTransition,
  assertConnectionTransition,
  assertDeliveryTransition,
} from './states.js'

describe('domain state transitions', () => {
  it('allows the normal comment review path', () => {
    expect(assertCommentTransition('RECEIVED', 'NORMALIZED')).toBe('NORMALIZED')
    expect(assertCommentTransition('DRAFTED', 'REVIEW_REQUIRED')).toBe('REVIEW_REQUIRED')
    expect(assertCommentTransition('DELIVERY_QUEUED', 'DELIVERED')).toBe('DELIVERED')
  })

  it('rejects skipping required comment processing stages', () => {
    expect(() => assertCommentTransition('RECEIVED', 'DELIVERED')).toThrow(
      'Invalid comment transition: RECEIVED -> DELIVERED',
    )
  })

  it('requires unknown delivery outcomes to reconcile before retrying', () => {
    expect(assertDeliveryTransition('CLAIMED', 'UNKNOWN')).toBe('UNKNOWN')
    expect(assertDeliveryTransition('UNKNOWN', 'PENDING')).toBe('PENDING')
    expect(() => assertDeliveryTransition('UNKNOWN', 'CLAIMED')).toThrow(
      'Invalid delivery transition: UNKNOWN -> CLAIMED',
    )
  })

  it('allows connection recovery but not resurrection after disconnect', () => {
    expect(assertConnectionTransition('DEGRADED', 'ACTIVE')).toBe('ACTIVE')
    expect(() => assertConnectionTransition('DISCONNECTED', 'ACTIVE')).toThrow(
      'Invalid connection transition: DISCONNECTED -> ACTIVE',
    )
  })
})
