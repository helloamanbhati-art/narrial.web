import { describe, expect, it } from 'vitest'
import { wrapIndex } from './carousel'

describe('wrapIndex', () => {
  it('wraps forward beyond the last item', () => expect(wrapIndex(5, 5)).toBe(0))
  it('wraps backward before the first item', () => expect(wrapIndex(-1, 5)).toBe(4))
})
