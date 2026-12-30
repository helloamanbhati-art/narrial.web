import { setTimeout as sleep } from 'node:timers/promises'

// One consumer per signal. Remember a notification that arrives during a DB
// check, and collapse bursts into one extra check. Polling still covers retries.
export class QueueWake {
  private next = new AbortController()

  notify() {
    this.next.abort()
  }

  async wait(stop: AbortSignal) {
    const signal = AbortSignal.any([stop, this.next.signal])
    if (!signal.aborted) await sleep(1500, undefined, { signal }).catch(() => undefined)
    this.next = new AbortController()
  }
}
