import {
  ConnectionHealthSchema,
  DeliveryResultSchema,
  ProviderCommentSchema,
  type ConnectionHealth,
  type DeliveryResult,
  type ProviderComment,
  type PublishPublicReplyInput,
} from '@narrial/contracts'

export type MetaReconciliationCursor = Readonly<{
  after: string | null
  since: string
}>

export type MetaCommentPage = Readonly<{
  comments: readonly ProviderComment[]
  next: MetaReconciliationCursor | null
}>

export interface MetaChannelProvider {
  getConnectionHealth(): Promise<ConnectionHealth>
  fetchComment(externalCommentId: string): Promise<ProviderComment | null>
  listComments(cursor: MetaReconciliationCursor): Promise<MetaCommentPage>
  publishPublicReply(input: PublishPublicReplyInput): Promise<DeliveryResult>
}

export type FakeMetaOptions = Readonly<{
  health: ConnectionHealth
  comments?: readonly ProviderComment[]
  publishResult?: DeliveryResult
  pageSize?: number
}>

export class FakeMetaChannelProvider implements MetaChannelProvider {
  readonly #health: ConnectionHealth
  readonly #comments: readonly ProviderComment[]
  readonly #publishResult: DeliveryResult
  readonly #pageSize: number
  readonly publishedReplies: PublishPublicReplyInput[] = []

  constructor(options: FakeMetaOptions) {
    this.#health = ConnectionHealthSchema.parse(options.health)
    this.#comments = (options.comments ?? []).map((comment) => ProviderCommentSchema.parse(comment))
    this.#publishResult = DeliveryResultSchema.parse(options.publishResult ?? {
      type: 'sent',
      providerReplyId: 'fake-reply-1',
      sentAt: '2026-12-11T00:00:00.000Z',
    })
    this.#pageSize = options.pageSize ?? 50
    if (!Number.isInteger(this.#pageSize) || this.#pageSize < 1) throw new Error('pageSize must be a positive integer')
  }

  async getConnectionHealth(): Promise<ConnectionHealth> {
    return this.#health
  }

  async fetchComment(externalCommentId: string): Promise<ProviderComment | null> {
    return this.#comments.find((comment) => comment.externalCommentId === externalCommentId) ?? null
  }

  async listComments(cursor: MetaReconciliationCursor): Promise<MetaCommentPage> {
    const since = Date.parse(cursor.since)
    if (Number.isNaN(since)) throw new Error('since must be an ISO date-time')
    const start = cursor.after === null ? 0 : Number.parseInt(cursor.after, 10)
    if (!Number.isInteger(start) || start < 0) throw new Error('after must be a non-negative offset')
    const eligible = this.#comments.filter((comment) => Date.parse(comment.createdAt) >= since)
    const comments = eligible.slice(start, start + this.#pageSize)
    const nextOffset = start + comments.length
    return {
      comments,
      next: nextOffset < eligible.length ? { since: cursor.since, after: String(nextOffset) } : null,
    }
  }

  async publishPublicReply(input: PublishPublicReplyInput): Promise<DeliveryResult> {
    this.publishedReplies.push(Object.freeze({ ...input }))
    return this.#publishResult
  }
}
