CREATE TABLE "business_profiles" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"language" text DEFAULT 'match' NOT NULL,
	"tone" text DEFAULT 'Warm and concise' NOT NULL,
	"preferences" text DEFAULT '' NOT NULL,
	"handoff" text DEFAULT '' NOT NULL,
	"approval_required" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"facts" jsonb NOT NULL,
	"verified_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_workspace_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "catalog_workspace_sku" UNIQUE("workspace_id","sku")
);
--> statement-breakpoint
CREATE TABLE "media_products" (
	"workspace_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"confirmed_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_products_media_id_product_id_pk" PRIMARY KEY("media_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "sales_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"contact_id" uuid NOT NULL,
	"product_id" uuid,
	"variant" jsonb,
	"state" text DEFAULT 'AI_HANDLING' NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"last_inbound_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_conversations_workspace_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "sales_conversations_customer" UNIQUE("connection_id","account_id","contact_id")
);
--> statement-breakpoint
CREATE TABLE "sales_inquiries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"receipt_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"provider_id" text NOT NULL,
	"media_id" text,
	"body" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"state" text DEFAULT 'QUEUED' NOT NULL,
	"decision" jsonb,
	"ai_calls" integer DEFAULT 0 NOT NULL,
	"ai_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_inquiries_workspace_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "sales_inquiries_receipt_unique" UNIQUE("receipt_id"),
	CONSTRAINT "sales_inquiries_kind" CHECK (kind in ('COMMENT','DM'))
);
--> statement-breakpoint
ALTER TABLE "reply_actions" ALTER COLUMN "draft_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "reply_actions" ALTER COLUMN "comment_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "reply_actions" ADD COLUMN "inquiry_id" uuid;--> statement-breakpoint
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_products" ADD CONSTRAINT "catalog_products_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_products" ADD CONSTRAINT "media_products_media_fk" FOREIGN KEY ("workspace_id","media_id") REFERENCES "public"."media_items"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_products" ADD CONSTRAINT "media_products_catalog_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."catalog_products"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_conversations" ADD CONSTRAINT "sales_conversations_connection_fk" FOREIGN KEY ("workspace_id","connection_id") REFERENCES "public"."channel_connections"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_conversations" ADD CONSTRAINT "sales_conversations_contact_fk" FOREIGN KEY ("workspace_id","contact_id") REFERENCES "public"."contacts"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_conversations" ADD CONSTRAINT "sales_conversations_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."catalog_products"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_inquiries" ADD CONSTRAINT "sales_inquiries_conversation_fk" FOREIGN KEY ("workspace_id","conversation_id") REFERENCES "public"."sales_conversations"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_inquiries" ADD CONSTRAINT "sales_inquiries_receipt_fk" FOREIGN KEY ("workspace_id","receipt_id") REFERENCES "public"."webhook_receipts"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_workspace_updated" ON "catalog_products" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "sales_conversations_inbox" ON "sales_conversations" USING btree ("workspace_id","last_inbound_at");--> statement-breakpoint
CREATE INDEX "sales_inquiries_queue" ON "sales_inquiries" USING btree ("state","created_at");--> statement-breakpoint
CREATE INDEX "sales_inquiries_history" ON "sales_inquiries" USING btree ("workspace_id","conversation_id","occurred_at");--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_workspace_inquiry_fk" FOREIGN KEY ("workspace_id","inquiry_id") REFERENCES "public"."sales_inquiries"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_inquiry_unique" UNIQUE("inquiry_id");--> statement-breakpoint
ALTER TABLE "reply_actions" ADD CONSTRAINT "reply_actions_one_origin" CHECK ((inquiry_id is null and comment_id is not null and draft_id is not null) or (inquiry_id is not null and comment_id is null and draft_id is null));