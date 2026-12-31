import { expect, it, vi } from 'vitest'
import { createCoordination } from './coordination.js'
import { countFields, createCountsCache, type Counts } from './counts.js'
import { QueueWake } from '../sales/queue-wake.js'

const counts = Object.fromEntries(countFields.map(field => [field, 1])) as Counts

it('needs no Redis endpoint by default and rejects invalid active settings without exposing secrets', () => {
  const local = createCoordination({ REDIS_URL: 'unused' })
  expect(local.counts).toBeUndefined()
  expect(local.poll).toBeUndefined()
  local.close()
  const env = { NARRIAL_REDIS_SUMMARY: 'on', REDIS_URL: 'redis://user:secret@localhost:6379' }
  expect(() => createCoordination(env)).toThrow(/NARRIAL_REDIS_ENV/)
  expect(() => createCoordination({ ...env, NARRIAL_REDIS_ENV: 'test', NODE_ENV: 'production' })).toThrow(/rediss/)
  expect(() => createCoordination({ NARRIAL_REDIS_WAKE: 'yes' })).toThrow(/NARRIAL_REDIS_WAKE/)
  expect(() => createCoordination({ ...env, NARRIAL_REDIS_ENV: 'test', REDIS_URL: 'secret' })).toThrow(/^Invalid REDIS_URL$/)
})

it('retains local notifications and SQL reads when Redis is unavailable', async () => {
  const redis = createCoordination({ REDIS_URL: 'redis://127.0.0.1:1', NARRIAL_REDIS_ENV: 'test',
    NARRIAL_REDIS_WAKE: 'on', NARRIAL_REDIS_RECOVERY: 'on', NARRIAL_REDIS_SUMMARY: 'on' })
  try {
    const wake = new QueueWake(() => redis.publish('DM'))
    wake.notify()
    await wake.wait(new AbortController().signal, 5000)
    expect(await redis.counts!('tenant', 'all', async () => counts)).toEqual(counts)
    expect(await redis.poll!('tenant','connection','COMMENT')).toBeUndefined()
  } finally { redis.close() }
}, 2000)

it('coalesces only identical reads, validates cached fields and never repeats a failed SQL load', async () => {
  const load = vi.fn(async () => counts)
  const get = vi.fn(async () => '{')
  const set = vi.fn().mockRejectedValue(new Error('offline'))
  const cache = createCountsCache(get, set)
  await Promise.all(['a','a','b'].map(id => cache(id,'7d', load)))
  expect(load).toHaveBeenCalledTimes(2)
  get.mockResolvedValue(JSON.stringify({ ...counts, secret: 'x' }))
  await cache('a','7d', load)
  get.mockResolvedValue(JSON.stringify({ ...counts, links: -1 }))
  await cache('a','7d', load)
  expect(load).toHaveBeenCalledTimes(4)
  get.mockResolvedValue(JSON.stringify(counts))
  expect(await cache('a','7d', load)).toEqual(counts)
  expect(load).toHaveBeenCalledTimes(4)
  get.mockRejectedValue(new Error('timeout'))
  load.mockRejectedValueOnce(new Error('sql'))
  await expect(cache('a','7d',load)).rejects.toThrow('sql')
  await cache('a','7d',load)
  expect(load).toHaveBeenCalledTimes(6)
})
