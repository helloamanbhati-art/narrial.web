import type { WorkspaceCapability } from '@narrial/domain'
import type { AuthenticatedIdentity, WorkspaceAuthorizer } from '../auth/workspace-auth.js'

type AuditMetadata = Readonly<Record<string, unknown>>

export type AuditEventInput = Readonly<{
  workspaceId: string
  actorClerkUserId: string
  action: string
  targetType: string
  targetId: string
  beforeMetadata?: AuditMetadata
  afterMetadata?: AuditMetadata
  correlationId: string
}>

export interface AuditStore {
  append(event: AuditEventInput): Promise<void>
}

const redactedKey = /(?:access.?token|refresh.?token|authorization|password|secret|cookie|email|phone|ip.?address|username|comment.?text|body|content)/i
const safeAuditIdentifier = /^[A-Za-z0-9_.:-]{1,255}$/
const safeMetadataKeys = new Set([
  'actionType', 'attempts', 'changedFields', 'enabled', 'errorCode',
  'isAutomationEnabled', 'mode', 'provider', 'reasonCode', 'role',
  'scopeCount', 'state', 'status', 'version',
])

function sanitizeValue(value: unknown, key = ''): unknown {
  if (redactedKey.test(key)) return '[REDACTED]'
  if (Array.isArray(value)) {
    if (key && !safeMetadataKeys.has(key)) return '[REDACTED]'
    return value.slice(0, 100).map((item) => sanitizeValue(item))
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .slice(0, 100)
        .map(([nestedKey, nestedValue]) => [nestedKey, sanitizeValue(nestedValue, nestedKey)]),
    )
  }
  if (key && !safeMetadataKeys.has(key)) return '[REDACTED]'
  if (typeof value === 'string') return value.slice(0, 1000)
  return value
}

export function sanitizeAuditMetadata(metadata: AuditMetadata | undefined): AuditMetadata | undefined {
  return metadata ? sanitizeValue(metadata) as AuditMetadata : undefined
}

type MutationResult<Value> = Readonly<{
  value: Value
  after?: AuditMetadata
}>

export async function runAuditedMutation<Value>(input: Readonly<{
  authorizer: WorkspaceAuthorizer
  auditStore: AuditStore
  identity: AuthenticatedIdentity | null
  requestedWorkspaceId: string
  requiredCapability: WorkspaceCapability
  correlationId: string
  action: string
  target: Readonly<{ type: string; id: string }>
  before?: AuditMetadata
  mutate: () => Promise<MutationResult<Value>>
}>): Promise<Value> {
  if (![input.correlationId, input.action, input.target.type, input.target.id].every((value) => safeAuditIdentifier.test(value))) {
    throw Object.assign(new Error('Invalid audit context'), { code: 'INVALID_AUDIT_CONTEXT', status: 422 })
  }

  const context = await input.authorizer.authorize(
    input.identity,
    input.requestedWorkspaceId,
    input.requiredCapability,
  )
  const result = await input.mutate()
  await input.auditStore.append({
    workspaceId: context.workspaceId,
    actorClerkUserId: context.clerkUserId,
    action: input.action,
    targetType: input.target.type,
    targetId: input.target.id,
    correlationId: input.correlationId,
    beforeMetadata: sanitizeAuditMetadata(input.before),
    afterMetadata: sanitizeAuditMetadata(result.after),
  })
  return result.value
}
