export const countFields = [
  'handled', 'links', 'commentReplies', 'directMessages', 'trackedMessages', 'clickedMessages',
  'linkOpens', 'timeSavedMinutes', 'newContacts', 'aiCalls', 'aiTokens',
] as const

export type Counts = Record<typeof countFields[number], number>
export type CountsCache = (workspace: string, range: '24h' | '7d' | '30d' | 'all', load: () => Promise<Counts>) => Promise<Counts>

function valid(value: unknown): value is Counts {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== countFields.length) return false
  const row = value as Counts
  return countFields.every(field => Number.isSafeInteger(row[field]) && row[field] >= 0)
}

export function createCountsCache(
  get: (key: string) => Promise<string | null>,
  set: (key: string, payload: string, ttl: number) => Promise<unknown>,
  record?: (event: string) => void,
): CountsCache {
  const pending = new Map<string, Promise<Counts>>()
  async function read(key: string, load: () => Promise<Counts>) {
    try {
      const raw = await get(key)
      if (raw && Buffer.byteLength(raw) <= 2048) {
        const cached: unknown = JSON.parse(raw)
        if (valid(cached)) {
          record?.('summary_hit')
          return cached
        }
      }
    } catch { /* A malformed entry or a Redis outage is a miss. */ }
    record?.('summary_miss')
    const counts = await load()
    if (valid(counts)) {
      void set(key, JSON.stringify(counts), 12 + Math.floor(Math.random() * 4)).catch(() => undefined)
    }
    return counts
  }
  return (workspace, range, load) => {
    const key = `summary:${workspace}:${range}`
    const active = pending.get(key)
    if (active) return active
    if (pending.size >= 256) return load()
    const result = read(key, load).finally(() => pending.delete(key))
    pending.set(key, result)
    return result
  }
}
