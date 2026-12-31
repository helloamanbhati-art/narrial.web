import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { createCoordination } from './coordination.js'
import { countFields, type Counts } from './counts.js'

it.skipIf(!process.env.NARRIAL_TEST_REDIS_URL)('coordinates independent clients with expiring test data', async () => {
  const env = { REDIS_URL: process.env.NARRIAL_TEST_REDIS_URL, NARRIAL_REDIS_ENV: 'test-' + randomUUID().slice(0, 12),
    NARRIAL_REDIS_WAKE: 'on', NARRIAL_REDIS_RECOVERY: 'on', NARRIAL_REDIS_SUMMARY: 'on' }
  const notify = vi.fn()
  const api = createCoordination(env)
  const worker = createCoordination(env, notify)
  try {
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('COMMENT'), { timeout: 10000 })
    notify.mockClear()
    api.publish('DM')
    api.publish('DM')
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith('DM'), { timeout: 3000 })
    const scope = [randomUUID(), randomUUID()] as const
    const leases = await Promise.all([api, worker].map(client => client.poll!(...scope, 'DM')))
    expect(leases.filter(Boolean)).toHaveLength(1)
    await leases.find(Boolean)!.finish(95)
    expect(await worker.poll!(...scope, 'DM')).toBeUndefined()
    const comment = await worker.poll!(...scope, 'COMMENT')
    expect(comment).toBeDefined()
    await comment!.finish(0)
    const counts = Object.fromEntries(countFields.map(field => [field, 2])) as Counts
    await api.counts!(scope[0], '7d', async () => counts)
    const cold = { ...counts, links: 3 }
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(await worker.counts!(scope[0], '7d', async () => cold)).toEqual(counts)
    expect(await worker.counts!(scope[0], 'all', async () => cold)).toEqual(cold)
    expect(notify).toHaveBeenCalledTimes(1)
  } finally {
    api.close()
    worker.close()
  }
}, 20000)
