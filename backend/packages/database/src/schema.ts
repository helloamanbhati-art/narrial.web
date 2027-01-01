import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  commentProcessingStates,
  connectionStates,
  deliveryStates,
  replyActionTypes,
  replyDraftStatuses,
  replyIntents,
  replyPolicyModes,
  riskLevels,
  workspaceRoles,
} from '@narrial/contracts'

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}

export const workspaceRoleEnum = pgEnum('workspace_role', workspaceRoles)
export const connectionStateEnum = pgEnum('connection_state', connectionStates)
export const commentProcessingStateEnum = pgEnum('comment_processing_state', commentProcessingStates)
export const replyIntentEnum = pgEnum('reply_intent', replyIntents)
export const riskLevelEnum = pgEnum('risk_level', riskLevels)
export const replyPolicyModeEnum = pgEnum('reply_policy_mode', replyPolicyModes)
export const replyDraftStatusEnum = pgEnum('reply_draft_status', replyDraftStatuses)
export const replyActionTypeEnum = pgEnum('reply_action_type', replyActionTypes)
export const deliveryStateEnum = pgEnum('delivery_state', deliveryStates)
export const providerEnum = pgEnum('provider', ['INSTAGRAM'])
export const threadStateEnum = pgEnum('thread_state', ['OPEN', 'RESOLVED'])
export const webhookProcessingStateEnum = pgEnum('webhook_processing_state', ['RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED'])
export const knowledgeSourceTypeEnum = pgEnum('knowledge_source_type', ['FAQ', 'POLICY', 'BUSINESS', 'PRODUCT', 'LINK', 'TONE'])
export const knowledgeStatusEnum = pgEnum('knowledge_status', ['DRAFT', 'APPROVED', 'STALE', 'ARCHIVED'])

export const workspaces = pgTable('workspaces', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  ownerClerkUserId: text('owner_clerk_user_id').notNull(),
  isAutomationEnabled: boolean('is_automation_enabled').notNull().default(false),
  retentionDays: integer('retention_days').notNull().default(90),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  check('workspaces_name_nonempty', sql`length(btrim(${table.name})) > 0`),
  check('workspaces_retention_days_positive', sql`${table.retentionDays} > 0`),
  check('workspaces_version_positive', sql`${table.version} > 0`),
])

export const workspaceMembers = pgTable('workspace_members', {
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  clerkUserId: text('clerk_user_id').notNull(),
  role: workspaceRoleEnum('role').notNull(),
  ...timestamps,
}, (table) => [
  primaryKey({ name: 'workspace_members_pk', columns: [table.workspaceId, table.clerkUserId] }),
  index('workspace_members_user_idx').on(table.clerkUserId),
])

export const instagramOauthTransactions = pgTable('instagram_oauth_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  clerkUserId: text('clerk_user_id').notNull(),
  stateHash: text('state_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique('instagram_oauth_transactions_state_hash_unique').on(table.stateHash),
  index('instagram_oauth_transactions_workspace_idx').on(table.workspaceId),
  index('instagram_oauth_transactions_expires_idx').on(table.expiresAt),
  check('instagram_oauth_transactions_state_hash_length', sql`length(${table.stateHash}) = 64`),
])

export const channelConnections = pgTable('channel_connections', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  provider: providerEnum('provider').notNull(),
  externalAccountId: text('external_account_id').notNull(),
  accountUsername: text('account_username'),
  state: connectionStateEnum('state').notNull().default('PENDING'),
  encryptedTokenReference: text('encrypted_token_reference'),
  grantedScopes: text('granted_scopes').array().notNull().default(sql`ARRAY[]::text[]`),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  lastHealthCheckedAt: timestamp('last_health_checked_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('channel_connections_provider_account_unique').on(table.provider, table.externalAccountId),
  unique('channel_connections_workspace_provider_unique').on(table.workspaceId, table.provider),
  unique('channel_connections_workspace_id_unique').on(table.workspaceId, table.id),
  index('channel_connections_workspace_idx').on(table.workspaceId),
  check('channel_connections_version_positive', sql`${table.version} > 0`),
])

