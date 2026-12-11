import { describe, expect, it } from 'vitest'
import { FakeMetaChannelProvider, metaCommentFixtures } from './index.js'

const health = {
  state: 'ACTIVE',
  grantedScopes: ['instagram_business_basic', 'instagram_business_manage_comments'],
  expiresAt: '2027-01-10T00:00:00.000Z',
} as const

describe('FakeMetaChannelProvider', () => {
  it('fetches official-shape normalized root and reply fixtures', async () => {
    const provider = new FakeMetaChannelProvider({ health, comments: Object.values(metaCommentFixtures) })
    expect(await provider.fetchComment(metaCommentFixtures.reply.externalCommentId)).toEqual(metaCommentFixtures.reply)
    expect(await provider.fetchComment('missing')).toBeNull()
  })

  it('reconciles with overlap-safe deterministic pagination', async () => {
    const provider = new FakeMetaChannelProvider({ health, comments: Object.values(metaCommentFixtures), pageSize: 1 })
    const first = await provider.listComments({ since: '2026-12-11T05:59:00.000Z', after: null })
    const second = await provider.listComments(first.next!)
    expect(first.comments).toEqual([metaCommentFixtures.root])
    expect(second.comments).toEqual([metaCommentFixtures.reply])
    expect(second.next).toBeNull()
  })

  it('records public delivery and returns configured outcomes', async () => {
    const provider = new FakeMetaChannelProvider({ health, publishResult: { type: 'retryableFailure', code: 'RATE_LIMITED' } })
    const input = { externalCommentId: 'comment-1', text: 'Yes, it is available.', idempotencyKey: 'public-reply-1' }
    expect(await provider.publishPublicReply(input)).toEqual({ type: 'retryableFailure', code: 'RATE_LIMITED' })
    expect(provider.publishedReplies).toEqual([input])
  })

  it('rejects malformed third-party data at construction', () => {
    expect(() => new FakeMetaChannelProvider({ health, comments: [{ ...metaCommentFixtures.root, text: '' }] }))
      .toThrow('text: Expected a non-empty string')
  })
})
