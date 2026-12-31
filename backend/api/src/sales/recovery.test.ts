import { afterEach, expect, it, vi } from 'vitest'
import { MetaProviderError } from '../meta/meta-client.js'
import { commentIntervalMs, dmIntervalMs, pollRecovery, Recovery } from './recovery.js'

afterEach(() => { vi.useRealTimers() })

it.concurrent.each([[dmIntervalMs, 3000], [commentIntervalMs, 5000]])('checks again after %i ms including request time', async (interval, expected) => {
  const controller = new AbortController()
  const times: number[] = []
  const task = async () => {
    times.push(performance.now())
    if (times.length === 2) controller.abort()
    else await new Promise(resolve => setTimeout(resolve, 850))
    return 0
  }
  const timeout = setTimeout(() => controller.abort(), expected + 1500)
  try {
    await pollRecovery(controller.signal, interval, task, vi.fn())
    expect(times).toHaveLength(2)
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(expected - 25)
    expect(times[1] - times[0]).toBeLessThan(expected + 700)
  } finally { clearTimeout(timeout) }
}, 8000)

it('backs off on high usage or throttling without delaying another account', () => {
  vi.useFakeTimers()
  const recovery = new Recovery()
  recovery.received('first', 92)
  expect(recovery.ready('first')).toBe(false)
  expect(recovery.ready('second')).toBe(true)
  vi.advanceTimersByTime(120_000)
  expect(recovery.ready('first')).toBe(true)
  recovery.failed('first', new MetaProviderError({ stage: 'conversations', httpStatus: 429, retryAfterMs: 180_000 }))
  vi.advanceTimersByTime(179_999)
  expect(recovery.ready('first')).toBe(false)
  vi.advanceTimersByTime(1)
  expect(recovery.ready('first')).toBe(true)
})

it('avoids repeat database writes, retries failed reads and isolates connections', async () => {
  const recovery = new Recovery()
  const store = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValue(1)
  const save = (connection: string) => recovery.store(connection, ['1'], id => id, store)
  await expect(save('first')).rejects.toThrow('busy')
  expect(await save('first')).toBe(1)
  expect(await save('first')).toBe(0)
  expect(await save('second')).toBe(1)
  expect(store).toHaveBeenCalledTimes(3)
})