export const instagramConnectionCredentials = pgTable('instagram_connection_credentials', {
  connectionId: uuid('connection_id').primaryKey().references(() => channelConnections.id, { onDelete: 'cascade' }),
  encryptedAccessToken: text('encrypted_access_token').notNull(),
  initializationVector: text('initialization_vector').notNull(),
  authenticationTag: text('authentication_tag').notNull(),
  encryptionKeyVersion: integer('encryption_key_version').notNull().default(1),
  ...timestamps,
}, (table) => [
  check('instagram_connection_credentials_key_version_positive', sql`${table.encryptionKeyVersion} > 0`),
])

export const mediaItems = pgTable('media_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  externalMediaId: text('external_media_id').notNull(),
  mediaType: text('media_type').notNull(),
  permalink: text('permalink'),
  captionExcerpt: text('caption_excerpt'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  isAutomationPaused: boolean('is_automation_paused').notNull().default(false),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('media_items_connection_external_unique').on(table.connectionId, table.externalMediaId),
  unique('media_items_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'media_items_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }),
  index('media_items_workspace_idx').on(table.workspaceId),
])

export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  externalUserId: text('external_user_id').notNull(),
  usernameSnapshot: text('username_snapshot'),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('contacts_connection_external_user_unique').on(table.connectionId, table.externalUserId),
  unique('contacts_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'contacts_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }),
  index('contacts_workspace_idx').on(table.workspaceId),
])

export const webhookReceipts = pgTable('webhook_receipts', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  provider: providerEnum('provider').notNull(),
  deduplicationKey: text('deduplication_key').notNull(),
  externalEventId: text('external_event_id'),
  signatureValid: boolean('signature_valid').notNull(),
  processingState: webhookProcessingStateEnum('processing_state').notNull().default('RECEIVED'),
  encryptedBody: text('encrypted_body').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (table) => [
  unique('webhook_receipts_provider_deduplication_unique').on(table.provider, table.deduplicationKey),
  unique('webhook_receipts_workspace_id_unique').on(table.workspaceId, table.id),
  index('webhook_receipts_workspace_received_idx').on(table.workspaceId, table.receivedAt),
])

export const commentThreads = pgTable('comment_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  mediaId: uuid('media_id').notNull().references(() => mediaItems.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').notNull().references(() => contacts.id, { onDelete: 'restrict' }),
  rootExternalCommentId: text('root_external_comment_id').notNull(),
  state: threadStateEnum('state').notNull().default('OPEN'),
  assignedClerkUserId: text('assigned_clerk_user_id'),
  isAutomationPaused: boolean('is_automation_paused').notNull().default(false),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('comment_threads_connection_root_unique').on(table.connectionId, table.rootExternalCommentId),
  unique('comment_threads_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'comment_threads_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }),
  foreignKey({ name: 'comment_threads_workspace_media_fk', columns: [table.workspaceId, table.mediaId], foreignColumns: [mediaItems.workspaceId, mediaItems.id] }),
  foreignKey({ name: 'comment_threads_workspace_contact_fk', columns: [table.workspaceId, table.contactId], foreignColumns: [contacts.workspaceId, contacts.id] }),
  index('comment_threads_workspace_state_idx').on(table.workspaceId, table.state),
])

export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  threadId: uuid('thread_id').notNull().references(() => commentThreads.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').notNull().references(() => contacts.id, { onDelete: 'restrict' }),
  receiptId: uuid('receipt_id').references(() => webhookReceipts.id, { onDelete: 'set null' }),
  provider: providerEnum('provider').notNull(),
  externalCommentId: text('external_comment_id').notNull(),
  parentExternalCommentId: text('parent_external_comment_id'),
  text: text('text').notNull(),
  state: commentProcessingStateEnum('state').notNull().default('RECEIVED'),
  providerCreatedAt: timestamp('provider_created_at', { withTimezone: true }).notNull(),
  providerUpdatedAt: timestamp('provider_updated_at', { withTimezone: true }).notNull(),
  isDeleted: boolean('is_deleted').notNull().default(false),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('comments_provider_external_comment_unique').on(table.provider, table.externalCommentId),
  unique('comments_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'comments_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }),
  foreignKey({ name: 'comments_workspace_thread_fk', columns: [table.workspaceId, table.threadId], foreignColumns: [commentThreads.workspaceId, commentThreads.id] }),
  foreignKey({ name: 'comments_workspace_contact_fk', columns: [table.workspaceId, table.contactId], foreignColumns: [contacts.workspaceId, contacts.id] }),
  foreignKey({ name: 'comments_workspace_receipt_fk', columns: [table.workspaceId, table.receiptId], foreignColumns: [webhookReceipts.workspaceId, webhookReceipts.id] }),
  index('comments_workspace_thread_idx').on(table.workspaceId, table.threadId),
  check('comments_version_positive', sql`${table.version} > 0`),
])

