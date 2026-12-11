CREATE TABLE "instagram_connection_credentials" (
	"connection_id" uuid PRIMARY KEY NOT NULL,
	"encrypted_access_token" text NOT NULL,
	"initialization_vector" text NOT NULL,
	"authentication_tag" text NOT NULL,
	"encryption_key_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instagram_connection_credentials_key_version_positive" CHECK ("instagram_connection_credentials"."encryption_key_version" > 0)
);
--> statement-breakpoint
ALTER TABLE "channel_connections" ADD COLUMN "account_username" text;--> statement-breakpoint
ALTER TABLE "instagram_connection_credentials" ADD CONSTRAINT "instagram_connection_credentials_connection_id_channel_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "channel_connections" ADD CONSTRAINT "channel_connections_workspace_provider_unique" UNIQUE("workspace_id","provider");