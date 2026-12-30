import { QueueWake } from './queue-wake.js'
import { expect, it, vi } from 'vitest'
import { deliverSalesReply, processSalesInquiry } from './pipeline.js'
import { startDmRunner } from './dm-runner.js'

vi.mock('./pipeline.js', () => ({
  deliverSalesReply: vi.fn(async () => false),
  processSalesInquiry: vi.fn(async () => false),
  recoverSalesClaims: vi.fn(async () => undefined),
}))

it('wakes an idle DM runner immediately and coalesces repeated notifications', async () => {
  const wake = new QueueWake()
  const stop = startDmRunner({
    accounts: new Set(['123']), db: { query: vi.fn().mockResolvedValue({ rows: [] }), connect: vi.fn() },
    meta: { getSalesComment: vi.fn(), sendSalesMessage: vi.fn(), recentDirectMessages: vi.fn() },
    encryptionKey: new Uint8Array(32), trackingOrigin: 'https://example.com',
  }, undefined, wake)
  try {
    await new Promise(resolve => setImmediate(resolve))
    expect(processSalesInquiry).toHaveBeenCalledTimes(1)
    wake.notify()
    wake.notify()
    await new Promise(resolve => setImmediate(resolve))
    expect(deliverSalesReply).toHaveBeenCalledTimes(2)
    expect(processSalesInquiry).toHaveBeenCalledTimes(2)
  } finally {
    await stop?.()
  }
})
