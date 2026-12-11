import type { ProviderComment } from '@narrial/contracts'

export const metaCommentFixtures = Object.freeze({
  root: {
    externalAccountId: '17841400000000001',
    externalCommentId: '17900000000000001',
    externalMediaId: '18000000000000001',
    parentExternalCommentId: null,
    author: { externalUserId: '17841400000000002', username: 'fixture_customer' },
    text: 'Do you have this in black?',
    createdAt: '2026-12-11T06:00:00.000Z',
  },
  reply: {
    externalAccountId: '17841400000000001',
    externalCommentId: '17900000000000002',
    externalMediaId: '18000000000000001',
    parentExternalCommentId: '17900000000000001',
    author: { externalUserId: '17841400000000003', username: 'fixture_reply' },
    text: 'I would like to know too.',
    createdAt: '2026-12-11T06:01:00.000Z',
  },
} satisfies Readonly<Record<string, ProviderComment>>)

export const malformedMetaFixtures = Object.freeze([
  { object: 'instagram', entry: 'not-an-array' },
  { externalCommentId: '', text: 'missing required context' },
])
