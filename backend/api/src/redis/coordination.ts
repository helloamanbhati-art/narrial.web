import { Redis, type RedisOptions } from 'ioredis'
import { createCountsCache } from './counts.js'
import { createPollGate } from './poll.js'

type Channel = 'DM' | 'COMMENT'

function settings(environment: NodeJS.ProcessEnv) {
  const flag = (name: string) => {
    const value = environment[name] ?? 'off'
    if (value !== 'on' && value !== 'off') throw new Error(`Invalid ${name}`)
    return value === 'on'
  }
  const wake = flag('NARRIAL_REDIS_WAKE')
  const summary = flag('NARRIAL_REDIS_SUMMARY')
  const recovery = flag('NARRIAL_REDIS_RECOVERY')
  if (!wake && !summary && !recovery) return
  const env = environment.NARRIAL_REDIS_ENV
  if (!env || !/^[a-z0-9-]{1,32}$/.test(env)) throw new Error('Invalid NARRIAL_REDIS_ENV')
  const url = URL.parse(environment.REDIS_URL ?? '')
  if (!url || !['redis:', 'rediss:'].includes(url.protocol) || !url.hostname ||
      !/^\/(?:\d+)?$|^$/.test(url.pathname) || url.search || url.hash || url.port === '0') throw new Error('Invalid REDIS_URL')
  if (environment.NODE_ENV === 'production' && url.protocol !== 'rediss:') throw new Error('Production requires rediss://')
  let options: RedisOptions
  try {
    options = {
      host: url.hostname.replace(/^\[|\]$/g, ''), port: Number(url.port || 6379),
      username: decodeURIComponent(url.username) || undefined,
      password: decodeURIComponent(url.password) || undefined, db: Number(url.pathname.slice(1)),
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
      connectTimeout: 1000, commandTimeout: 100, enableOfflineQueue: false,
      maxRetriesPerRequest: 0, autoResendUnfulfilledCommands: false,
      retryStrategy: attempt => Math.min(30_000, 250 * 2 ** Math.min(attempt, 7)) + Math.floor(Math.random() * 250),
    }
  } catch { throw new Error('Invalid REDIS_URL') }
  return { wake, summary, recovery, options, prefix: `narrial:${env}:v1:` }
}

export function createCoordination(environment: NodeJS.ProcessEnv, onRemoteWake?: (channel: Channel) => void) {
  const config = settings(environment)
  const counters = new Map<string, number>()
  function record(name: string) {
    counters.set(name, (counters.get(name) ?? 0) + 1)
  }
  const metrics = config && setInterval(() => {
    if (counters.size) console.info(JSON.stringify({ event: 'sales_redis', ...Object.fromEntries(counters) }))
    counters.clear()
  }, 60_000).unref()

  const prefix = config?.prefix ?? ''
  const topic = prefix + 'wake'
  const client = config && new Redis(config.options)
  client?.on('error', () => record('connection_error'))
  const subscriber = config?.wake && onRemoteWake
    ? new Redis({ ...config.options, autoResubscribe: false, commandTimeout: 2000 }) : undefined
  subscriber?.on('error', () => record('subscriber_error'))
  subscriber?.on('ready', () => {
    void subscriber.subscribe(topic).then(() => {
      record('subscribed')
      onRemoteWake?.('DM')
      onRemoteWake?.('COMMENT')
    }).catch(() => {
      record('subscribe_failed')
      if (subscriber.status === 'ready') subscriber.disconnect(true)
    })
  })
  subscriber?.on('message', (name, value) => {
    if (name !== topic || (value !== 'DM' && value !== 'COMMENT')) return
    record('wake_received')
    onRemoteWake?.(value)
  })

  let failures = 0
  let retryAt = 0
  let probing = false
  async function command<T>(run: (redis: Redis) => Promise<T>): Promise<T> {
    if (client?.status !== 'ready' || Date.now() < retryAt || probing) throw new Error('Redis unavailable')
    const probe = retryAt > 0
    if (probe) probing = true
    try {
      const result = await run(client)
      failures = retryAt = 0
      return result
    } catch {
      record('command_error')
      if (++failures >= 5) retryAt = Date.now() + 10_000
      throw new Error('Redis command failed')
    } finally {
      if (probe) probing = false
    }
  }

  const pending = new Map<Channel, NodeJS.Timeout>()
  return {
    counts: config?.summary ? createCountsCache(
      key => command(redis => redis.get(prefix + key)),
      (key, value, ttl) => command(redis => redis.set(prefix + key, value, 'EX', ttl)), record,
    ) : undefined,
    poll: config?.recovery ? createPollGate((script, keys, ...args) =>
      command(redis => redis.eval(script, keys.length, ...keys.map(key => prefix + key), ...args)), record) : undefined,
    publish(channel: Channel) {
      if (!config?.wake || pending.has(channel)) return
      pending.set(channel, setTimeout(() => {
        pending.delete(channel)
        void command(redis => redis.publish(topic, channel))
          .then(() => record('wake_published'), () => record('wake_dropped'))
      }, 25).unref())
    },
    close() {
      if (metrics) clearInterval(metrics)
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
      subscriber?.disconnect()
      client?.disconnect()
    },
  }
}