export const knowledgeSources = pgTable('knowledge_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  type: knowledgeSourceTypeEnum('type').notNull(),
  title: text('title').notNull(),
  status: knowledgeStatusEnum('status').notNull().default('DRAFT'),
  ownerClerkUserId: text('owner_clerk_user_id').notNull(),
  freshnessCheckedAt: timestamp('freshness_checked_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('knowledge_sources_workspace_id_unique').on(table.workspaceId, table.id),
  index('knowledge_sources_workspace_status_idx').on(table.workspaceId, table.status),
  check('knowledge_sources_version_positive', sql`${table.version} > 0`),
])

export const knowledgeFacts = pgTable('knowledge_facts', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  sourceId: uuid('source_id').notNull().references(() => knowledgeSources.id, { onDelete: 'cascade' }),
  subject: text('subject').notNull(),
  predicate: text('predicate').notNull(),
  value: text('value').notNull(),
  link: text('link'),
  searchableText: text('searchable_text').notNull(),
  validFrom: timestamp('valid_from', { withTimezone: true }),
  validUntil: timestamp('valid_until', { withTimezone: true }),
  status: knowledgeStatusEnum('status').notNull().default('DRAFT'),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('knowledge_facts_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'knowledge_facts_workspace_source_fk', columns: [table.workspaceId, table.sourceId], foreignColumns: [knowledgeSources.workspaceId, knowledgeSources.id] }),
  index('knowledge_facts_workspace_status_idx').on(table.workspaceId, table.status),
  check('knowledge_facts_valid_window', sql`${table.validUntil} is null or ${table.validFrom} is null or ${table.validUntil} > ${table.validFrom}`),
  check('knowledge_facts_version_positive', sql`${table.version} > 0`),
])

export const replyPolicies = pgTable('reply_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  mode: replyPolicyModeEnum('mode').notNull().default('APPROVAL_FIRST'),
  allowedIntents: replyIntentEnum('allowed_intents').array().notNull().default(sql`ARRAY[]::reply_intent[]`),
  confidenceThreshold: doublePrecision('confidence_threshold').notNull().default(1),
  exclusions: jsonb('exclusions').notNull().default({}),
  limits: jsonb('limits').notNull().default({}),
  linkAllowlist: text('link_allowlist').array().notNull().default(sql`ARRAY[]::text[]`),
  isPublicReplyEnabled: boolean('is_public_reply_enabled').notNull().default(true),
  isPrivateReplyEnabled: boolean('is_private_reply_enabled').notNull().default(false),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('reply_policies_workspace_unique').on(table.workspaceId),
  check('reply_policies_confidence_range', sql`${table.confidenceThreshold} >= 0 and ${table.confidenceThreshold} <= 1`),
  check('reply_policies_version_positive', sql`${table.version} > 0`),
])

