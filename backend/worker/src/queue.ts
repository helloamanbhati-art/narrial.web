import { JobEnvelopeSchema, type JobEnvelope } from '@narrial/contracts'

export type QueueOptions = Readonly<{ maxAttempts: number }>
export type EnqueueResult = Readonly<{ accepted: boolean }>
export type JobHandler = (job: JobEnvelope) => Promise<void>
export type DeadLetter = Readonly<{ job: JobEnvelope; attempts: number; error: string }>

export interface JobQueue {
  enqueue(job: JobEnvelope): Promise<EnqueueResult> | EnqueueResult
  ping(): Promise<boolean>
}

export class InMemoryJobQueue implements JobQueue {
  readonly #maxAttempts: number
  readonly #knownJobs = new Map<string, string>()
  readonly #pending: Array<{ job: JobEnvelope; attempts: number }> = []
  readonly #deadLetters: DeadLetter[] = []
  #completedCount = 0

  constructor(options: QueueOptions) {
    if (!Number.isInteger(options.maxAttempts) || options.maxAttempts < 1) {
      throw new Error('maxAttempts must be a positive integer')
    }
    this.#maxAttempts = options.maxAttempts
  }

  enqueue(input: JobEnvelope): EnqueueResult {
    const job = JobEnvelopeSchema.parse(input)
    const serialized = JSON.stringify(job)
    const existing = this.#knownJobs.get(job.jobId)
    if (existing && existing !== serialized) throw new Error('Job ID reused with a different payload')
    if (existing) return { accepted: false }
    this.#knownJobs.set(job.jobId, serialized)
    this.#pending.push({ job, attempts: 0 })
    return { accepted: true }
  }

  async drain(handler: JobHandler): Promise<void> {
    while (this.#pending.length > 0) {
      const entry = this.#pending.shift()!
      try {
        await handler(entry.job)
        this.#completedCount += 1
      } catch (error) {
        const attempts = entry.attempts + 1
        if (attempts < this.#maxAttempts) {
          this.#pending.push({ job: entry.job, attempts })
        } else {
          this.#deadLetters.push({
            job: entry.job,
            attempts,
            error: error instanceof Error ? error.message : 'Unknown job failure',
          })
        }
      }
    }
  }

  async ping(): Promise<boolean> {
    return true
  }

  get pendingCount(): number { return this.#pending.length }
  get completedCount(): number { return this.#completedCount }
  get deadLetters(): readonly DeadLetter[] { return this.#deadLetters }
}
