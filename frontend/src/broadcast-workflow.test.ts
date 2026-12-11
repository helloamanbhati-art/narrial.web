import { describe, expect, it } from 'vitest'
import {
  broadcastAnnouncement,
  broadcastStages,
  nextBroadcastStage,
  type BroadcastStage,
} from './broadcast-workflow'

describe('new website drop broadcast', () => {
  it('detects a new product, sends it to existing customers, and answers follow-ups', () => {
    const expected: BroadcastStage[] = [
      'drop-detected',
      'preparing',
      'broadcasting',
      'sent',
      'question-received',
      'replying',
      'answered',
      'idle',
    ]
    let stage: BroadcastStage = 'idle'

    expect(expected.map(() => (stage = nextBroadcastStage(stage)))).toEqual(expected)
    expect(broadcastStages).toHaveLength(expected.length)
  })

  it('announces the customer count and the automatic reply', () => {
    expect(broadcastAnnouncement('broadcasting', 20)).toContain('20 existing customers')
    expect(broadcastAnnouncement('answered', 20)).toContain('automatically')
  })
})
