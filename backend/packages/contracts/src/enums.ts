export const replyIntents = [
  'PRICE',
  'STORE_LOCATION',
  'DELIVERY_TIME',
  'CASH_ON_DELIVERY',
  'PRODUCT_LINK',
  'COLOUR_AVAILABILITY',
  'SIZE_AVAILABILITY',
  'GENERIC_INTEREST',
  'COMPLAINT',
  'ABUSE_OR_SPAM',
  'UNKNOWN',
] as const

export type ReplyIntent = typeof replyIntents[number]

export const riskLevels = ['LOW', 'MEDIUM', 'HIGH'] as const
export type RiskLevel = typeof riskLevels[number]

export const replyActionTypes = ['PUBLIC_REPLY', 'PRIVATE_REPLY', 'DM_REPLY'] as const
export type ReplyActionType = typeof replyActionTypes[number]

export const connectionStates = ['PENDING', 'ACTIVE', 'DEGRADED', 'REAUTH_REQUIRED', 'DISCONNECTED'] as const
export type ConnectionState = typeof connectionStates[number]

export const commentProcessingStates = [
  'RECEIVED', 'NORMALIZED', 'CLASSIFIED', 'DRAFTED', 'REVIEW_REQUIRED',
  'DELIVERY_QUEUED', 'DELIVERED', 'IGNORED', 'REJECTED', 'FAILED', 'CANCELLED', 'STALE',
] as const
export type CommentProcessingState = typeof commentProcessingStates[number]

export const deliveryStates = [
  'PENDING', 'CLAIMED', 'SENT', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'UNKNOWN', 'CANCELLED',
] as const
export type DeliveryState = typeof deliveryStates[number]

export const replyPolicyModes = ['APPROVAL_FIRST', 'AUTO_REPLY'] as const
export type ReplyPolicyMode = typeof replyPolicyModes[number]

export const replyDraftStatuses = ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED'] as const
export type ReplyDraftStatus = typeof replyDraftStatuses[number]

export const workspaceRoles = ['OWNER', 'OPERATOR', 'VIEWER'] as const
export type WorkspaceRole = typeof workspaceRoles[number]
