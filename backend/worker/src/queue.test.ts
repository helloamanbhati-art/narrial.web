import { describe, expect, it, vi } from 'vitest'
import type { JobEnvelope } from '@narrial/contracts'
import { InMemoryJobQueue } from './queue.js'

const job: JobEnvelope = {
  version: 1,
  type: 'PROCESS_WEBHOOK',
  jobId: 'process-webhook-receipt-123',
  correlationId: 'corr-123',
  payload: {
    workspaceId: '2d2a1f3f-8308-4a0c-bff2-f859ed18d46a' as JobEnvelope['payload']['workspaceId'],
    receiptId: '57f0902c-7da9-4930-9639-218247da141e',
  },
}

describe('InMemoryJobQueue', () => {
  it('deduplicates repeated delivery by stable job ID', () => {
    const queue = new InMemoryJobQueue({ maxAttempts: 3 })

    expect(queue.enqueue(job)).toEqual({ accepted: true })
    expect(queue.enqueue(job)).toEqual({ accepted: false })
    expect(queue.pendingCount).toBe(1)
  })

  it('rejects a reused job ID with a different intent', () => {
    const queue = new InMemoryJobQueue({ maxAttempts: 3 })
    queue.enqueue(job)

    expect(() => queue.enqueue({ ...job, correlationId: 'different-correlation' }))
      .toThrow('Job ID reused with a different payload')
  })

  it('retries only to the configured bound and then dead-letters the job', async () => {
    const queue = new InMemoryJobQueue({ maxAttempts: 3 })
    const handler = vi.fn().mockRejectedValue(new Error('temporary failure'))
    queue.enqueue(job)

    await queue.drain(handler)

    expect(handler).toHaveBeenCalledTimes(3)
    expect(queue.deadLetters).toEqual([{ job, attempts: 3, error: 'temporary failure' }])
    expect(queue.pendingCount).toBe(0)
  })

  it('marks a successful job complete so redelivery remains a no-op', async () => {
    const queue = new InMemoryJobQueue({ maxAttempts: 3 })
    queue.enqueue(job)
    await queue.drain(async () => undefined)

    expect(queue.enqueue(job)).toEqual({ accepted: false })
    expect(queue.completedCount).toBe(1)
  })
})
