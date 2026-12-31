import { randomUUID } from 'node:crypto'
import { commentIntervalMs, dmIntervalMs } from '../sales/recovery.js'

type Failure = { limited: boolean; retryAfterMs?: number }
export type PollLease = {
  expiresAt: number
  finish: (usage: number, failure?: Failure) => Promise<void>
}
export type AcquirePoll = (workspace: string, connection: string, channel: 'DM' | 'COMMENT') => Promise<PollLease | undefined>

const leaseMs = 30_000
// One owner for an account cycle. Pace from the start, even when a read is fast.
const acquire = `
  if redis.call('EXISTS', KEYS[1], KEYS[2]) > 0 then return 0 end
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
  redis.call('SET', KEYS[2], 1, 'PX', ARGV[3])
  return 1`

// An expired holder must never shorten a newer owner's cooldown.
const finish = `
  if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
  local usage = tonumber(ARGV[2])
  local delay = math.max(redis.call('PTTL', KEYS[2]), usage >= 90 and 120000 or usage >= 75 and 30000 or 0)
  local base = tonumber(ARGV[3])
  if base > 0 then
    local failures = redis.call('INCR', KEYS[3])
    delay = math.max(delay, tonumber(ARGV[4]), math.min(300000, base * 2 ^ math.min(failures - 1, 6)))
    redis.call('PEXPIRE', KEYS[3], delay + 600000)
  else
    redis.call('DEL', KEYS[3])
  end
  if delay > 0 then redis.call('SET', KEYS[2], 1, 'PX', delay) end
  redis.call('DEL', KEYS[1])
  return 1`

export function createPollGate(
  run: (script: string, keys: string[], ...args: (string | number)[]) => Promise<unknown>,
  record: (event: string) => void,
): AcquirePoll {
  return async (workspace, connection, channel) => {
    const scope = `poll:{${workspace}.${connection}.${channel}}`
    const keys = ['lease','next','failures'].map(name => `${scope}:${name}`)
    const owner = randomUUID()
    const expiresAt = Date.now() + leaseMs
    const period = channel === 'DM' ? dmIntervalMs : commentIntervalMs
    const granted = await run(acquire, keys, owner, leaseMs, period).catch(() => undefined)
    if (granted !== 1) {
      record(granted === 0 ? 'poll_busy' : 'poll_unavailable')
      return
    }
    record('poll_acquired')
    return {
      expiresAt,
      async finish(usage, failure) {
        const base = failure ? failure.limited ? 60_000 : 10_000 : 0
        const retry = Math.max(0, Math.ceil(failure?.retryAfterMs ?? 0))
        const result = await run(finish, keys, owner, usage, base, retry).catch(() => undefined)
        record(result === 1 ? 'poll_finished' : 'poll_finish_skipped')
      },
    }
  }
}