export const replyDrafts = pgTable('reply_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  commentId: uuid('comment_id').notNull().references(() => comments.id, { onDelete: 'cascade' }),
  modelVersion: text('model_version').notNull(),
  promptVersion: text('prompt_version').notNull(),
  policyVersion: integer('policy_version').notNull(),
  publicText: text('public_text'),
  privateText: text('private_text'),
  intent: replyIntentEnum('intent').notNull(),
  confidence: doublePrecision('confidence').notNull(),
  risk: riskLevelEnum('risk').notNull(),
  citedFactVersions: jsonb('cited_fact_versions').notNull().default([]),
  reasonCodes: text('reason_codes').array().notNull().default(sql`ARRAY[]::text[]`),
  validationResult: jsonb('validation_result').notNull().default({}),
  status: replyDraftStatusEnum('status').notNull().default('PENDING_REVIEW'),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('reply_drafts_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'reply_drafts_workspace_comment_fk', columns: [table.workspaceId, table.commentId], foreignColumns: [comments.workspaceId, comments.id] }),
  index('reply_drafts_workspace_comment_idx').on(table.workspaceId, table.commentId),
  check('reply_drafts_confidence_range', sql`${table.confidence} >= 0 and ${table.confidence} <= 1`),
  check('reply_drafts_policy_version_positive', sql`${table.policyVersion} > 0`),
  check('reply_drafts_version_positive', sql`${table.version} > 0`),
])

