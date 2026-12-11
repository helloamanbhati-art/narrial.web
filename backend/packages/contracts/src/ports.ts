import { connectionStates, type ConnectionState } from './enums.js'
import type { DeliveryResult } from './delivery.js'
import type { ConnectionId, KnowledgeFactId } from './ids.js'
import type { ProviderComment, ReplyDecision } from './schemas.js'
import { createSchema, failure, isIsoDateTime, isNonEmptyString, isRecord, success, type ValidationIssue } from './schema.js'

export type ConnectionHealth = Readonly<{
  state: ConnectionState
  grantedScopes: readonly string[]
  expiresAt: string | null
}>

export const ConnectionHealthSchema = createSchema<ConnectionHealth>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  if (!connectionStates.includes(value.state as never)) issues.push({ path: 'state', message: 'Unknown connection state' })
  if (!Array.isArray(value.grantedScopes) || value.grantedScopes.some((scope) => !isNonEmptyString(scope))) issues.push({ path: 'grantedScopes', message: 'Expected an array of scopes' })
  if (value.expiresAt !== null && !isIsoDateTime(value.expiresAt)) issues.push({ path: 'expiresAt', message: 'Expected an ISO date-time string or null' })
  return issues.length ? failure(...issues) : success(value as ConnectionHealth)
})

export type PublishPublicReplyInput = Readonly<{
  externalCommentId: string
  text: string
  idempotencyKey: string
}>

export interface ChannelProvider {
  getConnectionHealth(input: Readonly<{ connectionId: ConnectionId }>): Promise<ConnectionHealth>
  fetchComment(input: Readonly<{ externalCommentId: string }>): Promise<ProviderComment | null>
  publishPublicReply(input: PublishPublicReplyInput): Promise<DeliveryResult>
}

export type ReplyModelInput = Readonly<{
  commentText: string
  facts: readonly Readonly<{ id: KnowledgeFactId; text: string }>[]
  tone: string | null
}>

export interface ReplyModel {
  generateReply(input: ReplyModelInput): Promise<ReplyDecision>
}
