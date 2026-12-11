import { describe, expect, it } from 'vitest'
import {
  ApiErrorSchema,
  ChannelConnectionSchema,
  CommentSchema,
  ConnectionHealthSchema,
  DeliveryResultSchema,
  ProviderCommentSchema,
  ReplyActionSchema,
  ReplyDecisionSchema,
  ReplyDraftSchema,
  ReplyPolicySchema,
  WorkspaceSchema,
  WorkspaceIdSchema,
} from './index.js'

describe('shared runtime contracts', () => {
  it('brands valid identifiers and rejects empty identifiers', () => {
    expect(WorkspaceIdSchema.parse('ws_123')).toBe('ws_123')
    expect(WorkspaceIdSchema.safeParse('  ').success).toBe(false)
    expect(WorkspaceIdSchema.safeParse(123).success).toBe(false)
  })

  it('parses a normalized provider comment', () => {
    const result = ProviderCommentSchema.safeParse({
      externalAccountId: 'ig_account_1',
      externalCommentId: 'ig_comment_1',
      externalMediaId: 'ig_media_1',
      parentExternalCommentId: null,
      author: { externalUserId: 'ig_user_1', username: 'customer' },
      text: 'Price please',
      createdAt: '2026-12-07T08:00:00.000Z',
    })

    expect(result.success).toBe(true)
  })

  it('rejects malformed provider data', () => {
    const result = ProviderCommentSchema.safeParse({
      externalAccountId: 'ig_account_1',
      externalMediaId: 'ig_media_1',
      author: { externalUserId: '', username: 'customer' },
      text: 42,
      createdAt: 'yesterday',
    })

    expect(result.success).toBe(false)
    if (!result.success) expect(result.issues.length).toBeGreaterThan(1)
  })

  it('rejects unsafe model decisions at runtime', () => {
    const result = ReplyDecisionSchema.safeParse({
      intent: 'PRICE',
      risk: 'LOW',
      publicReply: 'It costs ₹999.',
      privateReply: null,
      citedFactIds: [],
      confidence: 1.4,
      reasonCodes: ['GROUNDED'],
      requiresHumanReview: false,
    })

    expect(result.success).toBe(false)
  })

  it('enforces the stable API error envelope', () => {
    expect(ApiErrorSchema.safeParse({
      error: { code: 'NOT_FOUND', message: 'Not found' },
    }).success).toBe(false)
  })

  it('parses every shared resource boundary', () => {
    expect(WorkspaceSchema.parse({
      id: 'ws_1', name: 'Shoe Style', isAutomationEnabled: false, createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
    }).id).toBe('ws_1')
    expect(ChannelConnectionSchema.parse({
      id: 'conn_1', workspaceId: 'ws_1', provider: 'INSTAGRAM', state: 'ACTIVE', externalAccountId: 'ig_1', grantedScopes: ['instagram_manage_comments'], expiresAt: null, createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
    }).state).toBe('ACTIVE')
    expect(CommentSchema.parse({
      id: 'comment_1', workspaceId: 'ws_1', connectionId: 'conn_1', threadId: 'thread_1', externalCommentId: 'ig_comment_1', parentExternalCommentId: null, author: { externalUserId: 'ig_user_1', username: 'customer' }, text: 'Price?', state: 'RECEIVED', providerCreatedAt: '2026-12-07T08:00:00.000Z', createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
    }).state).toBe('RECEIVED')
    expect(ReplyPolicySchema.parse({
      workspaceId: 'ws_1', mode: 'APPROVAL_FIRST', allowedIntents: ['PRICE'], confidenceThreshold: 0.9, isPublicReplyEnabled: true, isPrivateReplyEnabled: false, version: 1,
    }).mode).toBe('APPROVAL_FIRST')
    expect(ReplyDraftSchema.parse({
      id: 'draft_1', workspaceId: 'ws_1', commentId: 'comment_1', decision: { intent: 'PRICE', risk: 'LOW', publicReply: 'It costs ₹999.', privateReply: null, citedFactIds: ['fact_1'], confidence: 0.98, reasonCodes: ['GROUNDED'], requiresHumanReview: true }, status: 'PENDING_REVIEW', version: 1, createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
    }).status).toBe('PENDING_REVIEW')
    expect(ReplyActionSchema.parse({
      id: 'action_1', workspaceId: 'ws_1', draftId: 'draft_1', commentId: 'comment_1', type: 'PUBLIC_REPLY', text: 'It costs ₹999.', state: 'PENDING', idempotencyKey: 'public:comment_1:draft_1:v1', createdAt: '2026-12-07T08:00:00.000Z', updatedAt: '2026-12-07T08:00:00.000Z',
    }).state).toBe('PENDING')
  })

  it('rejects invalid resource versions and automation thresholds', () => {
    expect(ReplyPolicySchema.safeParse({
      workspaceId: 'ws_1', mode: 'AUTO_REPLY', allowedIntents: ['PRICE'], confidenceThreshold: 2, isPublicReplyEnabled: true, isPrivateReplyEnabled: false, version: 0,
    }).success).toBe(false)
  })

  it('keeps provider delivery outcomes explicit', () => {
    expect(DeliveryResultSchema.parse({
      type: 'sent',
      providerReplyId: 'ig_reply_1',
      sentAt: '2026-12-07T08:00:00.000Z',
    }).type).toBe('sent')
    expect(DeliveryResultSchema.safeParse({
      type: 'retryableFailure',
      code: '',
      retryAfterMs: -10,
    }).success).toBe(false)
    expect(DeliveryResultSchema.safeParse({ type: 'mystery' }).success).toBe(false)
  })

  it('validates provider connection health', () => {
    expect(ConnectionHealthSchema.safeParse({
      state: 'ACTIVE',
      grantedScopes: ['instagram_manage_comments'],
      expiresAt: null,
    }).success).toBe(true)
    expect(ConnectionHealthSchema.safeParse({
      state: 'ACTIVE',
      grantedScopes: [42],
      expiresAt: 'soon',
    }).success).toBe(false)
  })
})
