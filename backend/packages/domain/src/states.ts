import type { CommentProcessingState, ConnectionState, DeliveryState } from '@narrial/contracts'

export type { CommentProcessingState, ConnectionState, DeliveryState } from '@narrial/contracts'

const commentTransitions: Record<CommentProcessingState, readonly CommentProcessingState[]> = {
  RECEIVED: ['NORMALIZED', 'IGNORED', 'FAILED'],
  NORMALIZED: ['CLASSIFIED', 'IGNORED', 'FAILED', 'STALE'],
  CLASSIFIED: ['DRAFTED', 'REVIEW_REQUIRED', 'IGNORED', 'FAILED', 'STALE'],
  DRAFTED: ['REVIEW_REQUIRED', 'DELIVERY_QUEUED', 'REJECTED', 'FAILED', 'CANCELLED', 'STALE'],
  REVIEW_REQUIRED: ['DRAFTED', 'DELIVERY_QUEUED', 'REJECTED', 'CANCELLED', 'STALE'],
  DELIVERY_QUEUED: ['DELIVERED', 'FAILED', 'CANCELLED'],
  DELIVERED: [],
  IGNORED: [],
  REJECTED: [],
  FAILED: [],
  CANCELLED: [],
  STALE: [],
}

const deliveryTransitions: Record<DeliveryState, readonly DeliveryState[]> = {
  PENDING: ['CLAIMED', 'CANCELLED'],
  CLAIMED: ['SENT', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'UNKNOWN'],
  RETRYABLE_FAILURE: ['PENDING', 'PERMANENT_FAILURE', 'CANCELLED'],
  UNKNOWN: ['PENDING', 'SENT', 'PERMANENT_FAILURE'],
  SENT: [],
  PERMANENT_FAILURE: [],
  CANCELLED: [],
}

const connectionTransitions: Record<ConnectionState, readonly ConnectionState[]> = {
  PENDING: ['ACTIVE', 'DEGRADED', 'REAUTH_REQUIRED', 'DISCONNECTED'],
  ACTIVE: ['DEGRADED', 'REAUTH_REQUIRED', 'DISCONNECTED'],
  DEGRADED: ['ACTIVE', 'REAUTH_REQUIRED', 'DISCONNECTED'],
  REAUTH_REQUIRED: ['ACTIVE', 'DISCONNECTED'],
  DISCONNECTED: [],
}

function assertTransition<State extends string>(
  kind: string,
  transitions: Record<State, readonly State[]>,
  from: State,
  to: State,
): State {
  if (!transitions[from].includes(to)) {
    throw new Error(`Invalid ${kind} transition: ${from} -> ${to}`)
  }
  return to
}

export const assertCommentTransition = (from: CommentProcessingState, to: CommentProcessingState) =>
  assertTransition('comment', commentTransitions, from, to)

export const assertDeliveryTransition = (from: DeliveryState, to: DeliveryState) =>
  assertTransition('delivery', deliveryTransitions, from, to)

export const assertConnectionTransition = (from: ConnectionState, to: ConnectionState) =>
  assertTransition('connection', connectionTransitions, from, to)
