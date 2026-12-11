import { describe, expect, it } from 'vitest'
import { MESSAGE_START_DELAY_MS, REPLY_START_DELAY_MS, getReplyTypingDelay, getVisibleReply } from './reply-animation'

describe('reply animation', () => {
  it('waits at least two seconds before typing a reply', () => {
    expect(REPLY_START_DELAY_MS).toBeGreaterThanOrEqual(2_000)
  })

  it('waits at least two seconds before typing a message answer', () => {
    expect(MESSAGE_START_DELAY_MS).toBeGreaterThanOrEqual(2_000)
  })

  it('reveals only the characters that have been typed', () => {
    expect(getVisibleReply('Thanks for asking!', 6)).toBe('Thanks')
  })

  it('uses a longer pause after punctuation for natural typing', () => {
    expect(getReplyTypingDelay('.')).toBeGreaterThan(getReplyTypingDelay('a'))
  })
})
