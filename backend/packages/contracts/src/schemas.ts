import { replyIntents, riskLevels, type ReplyIntent, type RiskLevel } from './enums.js'
import { type KnowledgeFactId, KnowledgeFactIdSchema } from './ids.js'
import {
  createSchema,
  failure,
  isIsoDateTime,
  isNonEmptyString,
  isRecord,
  success,
  type ValidationIssue,
} from './schema.js'

export type ProviderComment = Readonly<{
  externalAccountId: string
  externalCommentId: string
  externalMediaId: string
  parentExternalCommentId: string | null
  author: Readonly<{ externalUserId: string; username: string }>
  text: string
  createdAt: string
}>

export const ProviderCommentSchema = createSchema<ProviderComment>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  for (const key of ['externalAccountId', 'externalCommentId', 'externalMediaId', 'text'] as const) {
    if (!isNonEmptyString(value[key])) issues.push({ path: key, message: 'Expected a non-empty string' })
  }
  if (value.parentExternalCommentId !== null && !isNonEmptyString(value.parentExternalCommentId)) {
    issues.push({ path: 'parentExternalCommentId', message: 'Expected a non-empty string or null' })
  }
  if (!isRecord(value.author)) {
    issues.push({ path: 'author', message: 'Expected an object' })
  } else {
    if (!isNonEmptyString(value.author.externalUserId)) issues.push({ path: 'author.externalUserId', message: 'Expected a non-empty string' })
    if (!isNonEmptyString(value.author.username)) issues.push({ path: 'author.username', message: 'Expected a non-empty string' })
  }
  if (!isIsoDateTime(value.createdAt)) issues.push({ path: 'createdAt', message: 'Expected an ISO date-time string' })
  return issues.length ? failure(...issues) : success(value as ProviderComment)
})

export type ReplyDecision = Readonly<{
  intent: ReplyIntent
  risk: RiskLevel
  publicReply: string | null
  privateReply: string | null
  citedFactIds: readonly KnowledgeFactId[]
  confidence: number
  reasonCodes: readonly string[]
  requiresHumanReview: boolean
}>

export const ReplyDecisionSchema = createSchema<ReplyDecision>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected an object' })
  const issues: ValidationIssue[] = []
  if (!replyIntents.includes(value.intent as ReplyIntent)) issues.push({ path: 'intent', message: 'Unknown reply intent' })
  if (!riskLevels.includes(value.risk as RiskLevel)) issues.push({ path: 'risk', message: 'Unknown risk level' })
  for (const key of ['publicReply', 'privateReply'] as const) {
    if (value[key] !== null && !isNonEmptyString(value[key])) issues.push({ path: key, message: 'Expected a non-empty string or null' })
  }
  if (!Array.isArray(value.citedFactIds) || value.citedFactIds.some((id) => !KnowledgeFactIdSchema.safeParse(id).success)) {
    issues.push({ path: 'citedFactIds', message: 'Expected an array of fact IDs' })
  }
  if (typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1) issues.push({ path: 'confidence', message: 'Expected a number from 0 to 1' })
  if (!Array.isArray(value.reasonCodes) || value.reasonCodes.some((code) => !isNonEmptyString(code))) issues.push({ path: 'reasonCodes', message: 'Expected non-empty reason codes' })
  if (typeof value.requiresHumanReview !== 'boolean') issues.push({ path: 'requiresHumanReview', message: 'Expected a boolean' })
  return issues.length ? failure(...issues) : success(value as ReplyDecision)
})

export type ApiError = Readonly<{
  error: Readonly<{ code: string; message: string; requestId: string; details?: unknown }>
}>

export const ApiErrorSchema = createSchema<ApiError>((value) => {
  if (!isRecord(value) || !isRecord(value.error)) return failure({ path: 'error', message: 'Expected an error object' })
  const issues: ValidationIssue[] = []
  for (const key of ['code', 'message', 'requestId'] as const) {
    if (!isNonEmptyString(value.error[key])) issues.push({ path: `error.${key}`, message: 'Expected a non-empty string' })
  }
  return issues.length ? failure(...issues) : success(value as ApiError)
})
