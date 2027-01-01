CREATE TABLE "website_connections" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"scan_id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"stage" text NOT NULL,
	"pages" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"error" text,
	"snapshot" jsonb,
	"approved" jsonb,
	CONSTRAINT "website_stage" CHECK ("website_connections"."stage" in ('checking','reading','analyzing','saving','review','connected','failed'))
);
--> statement-breakpoint
ALTER TABLE "website_connections" ADD CONSTRAINT "website_connections_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;