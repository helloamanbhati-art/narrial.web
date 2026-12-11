import { describe, expect, it } from 'vitest'
import {
  commerceAnnouncement,
  commerceStages,
  nextCommerceStage,
  type CommerceStage,
} from './commerce-workflow'

describe('product discovery hero journey', () => {
  it('moves from a customer photo to an exact product link', () => {
    const expected: CommerceStage[] = [
      'photo-received',
      'request-received',
      'searching-instagram',
      'searching-website',
      'variants-ready',
      'variant-selected',
      'product-found',
      'complete',
      'idle',
    ]
    let stage: CommerceStage = 'idle'

    expect(expected.map(() => (stage = nextCommerceStage(stage)))).toEqual(expected)
    expect(commerceStages).toHaveLength(expected.length)
  })

  it('announces where results came from and when the buying link is ready', () => {
    expect(commerceAnnouncement('searching-instagram')).toContain('Instagram')
    expect(commerceAnnouncement('searching-website')).toContain('website')
    expect(commerceAnnouncement('variants-ready')).toBe('Four colour variants found.')
    expect(commerceAnnouncement('product-found')).toBe('Exact product page found. Ready to buy.')
  })
})
