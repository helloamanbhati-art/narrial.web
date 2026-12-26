CREATE TABLE "sales_link_opens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_tracked_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"action_id" uuid NOT NULL,
	"destination" text NOT NULL,
	CONSTRAINT "sales_tracked_links_action_destination" UNIQUE("workspace_id","action_id","destination")
);
--> statement-breakpoint
ALTER TABLE "sales_link_opens" ADD CONSTRAINT "sales_link_opens_link_id_sales_tracked_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."sales_tracked_links"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_tracked_links" ADD CONSTRAINT "sales_tracked_links_action_fk" FOREIGN KEY ("workspace_id","action_id") REFERENCES "public"."reply_actions"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sales_link_opens_link_time_idx" ON "sales_link_opens" USING btree ("link_id","opened_at");