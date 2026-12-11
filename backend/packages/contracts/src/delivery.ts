import { createSchema, failure, isIsoDateTime, isNonEmptyString, isRecord, success, type ValidationIssue } from './schema.js'

export type DeliveryResult =
  | Readonly<{ type: 'sent'; providerReplyId: string; sentAt: string }>
  | Readonly<{ type: 'retryableFailure'; code: string; retryAfterMs?: number }>
  | Readonly<{ type: 'permanentFailure'; code: string }>
  | Readonly<{ type: 'unknown'; correlationId: string }>

export const DeliveryResultSchema = createSchema<DeliveryResult>((value) => {
  if (!isRecord(value) || !isNonEmptyString(value.type)) {
    return failure({ path: 'type', message: 'Expected a delivery result type' })
  }
  const issues: ValidationIssue[] = []
  switch (value.type) {
    case 'sent':
      if (!isNonEmptyString(value.providerReplyId)) issues.push({ path: 'providerReplyId', message: 'Expected a non-empty string' })
      if (!isIsoDateTime(value.sentAt)) issues.push({ path: 'sentAt', message: 'Expected an ISO date-time string' })
      break
    case 'retryableFailure':
      if (!isNonEmptyString(value.code)) issues.push({ path: 'code', message: 'Expected a non-empty string' })
      if (value.retryAfterMs !== undefined && (!Number.isInteger(value.retryAfterMs) || (value.retryAfterMs as number) < 0)) issues.push({ path: 'retryAfterMs', message: 'Expected a non-negative integer' })
      break
    case 'permanentFailure':
      if (!isNonEmptyString(value.code)) issues.push({ path: 'code', message: 'Expected a non-empty string' })
      break
    case 'unknown':
      if (!isNonEmptyString(value.correlationId)) issues.push({ path: 'correlationId', message: 'Expected a non-empty string' })
      break
    default:
      issues.push({ path: 'type', message: 'Unknown delivery result type' })
  }
  return issues.length ? failure(...issues) : success(value as DeliveryResult)
})
