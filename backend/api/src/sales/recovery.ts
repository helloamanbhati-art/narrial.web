import { setTimeout as sleep } from 'node:timers/promises'
import { MetaProviderError } from '../meta/meta-client.js'
import type { QueueWake } from './queue-wake.js'

export const dmIntervalMs = 3_000
export const commentIntervalMs = 5_000

// Pace only backup reads. Webhook processing and queued sends remain independent.
// Keep cooldowns isolated by account and by channel.
export class Recovery {
  private readonly cooldown = new Map<string, { until: number; failures: number }>()
  private readonly seen = new Map<string, number>()

  constructor(readonly wake?: QueueWake) {}

  ready(account: string) {
    return (this.cooldown.get(account)?.until ?? 0) <= Date.now()
  }

  received(account: string, usage: number) {
    if (usage >= 75) {
      this.cooldown.set(account, { until: Date.now() + (usage >= 90 ? 120_000 : 30_000), failures: 0 })
    } else this.cooldown.delete(account)
  }

  failed(account: string, error: unknown) {
    const info = error instanceof MetaProviderError ? error.diagnostics : undefined
    const limited = info?.httpStatus === 429 || [4, 17, 32, 613, 80006].includes(info?.metaErrorCode ?? 0)
    const failures = (this.cooldown.get(account)?.failures ?? 0) + 1
    const delay = Math.min(300_000, (limited ? 60_000 : 10_000) * 2 ** (failures - 1))
    this.cooldown.set(account, { until: Date.now() + Math.max(delay, info?.retryAfterMs ?? 0), failures })
    return { limited, retryAfterMs: info?.retryAfterMs }
  }

  // Meta returns overlapping pages. Avoid running a transaction for every
  // unchanged item on every poll. The database still deduplicates webhooks,
  // restarts and other workers. Remember IDs only after successful processing.
  async store<T>(connection: string, rows: T[], id: (row: T) => unknown, save: (fresh: T[]) => Promise<number>) {
    const now = Date.now()
    for (const [key, expires] of this.seen) {
      if (expires > now) break
      this.seen.delete(key)
    }
    const key = (row: T) => connection + ':' + String(id(row))
    const fresh = rows.filter(row => !this.seen.has(key(row)))
    if (!fresh.length) return 0
    const count = await save(fresh)
    for (const row of fresh) this.seen.set(key(row), now + 300_000)
    while (this.seen.size > 10_000) this.seen.delete(this.seen.keys().next().value!)
    return count
  }
}

// Schedule from the start of the read so ordinary Graph latency doesn't
// accumulate. Never overlap two reads, or spin after a slow request.
export async function pollRecovery(signal: AbortSignal, interval: number, task: () => Promise<number>, onError: (error: unknown) => void) {
  while (!signal.aborted) {
    const started = Date.now()
    try {
      await task()
    } catch (error) { onError(error) }
    await sleep(Math.max(1_000, interval - (Date.now() - started)), undefined, { signal }).catch(() => undefined)
  }
}
