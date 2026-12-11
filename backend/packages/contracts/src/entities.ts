import type {
  CommentProcessingState,
  ConnectionState,
  DeliveryState,
  ReplyActionType,
  ReplyDraftStatus,
  ReplyIntent,
  ReplyPolicyMode,
} from './enums.js'
import type {
  CommentId,
  ConnectionId,
  DraftId,
  ReplyActionId,
  ThreadId,
  WorkspaceId,
} from './ids.js'
import type { ReplyDecision } from './schemas.js'

export type Workspace = Readonly<{
  id: WorkspaceId
  name: string
  isAutomationEnabled: boolean
  createdAt: string
  updatedAt: string
}>

export type ChannelConnection = Readonly<{
  id: ConnectionId
  workspaceId: WorkspaceId
  provider: 'INSTAGRAM'
  state: ConnectionState
  externalAccountId: string
  grantedScopes: readonly string[]
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}>

export type Comment = Readonly<{
  id: CommentId
  workspaceId: WorkspaceId
  connectionId: ConnectionId
  threadId: ThreadId
  externalCommentId: string
  parentExternalCommentId: string | null
  author: Readonly<{ externalUserId: string; username: string }>
  text: string
  state: CommentProcessingState
  providerCreatedAt: string
  createdAt: string
  updatedAt: string
}>

export type ReplyPolicy = Readonly<{
  workspaceId: WorkspaceId
  mode: ReplyPolicyMode
  allowedIntents: readonly ReplyIntent[]
  confidenceThreshold: number
  isPublicReplyEnabled: boolean
  isPrivateReplyEnabled: boolean
  version: number
}>

export type ReplyDraft = Readonly<{
  id: DraftId
  workspaceId: WorkspaceId
  commentId: CommentId
  decision: ReplyDecision
  status: ReplyDraftStatus
  version: number
  createdAt: string
  updatedAt: string
}>

export type ReplyAction = Readonly<{
  id: ReplyActionId
  workspaceId: WorkspaceId
  draftId: DraftId
  commentId: CommentId
  type: ReplyActionType
  text: string
  state: DeliveryState
  idempotencyKey: string
  createdAt: string
  updatedAt: string
}>
