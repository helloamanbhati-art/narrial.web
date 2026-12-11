CREATE TABLE "instagram_oauth_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"clerk_user_id" text NOT NULL,
	"state_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instagram_oauth_transactions_state_hash_unique" UNIQUE("state_hash"),
	CONSTRAINT "instagram_oauth_transactions_state_hash_length" CHECK (length("instagram_oauth_transactions"."state_hash") = 64)
);
--> statement-breakpoint
ALTER TABLE "instagram_oauth_transactions" ADD CONSTRAINT "instagram_oauth_transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "instagram_oauth_transactions_workspace_idx" ON "instagram_oauth_transactions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "instagram_oauth_transactions_expires_idx" ON "instagram_oauth_transactions" USING btree ("expires_at");