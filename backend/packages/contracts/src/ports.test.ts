

import { describe, expect, it } from 'vitest'
import { ConnectionIdSchema, type ChannelProvider, type ReplyModel } from './index.js'

describe('provider ports', () => {
  it('support deterministic fakes without infrastructure imports', async () => {
    const channel = {
      async getConnectionHealth(_input) {
        return { state: 'ACTIVE' as const, grantedScopes: ['instagram_manage_comments'], expiresAt: null }
      },
      async fetchComment(_input) { return null },
      async publishPublicReply(_input) {
        return { type: 'sent' as const, providerReplyId: 'reply_1', sentAt: '2026-12-07T08:00:00.000Z' }
      },
    } satisfies ChannelProvider
    const model = {
      async generateReply(_input) {
        return { intent: 'UNKNOWN' as const, risk: 'MEDIUM' as const, publicReply: null, privateReply: null, citedFactIds: [], confidence: 0, reasonCodes: ['NO_MATCH'], requiresHumanReview: true }
      },
    } satisfies ReplyModel

    expect((await channel.getConnectionHealth({ connectionId: ConnectionIdSchema.parse('conn_1') })).state).toBe('ACTIVE')
    expect((await model.generateReply({ commentText: 'Hello', facts: [], tone: null })).requiresHumanReview).toBe(true)
  })
})
