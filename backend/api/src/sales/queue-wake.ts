import { setTimeout as sleep } from 'node:timers/promises'

// One consumer per signal. Remember a notification that arrives during a DB
// check, and collapse bursts into one extra check. Polling still covers retries.
export class QueueWake {
  private next = new AbortController()

  constructor(private readonly publish?: () => void) {}

  notify() {
    this.next.abort()
    this.publish?.()
  }

  async wait(stop: AbortSignal, timeoutMs = 1500) {
    const signal = AbortSignal.any([stop, this.next.signal])
    if (!signal.aborted) await sleep(timeoutMs, undefined, { signal }).catch(() => undefined)
    this.next = new AbortController()
  }
}
