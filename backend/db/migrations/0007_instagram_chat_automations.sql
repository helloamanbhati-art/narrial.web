CREATE TABLE "automation_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"automation_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"published_version" integer NOT NULL,
	"current_step_id" text NOT NULL,
	"status" text DEFAULT 'RUNNING' NOT NULL,
	"error_code" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "automation_executions_workspace_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "automation_executions_status_check" CHECK ("automation_executions"."status" in ('RUNNING','WAITING','COMPLETED','FAILED','HANDED_OFF')),
	CONSTRAINT "automation_executions_version_positive" CHECK ("automation_executions"."published_version" > 0)
);
--> statement-breakpoint
CREATE TABLE "automations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"name" text NOT NULL,
	"channel" text DEFAULT 'INSTAGRAM' NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"trigger_type" text NOT NULL,
	"trigger_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"draft_config" jsonb NOT NULL,
	"published_config" jsonb,
	"published_version" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "automations_workspace_id_unique" UNIQUE("workspace_id","id"),
	CONSTRAINT "automations_status_check" CHECK ("automations"."status" in ('DRAFT','PUBLISHED','PAUSED')),
	CONSTRAINT "automations_channel_check" CHECK ("automations"."channel" = 'INSTAGRAM'),
	CONSTRAINT "automations_version_positive" CHECK ("automations"."version" > 0 and "automations"."published_version" >= 0)
);
--> statement-breakpoint
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_automation_fk" FOREIGN KEY ("workspace_id","automation_id") REFERENCES "public"."automations"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_conversation_fk" FOREIGN KEY ("workspace_id","conversation_id") REFERENCES "public"."sales_conversations"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_workspace_connection_fk" FOREIGN KEY ("workspace_id","connection_id") REFERENCES "public"."channel_connections"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "automation_executions_active_idx" ON "automation_executions" USING btree ("workspace_id","conversation_id","status");--> statement-breakpoint
CREATE INDEX "automations_workspace_status_idx" ON "automations" USING btree ("workspace_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "automations_active_trigger_idx" ON "automations" USING btree ("connection_id","status","trigger_type");