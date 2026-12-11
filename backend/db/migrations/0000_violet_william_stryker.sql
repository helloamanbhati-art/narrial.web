CREATE TYPE "public"."comment_processing_state" AS ENUM('RECEIVED', 'NORMALIZED', 'CLASSIFIED', 'DRAFTED', 'REVIEW_REQUIRED', 'DELIVERY_QUEUED', 'DELIVERED', 'IGNORED', 'REJECTED', 'FAILED', 'CANCELLED', 'STALE');--> statement-breakpoint
CREATE TYPE "public"."connection_state" AS ENUM('PENDING', 'ACTIVE', 'DEGRADED', 'REAUTH_REQUIRED', 'DISCONNECTED');--> statement-breakpoint
CREATE TYPE "public"."delivery_state" AS ENUM('PENDING', 'CLAIMED', 'SENT', 'RETRYABLE_FAILURE', 'PERMANENT_FAILURE', 'UNKNOWN', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."knowledge_source_type" AS ENUM('FAQ', 'POLICY', 'BUSINESS', 'PRODUCT', 'LINK', 'TONE');--> statement-breakpoint
CREATE TYPE "public"."knowledge_status" AS ENUM('DRAFT', 'APPROVED', 'STALE', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."provider" AS ENUM('INSTAGRAM');--> statement-breakpoint
CREATE TYPE "public"."reply_action_type" AS ENUM('PUBLIC_REPLY', 'PRIVATE_REPLY');--> statement-breakpoint
CREATE TYPE "public"."reply_draft_status" AS ENUM('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED');--> statement-breakpoint
CREATE TYPE "public"."reply_intent" AS ENUM('PRICE', 'STORE_LOCATION', 'DELIVERY_TIME', 'CASH_ON_DELIVERY', 'PRODUCT_LINK', 'COLOUR_AVAILABILITY', 'SIZE_AVAILABILITY', 'GENERIC_INTEREST', 'COMPLAINT', 'ABUSE_OR_SPAM', 'UNKNOWN');--> statement-breakpoint
CREATE TYPE "public"."reply_policy_mode" AS ENUM('APPROVAL_FIRST', 'AUTO_REPLY');--> statement-breakpoint
CREATE TYPE "public"."risk_level" AS ENUM('LOW', 'MEDIUM', 'HIGH');--> statement-breakpoint
CREATE TYPE "public"."thread_state" AS ENUM('OPEN', 'RESOLVED');--> statement-breakpoint
CREATE TYPE "public"."webhook_processing_state" AS ENUM('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."workspace_role" AS ENUM('OWNER', 'OPERATOR', 'VIEWER');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_clerk_user_id" text,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"before_metadata" jsonb,
	"after_metadata" jsonb,
	"correlation_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"external_account_id" text NOT NULL,
	"state" "connection_state" DEFAULT 'PENDING' NOT NULL,
	"encrypted_token_reference" text,
	"granted_scopes" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"expires_at" timestamp with time zone,
	"last_health_checked_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "channel_connections_provider_account_unique" UNIQUE("provider","external_account_id"),
	CONSTRAINT "channel_connections_version_positive" CHECK ("channel_connections"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "comment_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"root_external_comment_id" text NOT NULL,
	"state" "thread_state" DEFAULT 'OPEN' NOT NULL,
	"assigned_clerk_user_id" text,
	"is_automation_paused" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comment_threads_connection_root_unique" UNIQUE("connection_id","root_external_comment_id")
);
--> statement-breakpoint
CREATE TABLE "comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"thread_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"receipt_id" uuid,
	"provider" "provider" NOT NULL,
	"external_comment_id" text NOT NULL,
	"parent_external_comment_id" text,
	"text" text NOT NULL,
	"state" "comment_processing_state" DEFAULT 'RECEIVED' NOT NULL,
	"provider_created_at" timestamp with time zone NOT NULL,
	"provider_updated_at" timestamp with time zone NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comments_provider_external_comment_unique" UNIQUE("provider","external_comment_id"),
	CONSTRAINT "comments_version_positive" CHECK ("comments"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"external_user_id" text NOT NULL,
	"username_snapshot" text,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contacts_connection_external_user_unique" UNIQUE("connection_id","external_user_id")
);
--> statement-breakpoint
CREATE TABLE "daily_metrics" (
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"day" date NOT NULL,
	"received_count" integer DEFAULT 0 NOT NULL,
	"drafted_count" integer DEFAULT 0 NOT NULL,
	"approved_count" integer DEFAULT 0 NOT NULL,
	"automated_count" integer DEFAULT 0 NOT NULL,
	"escalated_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"median_first_response_ms" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_metrics_pk" PRIMARY KEY("workspace_id","connection_id","day"),
	CONSTRAINT "daily_metrics_counts_nonnegative" CHECK ("daily_metrics"."received_count" >= 0 and "daily_metrics"."drafted_count" >= 0 and "daily_metrics"."approved_count" >= 0 and "daily_metrics"."automated_count" >= 0 and "daily_metrics"."escalated_count" >= 0 and "daily_metrics"."failed_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "knowledge_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"predicate" text NOT NULL,
	"value" text NOT NULL,
	"link" text,
	"searchable_text" text NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"status" "knowledge_status" DEFAULT 'DRAFT' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_facts_valid_window" CHECK ("knowledge_facts"."valid_until" is null or "knowledge_facts"."valid_from" is null or "knowledge_facts"."valid_until" > "knowledge_facts"."valid_from"),
	CONSTRAINT "knowledge_facts_version_positive" CHECK ("knowledge_facts"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "knowledge_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"type" "knowledge_source_type" NOT NULL,
	"title" text NOT NULL,
	"status" "knowledge_status" DEFAULT 'DRAFT' NOT NULL,
	"owner_clerk_user_id" text NOT NULL,
	"freshness_checked_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "knowledge_sources_version_positive" CHECK ("knowledge_sources"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "media_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"external_media_id" text NOT NULL,
	"media_type" text NOT NULL,
	"permalink" text,
	"caption_excerpt" text,
	"published_at" timestamp with time zone,
	"is_automation_paused" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_items_connection_external_unique" UNIQUE("connection_id","external_media_id")
);
--> statement-breakpoint
CREATE TABLE "reply_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"draft_id" uuid NOT NULL,
	"comment_id" uuid NOT NULL,
	"type" "reply_action_type" NOT NULL,
	"final_text" text NOT NULL,
	"actor_clerk_user_id" text,
	"approved_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"provider_reply_id" text,
	"state" "delivery_state" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"last_error_code" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reply_actions_workspace_idempotency_unique" UNIQUE("workspace_id","idempotency_key"),
	CONSTRAINT "reply_actions_provider_reply_unique" UNIQUE("provider_reply_id"),
	CONSTRAINT "reply_actions_attempts_nonnegative" CHECK ("reply_actions"."attempts" >= 0),
	CONSTRAINT "reply_actions_version_positive" CHECK ("reply_actions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "reply_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"comment_id" uuid NOT NULL,
	"model_version" text NOT NULL,
	"prompt_version" text NOT NULL,
	"policy_version" integer NOT NULL,
	"public_text" text,
	"private_text" text,
	"intent" "reply_intent" NOT NULL,
	"confidence" double precision NOT NULL,
	"risk" "risk_level" NOT NULL,
	"cited_fact_versions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reason_codes" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"validation_result" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "reply_draft_status" DEFAULT 'PENDING_REVIEW' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reply_drafts_confidence_range" CHECK ("reply_drafts"."confidence" >= 0 and "reply_drafts"."confidence" <= 1),
	CONSTRAINT "reply_drafts_policy_version_positive" CHECK ("reply_drafts"."policy_version" > 0),
	CONSTRAINT "reply_drafts_version_positive" CHECK ("reply_drafts"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "reply_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"mode" "reply_policy_mode" DEFAULT 'APPROVAL_FIRST' NOT NULL,
	"allowed_intents" "reply_intent"[] DEFAULT ARRAY[]::reply_intent[] NOT NULL,
	"confidence_threshold" double precision DEFAULT 1 NOT NULL,
	"exclusions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"link_allowlist" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"is_public_reply_enabled" boolean DEFAULT true NOT NULL,
	"is_private_reply_enabled" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reply_policies_workspace_unique" UNIQUE("workspace_id"),
	CONSTRAINT "reply_policies_confidence_range" CHECK ("reply_policies"."confidence_threshold" >= 0 and "reply_policies"."confidence_threshold" <= 1),
	CONSTRAINT "reply_policies_version_positive" CHECK ("reply_policies"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "webhook_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"provider" "provider" NOT NULL,
	"deduplication_key" text NOT NULL,
	"external_event_id" text,
	"signature_valid" boolean NOT NULL,
	"processing_state" "webhook_processing_state" DEFAULT 'RECEIVED' NOT NULL,
	"encrypted_body" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "webhook_receipts_provider_deduplication_unique" UNIQUE("provider","deduplication_key")
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"workspace_id" uuid NOT NULL,
	"clerk_user_id" text NOT NULL,
	"role" "workspace_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspace_members_pk" PRIMARY KEY("workspace_id","clerk_user_id")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"owner_clerk_user_id" text NOT NULL,
	"is_automation_enabled" boolean DEFAULT false NOT NULL,
	"retention_days" integer DEFAULT 90 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_name_nonempty" CHECK (length(btrim("workspaces"."name")) > 0),
	CONSTRAINT "workspaces_retention_days_positive" CHECK ("workspaces"."retention_days" > 0),
	CONSTRAINT "workspaces_version_positive" CHECK ("workspaces"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_connections" ADD CONSTRAINT "channel_connections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_threads" ADD CONSTRAINT "comment_threads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_threads" ADD CONSTRAINT "comment_threads_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_threads" ADD CONSTRAINT "comment_threads_media_id_media_items_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comment_threads" ADD CONSTRAINT "comment_threads_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_thread_id_comment_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."comment_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_receipt_id_webhook_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."webhook_receipts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_facts" ADD CONSTRAINT "knowledge_facts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_facts" ADD CONSTRAINT "knowledge_facts_source_id_knowledge_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_sources" ADD CONSTRAINT "knowledge_sources_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_draft_id_reply_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."reply_drafts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_drafts" ADD CONSTRAINT "reply_drafts_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_policies" ADD CONSTRAINT "reply_policies_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webhook_receipts" ADD CONSTRAINT "webhook_receipts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_workspace_created_idx" ON "audit_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_events_correlation_idx" ON "audit_events" USING btree ("correlation_id");--> statement-breakpoint
CREATE INDEX "channel_connections_workspace_idx" ON "channel_connections" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "comment_threads_workspace_state_idx" ON "comment_threads" USING btree ("workspace_id","state");--> statement-breakpoint
CREATE INDEX "comments_workspace_thread_idx" ON "comments" USING btree ("workspace_id","thread_id");--> statement-breakpoint
CREATE INDEX "contacts_workspace_idx" ON "contacts" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "knowledge_facts_workspace_status_idx" ON "knowledge_facts" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "knowledge_sources_workspace_status_idx" ON "knowledge_sources" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "media_items_workspace_idx" ON "media_items" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "reply_actions_workspace_state_idx" ON "reply_actions" USING btree ("workspace_id","state");--> statement-breakpoint
CREATE INDEX "reply_drafts_workspace_comment_idx" ON "reply_drafts" USING btree ("workspace_id","comment_id");--> statement-breakpoint
CREATE INDEX "webhook_receipts_workspace_received_idx" ON "webhook_receipts" USING btree ("workspace_id","received_at");--> statement-breakpoint
CREATE INDEX "workspace_members_user_idx" ON "workspace_members" USING btree ("clerk_user_id");