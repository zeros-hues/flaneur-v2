-- Phase 2 Backend Intelligence: Two-Tier Attention ("Stamped Trail" vs. "Dormant Substratum") & Bulk Import Tracking
-- 1. Add attention_tier ('stamped' | 'dormant') and promoted_at to public.object_ref with partial indexes.
-- 2. Add public.import_batch for idempotent, resumable bulk archive import tracking.
-- Preserves all 0007/0008/0011/0012/0013 SQL integrity triggers unchanged.

ALTER TABLE "object_ref" ADD COLUMN "attention_tier" text DEFAULT 'stamped' NOT NULL;--> statement-breakpoint
ALTER TABLE "object_ref" ADD COLUMN "promoted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "object_ref" ADD CONSTRAINT "object_ref_attention_tier" CHECK ("object_ref"."attention_tier" in ('stamped','dormant'));--> statement-breakpoint

CREATE INDEX "object_ref_stamped_kind_idx" ON "object_ref" USING btree ("kind","id") WHERE "archived_at" IS NULL AND "attention_tier" = 'stamped';--> statement-breakpoint
CREATE INDEX "object_ref_tier_kind_idx" ON "object_ref" USING btree ("attention_tier","kind","id") WHERE "archived_at" IS NULL;--> statement-breakpoint

CREATE TABLE "import_batch" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_kind" text NOT NULL,
	"source_hash" text NOT NULL,
	"file_name" text,
	"status" text NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"inserted_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"last_cursor" integer DEFAULT 0 NOT NULL,
	"error_summary" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "import_batch_source_kind" CHECK ("import_batch"."source_kind" in ('linkedin_connections_csv','linkedin_saved_posts_json')),
	CONSTRAINT "import_batch_status" CHECK ("import_batch"."status" in ('running','completed','partial','failed')),
	CONSTRAINT "import_batch_source_hash" CHECK ("import_batch"."source_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "import_batch_counts" CHECK ("import_batch"."total_rows" >= 0 and "import_batch"."inserted_count" >= 0 and "import_batch"."skipped_count" >= 0 and "import_batch"."error_count" >= 0 and "import_batch"."last_cursor" >= 0)
);--> statement-breakpoint

CREATE INDEX "import_batch_source_hash_idx" ON "import_batch" USING btree ("source_kind","source_hash","started_at");
