import { describe, expect, it } from 'vitest'
import { getWorkerHealth } from './health.js'

describe('worker health', () => {
  it('reports queue connectivity without configuration details', async () => {
    expect(await getWorkerHealth({ ping: async () => true })).toEqual({
      service: 'worker',
      status: 'ok',
      queue: { connected: true },
    })
  })

  it('degrades safely when the queue cannot be reached', async () => {
    const health = await getWorkerHealth({ ping: async () => { throw new Error('redis://secret@host') } })

    expect(health).toEqual({ service: 'worker', status: 'degraded', queue: { connected: false } })
    expect(JSON.stringify(health)).not.toContain('secret')
  })
})
