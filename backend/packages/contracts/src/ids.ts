import { createSchema, failure, isNonEmptyString, success } from './schema.js'

declare const brand: unique symbol
export type BrandedId<Name extends string> = string & { readonly [brand]: Name }

export type WorkspaceId = BrandedId<'WorkspaceId'>
export type UserId = BrandedId<'UserId'>
export type ConnectionId = BrandedId<'ConnectionId'>
export type MediaId = BrandedId<'MediaId'>
export type ContactId = BrandedId<'ContactId'>
export type ThreadId = BrandedId<'ThreadId'>
export type CommentId = BrandedId<'CommentId'>
export type KnowledgeFactId = BrandedId<'KnowledgeFactId'>
export type DraftId = BrandedId<'DraftId'>
export type ReplyActionId = BrandedId<'ReplyActionId'>
export type AuditEventId = BrandedId<'AuditEventId'>

const idSchema = <Id extends string>(name: string) => createSchema<Id>((value) =>
  isNonEmptyString(value)
    ? success(value as Id)
    : failure({ path: '$', message: `${name} must be a non-empty string` }),
)

export const WorkspaceIdSchema = idSchema<WorkspaceId>('WorkspaceId')
export const UserIdSchema = idSchema<UserId>('UserId')
export const ConnectionIdSchema = idSchema<ConnectionId>('ConnectionId')
export const MediaIdSchema = idSchema<MediaId>('MediaId')
export const ContactIdSchema = idSchema<ContactId>('ContactId')
export const ThreadIdSchema = idSchema<ThreadId>('ThreadId')
export const CommentIdSchema = idSchema<CommentId>('CommentId')
export const KnowledgeFactIdSchema = idSchema<KnowledgeFactId>('KnowledgeFactId')
export const DraftIdSchema = idSchema<DraftId>('DraftId')
export const ReplyActionIdSchema = idSchema<ReplyActionId>('ReplyActionId')
export const AuditEventIdSchema = idSchema<AuditEventId>('AuditEventId')
