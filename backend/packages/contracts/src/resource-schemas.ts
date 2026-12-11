import {
  commentProcessingStates,
  connectionStates,
  deliveryStates,
  replyActionTypes,
  replyDraftStatuses,
  replyIntents,
  replyPolicyModes,
} from './enums.js'
import type { ChannelConnection, Comment, ReplyAction, ReplyDraft, ReplyPolicy, Workspace } from './entities.js'
import {
  CommentIdSchema,
  ConnectionIdSchema,
  DraftIdSchema,
  ReplyActionIdSchema,
  ThreadIdSchema,
  WorkspaceIdSchema,
} from './ids.js'
import { createSchema, failure, isIsoDateTime, isNonEmptyString, isRecord, success, type RuntimeSchema, type ValidationIssue } from './schema.js'
import { ReplyDecisionSchema } from './schemas.js'

const addIdIssue = (schema: RuntimeSchema<string>, value: unknown, path: string, issues: ValidationIssue[]) => {
  if (!schema.safeParse(value).success) issues.push({ path, message: 'Expected a valid ID' })
}

const addDateIssue = (value: unknown, path: string, issues: ValidationIssue[], nullable = false) => {
  if (!(nullable && value === null) && !isIsoDateTime(value)) issues.push({ path, message: 'Expected an ISO date-time string' })
}

const addStringIssue = (value: unknown, path: string, issues: ValidationIssue[], nullable = false) => {
  if (!(nullable && value === null) && !isNonEmptyString(value)) issues.push({ path, message: 'Expected a non-empty string' })
}

export const WorkspaceSchema = createSchema<Workspace>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(WorkspaceIdSchema, value.id, 'id', issues)
  addStringIssue(value.name, 'name', issues)
  if (typeof value.isAutomationEnabled !== 'boolean') issues.push({ path: 'isAutomationEnabled', message: 'Expected a boolean' })
  addDateIssue(value.createdAt, 'createdAt', issues)
  addDateIssue(value.updatedAt, 'updatedAt', issues)
  return issues.length ? failure(...issues) : success(value as Workspace)
})

export const ChannelConnectionSchema = createSchema<ChannelConnection>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(ConnectionIdSchema, value.id, 'id', issues)
  addIdIssue(WorkspaceIdSchema, value.workspaceId, 'workspaceId', issues)
  if (value.provider !== 'INSTAGRAM') issues.push({ path: 'provider', message: 'Unsupported provider' })
  if (!connectionStates.includes(value.state as never)) issues.push({ path: 'state', message: 'Unknown connection state' })
  addStringIssue(value.externalAccountId, 'externalAccountId', issues)
  if (!Array.isArray(value.grantedScopes) || value.grantedScopes.some((scope) => !isNonEmptyString(scope))) issues.push({ path: 'grantedScopes', message: 'Expected an array of scopes' })
  addDateIssue(value.expiresAt, 'expiresAt', issues, true)
  addDateIssue(value.createdAt, 'createdAt', issues)
  addDateIssue(value.updatedAt, 'updatedAt', issues)
  return issues.length ? failure(...issues) : success(value as ChannelConnection)
})

export const CommentSchema = createSchema<Comment>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(CommentIdSchema, value.id, 'id', issues)
  addIdIssue(WorkspaceIdSchema, value.workspaceId, 'workspaceId', issues)
  addIdIssue(ConnectionIdSchema, value.connectionId, 'connectionId', issues)
  addIdIssue(ThreadIdSchema, value.threadId, 'threadId', issues)
  addStringIssue(value.externalCommentId, 'externalCommentId', issues)
  addStringIssue(value.parentExternalCommentId, 'parentExternalCommentId', issues, true)
  if (!isRecord(value.author) || !isNonEmptyString(value.author.externalUserId) || !isNonEmptyString(value.author.username)) issues.push({ path: 'author', message: 'Expected a valid author' })
  addStringIssue(value.text, 'text', issues)
  if (!commentProcessingStates.includes(value.state as never)) issues.push({ path: 'state', message: 'Unknown comment state' })
  addDateIssue(value.providerCreatedAt, 'providerCreatedAt', issues)
  addDateIssue(value.createdAt, 'createdAt', issues)
  addDateIssue(value.updatedAt, 'updatedAt', issues)
  return issues.length ? failure(...issues) : success(value as Comment)
})

export const ReplyPolicySchema = createSchema<ReplyPolicy>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(WorkspaceIdSchema, value.workspaceId, 'workspaceId', issues)
  if (!replyPolicyModes.includes(value.mode as never)) issues.push({ path: 'mode', message: 'Unknown policy mode' })
  if (!Array.isArray(value.allowedIntents) || value.allowedIntents.some((intent) => !replyIntents.includes(intent))) issues.push({ path: 'allowedIntents', message: 'Expected known reply intents' })
  if (typeof value.confidenceThreshold !== 'number' || value.confidenceThreshold < 0 || value.confidenceThreshold > 1) issues.push({ path: 'confidenceThreshold', message: 'Expected a number from 0 to 1' })
  if (typeof value.isPublicReplyEnabled !== 'boolean') issues.push({ path: 'isPublicReplyEnabled', message: 'Expected a boolean' })
  if (typeof value.isPrivateReplyEnabled !== 'boolean') issues.push({ path: 'isPrivateReplyEnabled', message: 'Expected a boolean' })
  if (!Number.isInteger(value.version) || (value.version as number) < 1) issues.push({ path: 'version', message: 'Expected a positive integer' })
  return issues.length ? failure(...issues) : success(value as ReplyPolicy)
})

export const ReplyDraftSchema = createSchema<ReplyDraft>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(DraftIdSchema, value.id, 'id', issues)
  addIdIssue(WorkspaceIdSchema, value.workspaceId, 'workspaceId', issues)
  addIdIssue(CommentIdSchema, value.commentId, 'commentId', issues)
  if (!ReplyDecisionSchema.safeParse(value.decision).success) issues.push({ path: 'decision', message: 'Expected a valid reply decision' })
  if (!replyDraftStatuses.includes(value.status as never)) issues.push({ path: 'status', message: 'Unknown draft status' })
  if (!Number.isInteger(value.version) || (value.version as number) < 1) issues.push({ path: 'version', message: 'Expected a positive integer' })
  addDateIssue(value.createdAt, 'createdAt', issues)
  addDateIssue(value.updatedAt, 'updatedAt', issues)
  return issues.length ? failure(...issues) : success(value as ReplyDraft)
})

export const ReplyActionSchema = createSchema<ReplyAction>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  addIdIssue(ReplyActionIdSchema, value.id, 'id', issues)
  addIdIssue(WorkspaceIdSchema, value.workspaceId, 'workspaceId', issues)
  addIdIssue(DraftIdSchema, value.draftId, 'draftId', issues)
  addIdIssue(CommentIdSchema, value.commentId, 'commentId', issues)
  if (!replyActionTypes.includes(value.type as never)) issues.push({ path: 'type', message: 'Unknown action type' })
  addStringIssue(value.text, 'text', issues)
  if (!deliveryStates.includes(value.state as never)) issues.push({ path: 'state', message: 'Unknown delivery state' })
  addStringIssue(value.idempotencyKey, 'idempotencyKey', issues)
  addDateIssue(value.createdAt, 'createdAt', issues)
  addDateIssue(value.updatedAt, 'updatedAt', issues)
  return issues.length ? failure(...issues) : success(value as ReplyAction)
})
