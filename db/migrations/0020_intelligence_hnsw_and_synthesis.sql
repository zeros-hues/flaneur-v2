-- Phase 1 Backend Intelligence:
-- 1. Upgrade vector indexes from IVFFlat (lists=100) to HNSW (vector_cosine_ops, m=16, ef_construction=64).
-- 2. Allow nullable snapshot_id on object-level enrich/index processing_job rows (parse jobs still require snapshot_id).
-- 3. Add public.capture_specimen for validated Le Billet specimen images extracted from captured HTML.
-- Preserves all 0007/0008/0011/0012/0013 SQL integrity triggers unchanged.

DROP INDEX IF EXISTS "person_about_embedding_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "person_profile_embedding_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "artifact_item_embedding_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "concept_embedding_idx";--> statement-breakpoint

CREATE INDEX "person_about_embedding_idx" ON "person" USING hnsw ("about_embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);--> statement-breakpoint
CREATE INDEX "person_profile_embedding_idx" ON "person" USING hnsw ("profile_embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);--> statement-breakpoint
CREATE INDEX "artifact_item_embedding_idx" ON "artifact" USING hnsw ("item_embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);--> statement-breakpoint
CREATE INDEX "concept_embedding_idx" ON "concept" USING hnsw ("embedding" vector_cosine_ops) WITH (m = 16, ef_construction = 64);--> statement-breakpoint

ALTER TABLE "processing_job" ALTER COLUMN "snapshot_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "processing_job" DROP CONSTRAINT "processing_job_scope";--> statement-breakpoint
ALTER TABLE "processing_job" ADD CONSTRAINT "processing_job_scope" CHECK (
  ("processing_job"."kind" = 'parse' and "processing_job"."snapshot_id" is not null and "processing_job"."scope_key" = 'parse:snapshot:' || "processing_job"."snapshot_id"::text)
  or ("processing_job"."kind" in ('enrich','index') and "processing_job"."target_id" is not null and "processing_job"."scope_key" = "processing_job"."kind" || ':object:' || "processing_job"."target_id"::text)
);--> statement-breakpoint

CREATE TABLE "capture_specimen" (
	"snapshot_id" uuid PRIMARY KEY NOT NULL,
	"artifact_id" uuid,
	"person_id" uuid,
	"kind" text NOT NULL,
	"mime" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"byte_length" integer NOT NULL,
	"byte_hash" text NOT NULL,
	"bytes" bytea NOT NULL,
	"extracted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "capture_specimen_kind" CHECK ("capture_specimen"."kind" in ('artifact','person')),
	CONSTRAINT "capture_specimen_mime" CHECK ("capture_specimen"."mime" in ('image/webp','image/jpeg','image/png')),
	CONSTRAINT "capture_specimen_dimensions" CHECK ("capture_specimen"."width" > 0 and "capture_specimen"."width" <= 4096 and "capture_specimen"."height" > 0 and "capture_specimen"."height" <= 4096),
	CONSTRAINT "capture_specimen_byte_length" CHECK ("capture_specimen"."byte_length" > 0 and "capture_specimen"."byte_length" <= 250000),
	CONSTRAINT "capture_specimen_byte_hash" CHECK ("capture_specimen"."byte_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "capture_specimen_bytes_integrity" CHECK (octet_length("capture_specimen"."bytes") = "capture_specimen"."byte_length" and encode(sha256("capture_specimen"."bytes"), 'hex') = "capture_specimen"."byte_hash")
);--> statement-breakpoint

ALTER TABLE "capture_specimen" ADD CONSTRAINT "capture_specimen_snapshot_id_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_specimen" ADD CONSTRAINT "capture_specimen_artifact_id_artifact_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."artifact"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_specimen" ADD CONSTRAINT "capture_specimen_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "capture_specimen_artifact_idx" ON "capture_specimen" USING btree ("artifact_id");--> statement-breakpoint
CREATE INDEX "capture_specimen_person_idx" ON "capture_specimen" USING btree ("person_id");
