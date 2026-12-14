CREATE TABLE "processing_index_receipt" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"lease_token" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"representation_id" uuid NOT NULL,
	"contract" text NOT NULL,
	"text_hash" text NOT NULL,
	"parse_fingerprint" text NOT NULL,
	"index_fingerprint" text NOT NULL,
	"provider_input_digest" text NOT NULL,
	"model" text NOT NULL,
	"task" text NOT NULL,
	"dimensions" integer NOT NULL,
	"vector_digest" text NOT NULL,
	"digest_version" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "processing_index_receipt_lease_token_unique" UNIQUE("lease_token"),
	CONSTRAINT "processing_index_receipt_hashes" CHECK ("processing_index_receipt"."text_hash" ~ '^[0-9a-f]{64}$' and "processing_index_receipt"."parse_fingerprint" ~ '^[0-9a-f]{64}$' and "processing_index_receipt"."index_fingerprint" ~ '^[0-9a-f]{64}$' and "processing_index_receipt"."provider_input_digest" ~ '^[0-9a-f]{64}$' and "processing_index_receipt"."vector_digest" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "processing_index_receipt_contract" CHECK ("processing_index_receipt"."contract" = 'capture-index-receipt-v1' and "processing_index_receipt"."digest_version" = 'pgvector-f32be-v1' and "processing_index_receipt"."task" = 'RETRIEVAL_DOCUMENT' and "processing_index_receipt"."model" = 'gemini-embedding-001@768' and "processing_index_receipt"."dimensions" = 768)
);
--> statement-breakpoint
ALTER TABLE "processing_index_receipt" ADD CONSTRAINT "processing_index_receipt_run_id_processing_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."processing_run"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_index_receipt" ADD CONSTRAINT "processing_index_receipt_job_id_processing_job_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."processing_job"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_index_receipt" ADD CONSTRAINT "processing_index_receipt_target_id_object_ref_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."object_ref"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_index_receipt" ADD CONSTRAINT "processing_index_receipt_snapshot_id_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processing_index_receipt" ADD CONSTRAINT "processing_index_receipt_representation_id_snapshot_representation_id_fk" FOREIGN KEY ("representation_id") REFERENCES "public"."snapshot_representation"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "processing_index_receipt_target_idx" ON "processing_index_receipt" USING btree ("target_id","recorded_at");--> statement-breakpoint
CREATE INDEX "processing_index_receipt_job_idx" ON "processing_index_receipt" USING btree ("job_id");
--> statement-breakpoint
CREATE FUNCTION public.processing_index_vector_digest(embedding public.vector, model text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path = pg_catalog, public AS $$
DECLARE
  header bytea;
  payload bytea;
  component real;
  nonzero boolean := false;
BEGIN
  header := convert_to('["pgvector-f32be-v1",'||to_json(model)::text||',"RETRIEVAL_DOCUMENT",'||vector_dims(embedding)::text||']','UTF8');
  payload := int4send(octet_length(header))||header;
  FOREACH component IN ARRAY embedding::real[] LOOP
    IF component<>0 THEN nonzero := true; END IF;
    payload := payload||float4send(CASE WHEN component=0 THEN 0::real ELSE component END);
  END LOOP;
  IF NOT nonzero THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='INDEX_RECEIPT_ZERO_VECTOR'; END IF;
  RETURN encode(sha256(payload),'hex');
END $$;
--> statement-breakpoint
CREATE FUNCTION public.guard_processing_index_receipt() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP<>'INSERT' THEN
    RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='INDEX_RECEIPT_IMMUTABLE';
  END IF;
  PERFORM pg_advisory_xact_lock(1790703955,1);
  PERFORM pg_advisory_xact_lock(hashtextextended('processing:index:object:'||NEW.target_id::text,0));
  IF NOT EXISTS(
    SELECT 1 FROM public.processing_job j
    JOIN public.processing_run r ON r.job_id=j.id AND r.id=NEW.run_id AND r.lease_token=j.lease_token
    JOIN public.processing_head h ON h.scope_key=j.scope_key AND h.input_fingerprint=j.input_fingerprint
    JOIN public.snapshot s ON s.id=j.snapshot_id AND s.artifact_id=NEW.target_id
    JOIN public.snapshot_representation p ON p.id=NEW.representation_id AND p.snapshot_id=s.id
    JOIN public.processing_head ph ON ph.scope_key='parse:snapshot:'||s.id::text
    JOIN public.capture_request q ON q.snapshot_id=s.id
    JOIN public.encounter e ON e.id=q.encounter_id
    JOIN public.artifact a ON a.id=s.artifact_id
    JOIN public.object_ref ar ON ar.id=a.id AND ar.archived_at IS NULL
    JOIN public.object_ref er ON er.id=e.id AND er.archived_at IS NULL
    WHERE j.id=NEW.job_id AND j.kind='index' AND j.target_id=NEW.target_id AND j.snapshot_id=NEW.snapshot_id
      AND j.scope_key='index:object:'||NEW.target_id::text AND j.input_fingerprint=NEW.index_fingerprint
      AND j.state='leased' AND j.lease_token=NEW.lease_token AND j.leased_until>clock_timestamp()
      AND r.input_fingerprint=NEW.index_fingerprint AND r.outcome='running'
      AND p.text_hash=NEW.text_hash AND ph.input_fingerprint=NEW.parse_fingerprint
      AND e.source_context->>'semanticIndexContract'=NEW.contract
      AND a.embedding_model=NEW.model AND vector_dims(a.item_embedding)=NEW.dimensions
      AND public.processing_index_vector_digest(a.item_embedding,a.embedding_model)=NEW.vector_digest
      AND NOT EXISTS(SELECT 1 FROM public.object_alias alias WHERE alias.former_object_id IN(a.id,e.id))
      AND EXISTS(SELECT 1 FROM public.encounter_object x WHERE x.encounter_id=e.id AND x.object_id=a.id AND x.relation='source')
      AND EXISTS(SELECT 1 FROM public.processing_job pj WHERE pj.scope_key=ph.scope_key AND pj.input_fingerprint=ph.input_fingerprint AND pj.state='succeeded')
      AND NOT EXISTS(SELECT 1 FROM public.capture_request newer JOIN public.snapshot ns ON ns.id=newer.snapshot_id
        WHERE ns.artifact_id=a.id AND (newer.received_at,ns.id)>(q.received_at,s.id))
  ) THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='INDEX_RECEIPT_BINDING_INVALID'; END IF;
  NEW.recorded_at := clock_timestamp();
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER processing_index_receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON public.processing_index_receipt
FOR EACH ROW EXECUTE FUNCTION public.guard_processing_index_receipt();
--> statement-breakpoint
CREATE FUNCTION public.check_processing_index_receipt_completion() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.processing_job j JOIN public.processing_run r ON r.job_id=j.id
    WHERE j.id=NEW.job_id AND r.id=NEW.run_id AND r.lease_token=NEW.lease_token
      AND j.kind='index' AND j.target_id=NEW.target_id AND j.snapshot_id=NEW.snapshot_id
      AND j.input_fingerprint=NEW.index_fingerprint AND r.input_fingerprint=NEW.index_fingerprint
      AND j.state='succeeded' AND r.outcome='succeeded' AND r.model=NEW.model AND r.prompt_version=NEW.contract)
  THEN RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='INDEX_RECEIPT_COMPLETION_INVALID'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER processing_index_receipt_completion AFTER INSERT ON public.processing_index_receipt
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_processing_index_receipt_completion();
