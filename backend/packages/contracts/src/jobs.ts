import { createSchema, failure, isNonEmptyString, isRecord, success, type ValidationIssue } from './schema.js'
import type { WorkspaceId } from './ids.js'

export const jobTypes = ['PROCESS_WEBHOOK'] as const
export type JobType = (typeof jobTypes)[number]

export type ProcessWebhookJob = Readonly<{
  version: 1
  type: 'PROCESS_WEBHOOK'
  jobId: string
  correlationId: string
  payload: Readonly<{
    workspaceId: WorkspaceId
    receiptId: string
  }>
}>

export type JobEnvelope = ProcessWebhookJob

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const JobEnvelopeSchema = createSchema<JobEnvelope>((value) => {
  if (!isRecord(value)) return failure({ path: '$', message: 'Expected a job object' })

  const issues: ValidationIssue[] = []
  if (value.version !== 1) issues.push({ path: 'version', message: 'Unsupported job version' })
  if (value.type !== 'PROCESS_WEBHOOK') issues.push({ path: 'type', message: 'Unsupported job type' })
  if (!isNonEmptyString(value.jobId) || value.jobId.includes(':')) issues.push({ path: 'jobId', message: 'Expected a stable job ID without colons' })
  if (!isNonEmptyString(value.correlationId)) issues.push({ path: 'correlationId', message: 'Expected a correlation ID' })

  if (!isRecord(value.payload)) {
    issues.push({ path: 'payload', message: 'Expected a payload object' })
  } else {
    if (typeof value.payload.workspaceId !== 'string' || !uuidPattern.test(value.payload.workspaceId)) {
      issues.push({ path: 'payload.workspaceId', message: 'Expected a workspace UUID' })
    }
    if (typeof value.payload.receiptId !== 'string' || !uuidPattern.test(value.payload.receiptId)) {
      issues.push({ path: 'payload.receiptId', message: 'Expected a receipt UUID' })
    }
  }

  return issues.length ? failure(...issues) : success(value as unknown as JobEnvelope)
})
