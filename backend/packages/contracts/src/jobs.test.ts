import { describe, expect, it } from 'vitest'
import { JobEnvelopeSchema } from './jobs.js'

const validJob = {
  version: 1,
  type: 'PROCESS_WEBHOOK',
  jobId: 'process-webhook-receipt-123',
  correlationId: 'corr-123',
  payload: {
    workspaceId: '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a',
    receiptId: '57f0902c-7da9-4930-9639-218247da141e',
  },
} as const

describe('JobEnvelopeSchema', () => {
  it('accepts a versioned process-webhook job', () => {
    expect(JobEnvelopeSchema.parse(validJob)).toEqual(validJob)
  })

  it.each([
    ['unknown version', { ...validJob, version: 2 }],
    ['unknown type', { ...validJob, type: 'UNKNOWN' }],
    ['missing correlation ID', { ...validJob, correlationId: '' }],
    ['invalid workspace ID', { ...validJob, payload: { ...validJob.payload, workspaceId: 'bad' } }],
    ['invalid receipt ID', { ...validJob, payload: { ...validJob.payload, receiptId: 'bad' } }],
  ])('rejects %s', (_name, value) => {
    expect(JobEnvelopeSchema.safeParse(value).success).toBe(false)
  })
})
