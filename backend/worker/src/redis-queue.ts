import { JobEnvelopeSchema, type JobEnvelope } from '@narrial/contracts'
import { Queue, Worker, type ConnectionOptions, type JobsOptions } from 'bullmq'
import type { DeadLetter, EnqueueResult, JobHandler, JobQueue } from './queue.js'

const queueName = 'narrial-jobs'

export type RedisJobQueueOptions = Readonly<{
  redisUrl: string
  maxAttempts?: number
  retryDelayMs?: number
}>

export class RedisJobQueue implements JobQueue {
  readonly #connection: ConnectionOptions
  readonly #queue: Queue<JobEnvelope, void, JobEnvelope['type']>
  readonly #jobOptions: JobsOptions

  constructor(options: RedisJobQueueOptions) {
    this.#connection = parseRedisConnection(options.redisUrl)
    this.#queue = new Queue<JobEnvelope, void, JobEnvelope['type']>(queueName, { connection: this.#connection })
    this.#jobOptions = {
      attempts: options.maxAttempts ?? 3,
      backoff: { type: 'exponential', delay: options.retryDelayMs ?? 1_000 },
      removeOnComplete: false,
      removeOnFail: false,
    }
  }

  async enqueue(input: JobEnvelope): Promise<EnqueueResult> {
    const job = JobEnvelopeSchema.parse(input)
    const existing = await this.#queue.getJob(job.jobId)
    if (existing && JSON.stringify(existing.data) !== JSON.stringify(job)) {
      throw new Error('Job ID reused with a different payload')
    }
    if (existing) return { accepted: false }
    const stored = await this.#queue.add(job.type, job, { ...this.#jobOptions, jobId: job.jobId })
    if (JSON.stringify(stored.data) !== JSON.stringify(job)) {
      throw new Error('Job ID reused with a different payload')
    }
    return { accepted: true }
  }

  createWorker(handler: JobHandler): Worker<JobEnvelope, void, JobEnvelope['type']> {
    return new Worker<JobEnvelope, void, JobEnvelope['type']>(queueName, async (queuedJob) => {
      await handler(JobEnvelopeSchema.parse(queuedJob.data))
    }, { connection: this.#connection })
  }

  async ping(): Promise<boolean> {
    await this.#queue.waitUntilReady()
    return true
  }

  async getDeadLetters(start = 0, end = 99): Promise<readonly DeadLetter[]> {
    const failed = await this.#queue.getFailed(start, end)
    return failed.map((job) => ({
      job: JobEnvelopeSchema.parse(job.data),
      attempts: job.attemptsMade,
      error: job.failedReason || 'Unknown job failure',
    }))
  }

  async close(): Promise<void> {
    await this.#queue.close()
  }
}

function parseRedisConnection(redisUrl: string): ConnectionOptions {
  const url = new URL(redisUrl)
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') throw new Error('REDIS_URL must use redis:// or rediss://')
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
    maxRetriesPerRequest: null,
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  }
}
