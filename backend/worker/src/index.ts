import { getWorkerHealth } from './health.js'
import { RedisJobQueue } from './redis-queue.js'

const redisUrl = process.env.REDIS_URL
if (!redisUrl) throw new Error('REDIS_URL is required')

const queue = new RedisJobQueue({ redisUrl })
console.info(JSON.stringify(await getWorkerHealth(queue)))
