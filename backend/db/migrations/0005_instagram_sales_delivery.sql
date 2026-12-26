ALTER TYPE "public"."reply_action_type" ADD VALUE 'DM_REPLY';--> statement-breakpoint
ALTER TABLE "sales_inquiries" DROP CONSTRAINT "sales_inquiries_kind";--> statement-breakpoint
ALTER TABLE "media_products" ADD COLUMN "account_id" text;--> statement-breakpoint
UPDATE "media_products" AS mp SET "account_id" = c."external_account_id"
FROM "media_items" AS m JOIN "channel_connections" AS c
  ON (c."workspace_id", c."id") = (m."workspace_id", m."connection_id")
WHERE (mp."workspace_id", mp."media_id") = (m."workspace_id", m."id");--> statement-breakpoint
ALTER TABLE "media_products" ALTER COLUMN "account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_inquiries" ADD CONSTRAINT "sales_inquiries_kind" CHECK (kind in ('COMMENT','DM','HUMAN'));