export const replyActions = pgTable('reply_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  draftId: uuid('draft_id').references(() => replyDrafts.id, { onDelete: 'restrict' }),
  commentId: uuid('comment_id').references(() => comments.id, { onDelete: 'restrict' }),
  inquiryId: uuid('inquiry_id'),
  type: replyActionTypeEnum('type').notNull(),
  finalText: text('final_text').notNull(),
  actorClerkUserId: text('actor_clerk_user_id'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  idempotencyKey: text('idempotency_key').notNull(),
  providerReplyId: text('provider_reply_id'),
  state: deliveryStateEnum('state').notNull().default('PENDING'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  lastErrorCode: text('last_error_code'),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, (table) => [
  unique('reply_actions_workspace_idempotency_unique').on(table.workspaceId, table.idempotencyKey),
  unique('reply_actions_workspace_id_unique').on(table.workspaceId, table.id),
  unique('reply_actions_provider_reply_unique').on(table.providerReplyId),
  unique('reply_actions_inquiry_type_unique').on(table.inquiryId, table.type),
  foreignKey({ name: 'reply_actions_workspace_inquiry_fk', columns: [table.workspaceId, table.inquiryId], foreignColumns: [salesInquiries.workspaceId, salesInquiries.id] }).onDelete('cascade'),
  check('reply_actions_one_origin', sql`(inquiry_id is null and comment_id is not null and draft_id is not null) or (inquiry_id is not null and comment_id is null and draft_id is null)`),
  foreignKey({ name: 'reply_actions_workspace_draft_fk', columns: [table.workspaceId, table.draftId], foreignColumns: [replyDrafts.workspaceId, replyDrafts.id] }),
  foreignKey({ name: 'reply_actions_workspace_comment_fk', columns: [table.workspaceId, table.commentId], foreignColumns: [comments.workspaceId, comments.id] }),
  index('reply_actions_workspace_state_idx').on(table.workspaceId, table.state),
  check('reply_actions_attempts_nonnegative', sql`${table.attempts} >= 0`),
  check('reply_actions_version_positive', sql`${table.version} > 0`),
])

export const auditEvents = pgTable('audit_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  actorClerkUserId: text('actor_clerk_user_id'),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  beforeMetadata: jsonb('before_metadata'),
  afterMetadata: jsonb('after_metadata'),
  correlationId: text('correlation_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('audit_events_workspace_created_idx').on(table.workspaceId, table.createdAt),
  index('audit_events_correlation_idx').on(table.correlationId),
])

export const dailyMetrics = pgTable('daily_metrics', {
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  day: date('day', { mode: 'string' }).notNull(),
  receivedCount: integer('received_count').notNull().default(0),
  draftedCount: integer('drafted_count').notNull().default(0),
  approvedCount: integer('approved_count').notNull().default(0),
  automatedCount: integer('automated_count').notNull().default(0),
  escalatedCount: integer('escalated_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  medianFirstResponseMs: integer('median_first_response_ms'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ name: 'daily_metrics_pk', columns: [table.workspaceId, table.connectionId, table.day] }),
  foreignKey({ name: 'daily_metrics_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }),
  check('daily_metrics_counts_nonnegative', sql`${table.receivedCount} >= 0 and ${table.draftedCount} >= 0 and ${table.approvedCount} >= 0 and ${table.automatedCount} >= 0 and ${table.escalatedCount} >= 0 and ${table.failedCount} >= 0`),
])

export const businessProfiles = pgTable('business_profiles', {
  workspaceId: uuid('workspace_id').primaryKey().references(() => workspaces.id, { onDelete: 'cascade' }),
  language: text('language').notNull().default('match'),
  tone: text('tone').notNull().default('Warm and concise'),
  preferences: text('preferences').notNull().default(''),
  handoff: text('handoff').notNull().default(''),
  approvalRequired: boolean('approval_required').notNull().default(true),
  ...timestamps,
})

export const automations = pgTable('automations', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => channelConnections.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  channel: text('channel').notNull().default('INSTAGRAM'),
  status: text('status').notNull().default('DRAFT'),
  triggerType: text('trigger_type').notNull(),
  triggerConfig: jsonb('trigger_config').notNull().default({}),
  draftConfig: jsonb('draft_config').notNull(),
  publishedConfig: jsonb('published_config'),
  publishedVersion: integer('published_version').notNull().default(0),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  ...timestamps,
}, table => [
  unique('automations_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'automations_workspace_connection_fk', columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id] }).onDelete('cascade'),
  index('automations_workspace_status_idx').on(table.workspaceId, table.status, table.updatedAt),
  index('automations_active_trigger_idx').on(table.connectionId, table.status, table.triggerType),
  check('automations_status_check', sql`${table.status} in ('DRAFT','PUBLISHED','PAUSED')`),
  check('automations_channel_check', sql`${table.channel} = 'INSTAGRAM'`),
  check('automations_version_positive', sql`${table.version} > 0 and ${table.publishedVersion} >= 0`),
])

export const websiteConnections = pgTable('website_connections', {
  workspaceId: uuid('workspace_id').primaryKey().references(() => workspaces.id, { onDelete: 'cascade' }),
  scanId: uuid('scan_id').notNull().defaultRandom(),
  url: text('url').notNull(),
  stage: text('stage').notNull(),
  pages: integer('pages').notNull().default(0),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  error: text('error'),
  snapshot: jsonb('snapshot'),
  approved: jsonb('approved'),
}, table => [
  check('website_stage', sql`${table.stage} in ('checking','reading','analyzing','saving','review','connected','failed')`),
])

export const catalogProducts = pgTable('catalog_products', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  sku: text('sku').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  facts: jsonb('facts').notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  version: integer('version').notNull().default(1),
  ...timestamps,
}, table => [
  unique('catalog_workspace_id').on(table.workspaceId, table.id),
  unique('catalog_workspace_sku').on(table.workspaceId, table.sku),
  index('catalog_workspace_updated').on(table.workspaceId, table.updatedAt),
])

export const mediaProducts = pgTable('media_products', {
  workspaceId: uuid('workspace_id').notNull(),
  mediaId: uuid('media_id').notNull(),
  accountId: text('account_id').notNull(),
  productId: uuid('product_id').notNull(),
  confirmedBy: text('confirmed_by').notNull(),
  createdAt: timestamps.createdAt,
}, table => [
  primaryKey({ columns: [table.mediaId, table.productId] }),
  foreignKey({ columns: [table.workspaceId, table.mediaId], foreignColumns: [mediaItems.workspaceId, mediaItems.id], name: 'media_products_media_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.workspaceId, table.productId], foreignColumns: [catalogProducts.workspaceId, catalogProducts.id], name: 'media_products_catalog_fk' }).onDelete('cascade'),
])

export const salesConversations = pgTable('sales_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  connectionId: uuid('connection_id').notNull(),
  accountId: text('account_id').notNull(),
  contactId: uuid('contact_id').notNull(),
  productId: uuid('product_id'),
  variant: jsonb('variant'),
  state: text('state').notNull().default('AI_HANDLING'),
  paused: boolean('paused').notNull().default(false),
  lastInboundAt: timestamp('last_inbound_at', { withTimezone: true }).notNull(),
  ...timestamps,
}, table => [
  unique('sales_conversations_workspace_id').on(table.workspaceId, table.id),
  unique('sales_conversations_customer').on(table.connectionId, table.accountId, table.contactId),
  foreignKey({ columns: [table.workspaceId, table.connectionId], foreignColumns: [channelConnections.workspaceId, channelConnections.id], name: 'sales_conversations_connection_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.workspaceId, table.contactId], foreignColumns: [contacts.workspaceId, contacts.id], name: 'sales_conversations_contact_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.workspaceId, table.productId], foreignColumns: [catalogProducts.workspaceId, catalogProducts.id], name: 'sales_conversations_product_fk' }),
  index('sales_conversations_inbox').on(table.workspaceId, table.lastInboundAt),
])

export const automationExecutions = pgTable('automation_executions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  automationId: uuid('automation_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  publishedVersion: integer('published_version').notNull(),
  currentStepId: text('current_step_id').notNull(),
  status: text('status').notNull().default('RUNNING'),
  errorCode: text('error_code'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  unique('automation_executions_workspace_id_unique').on(table.workspaceId, table.id),
  foreignKey({ name: 'automation_executions_automation_fk', columns: [table.workspaceId, table.automationId], foreignColumns: [automations.workspaceId, automations.id] }).onDelete('cascade'),
  foreignKey({ name: 'automation_executions_conversation_fk', columns: [table.workspaceId, table.conversationId], foreignColumns: [salesConversations.workspaceId, salesConversations.id] }).onDelete('cascade'),
  index('automation_executions_active_idx').on(table.workspaceId, table.conversationId, table.status),
  check('automation_executions_status_check', sql`${table.status} in ('RUNNING','WAITING','COMPLETED','FAILED','HANDED_OFF')`),
  check('automation_executions_version_positive', sql`${table.publishedVersion} > 0`),
])

export const salesInquiries = pgTable('sales_inquiries', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  conversationId: uuid('conversation_id').notNull(),
  receiptId: uuid('receipt_id').notNull(),
  kind: text('kind').notNull(),
  providerId: text('provider_id').notNull(),
  mediaId: text('media_id'),
  body: text('body').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  state: text('state').notNull().default('QUEUED'),
  decision: jsonb('decision'),
  aiCalls: integer('ai_calls').notNull().default(0),
  aiTokens: integer('ai_tokens').notNull().default(0),
  ...timestamps,
}, table => [
  unique('sales_inquiries_workspace_id').on(table.workspaceId, table.id),
  unique('sales_inquiries_receipt_unique').on(table.receiptId),
  foreignKey({ columns: [table.workspaceId, table.conversationId], foreignColumns: [salesConversations.workspaceId, salesConversations.id], name: 'sales_inquiries_conversation_fk' }).onDelete('cascade'),
  foreignKey({ columns: [table.workspaceId, table.receiptId], foreignColumns: [webhookReceipts.workspaceId, webhookReceipts.id], name: 'sales_inquiries_receipt_fk' }),
  check('sales_inquiries_kind', sql`kind in ('COMMENT','DM','HUMAN')`),
  index('sales_inquiries_queue').on(table.state, table.createdAt),
  index('sales_inquiries_history').on(table.workspaceId, table.conversationId, table.occurredAt),
])

export const salesTrackedLinks = pgTable('sales_tracked_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull(),
  actionId: uuid('action_id').notNull(),
  destination: text('destination').notNull(),
}, table => [
  unique('sales_tracked_links_action_destination').on(table.workspaceId, table.actionId, table.destination),
  foreignKey({ name: 'sales_tracked_links_action_fk', columns: [table.workspaceId, table.actionId], foreignColumns: [replyActions.workspaceId, replyActions.id] }).onDelete('cascade'),
])

export const salesLinkOpens = pgTable('sales_link_opens', {
  id: uuid('id').primaryKey().defaultRandom(),
  linkId: uuid('link_id').notNull().references(() => salesTrackedLinks.id, { onDelete: 'cascade' }),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('sales_link_opens_link_time_idx').on(table.linkId, table.openedAt)])
