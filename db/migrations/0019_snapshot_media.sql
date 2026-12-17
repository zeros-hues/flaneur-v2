-- Promoted from docs/database/drafts/snapshot_media_v1.sql after 83 rollback-only Neon SQL checks.
-- Existing 0011 memory_capture_request_immutable and memory_snapshot_original_guard
-- protect parent payload/source bytes. Do not duplicate or weaken those triggers.
CREATE TABLE public.snapshot_media_intent (
 id uuid PRIMARY KEY, capture_request_id uuid NOT NULL UNIQUE REFERENCES public.capture_request(id),
 snapshot_id uuid NOT NULL REFERENCES public.snapshot(id), encounter_id uuid NOT NULL REFERENCES public.encounter(id),
 parent_hash text NOT NULL CHECK(parent_hash ~ '^[a-f0-9]{64}$'),
 content_hash text NOT NULL CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 registration_hash text NOT NULL CHECK(registration_hash ~ '^[a-f0-9]{64}$'),
 selection_hash text NOT NULL CHECK(selection_hash ~ '^[a-f0-9]{64}$'),
 selected_at timestamptz NOT NULL, registered_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE public.snapshot_media_state (
 intent_id uuid PRIMARY KEY REFERENCES public.snapshot_media_intent(id),
 state text NOT NULL CHECK(state IN ('registered','stored','withdrawn','cancelled','erased')),
 generation integer NOT NULL CHECK(generation>0), upload_until timestamptz NOT NULL,
 selection jsonb, CHECK(selection IS NULL OR jsonb_typeof(selection)='object')
);
--> statement-breakpoint
CREATE TABLE public.snapshot_media_receipt (
 intent_id uuid PRIMARY KEY REFERENCES public.snapshot_media_intent(id), body jsonb NOT NULL,
 byte_hash text NOT NULL CHECK(byte_hash ~ '^[a-f0-9]{64}$'), byte_length integer NOT NULL CHECK(byte_length BETWEEN 1 AND 2000000),
 CHECK(jsonb_typeof(body)='object'),
 CHECK((body->>'byteHash') IS NOT DISTINCT FROM byte_hash AND (body->>'byteLength')::integer IS NOT DISTINCT FROM byte_length),
 CHECK(((body->>'mime') IN ('image/png','image/jpeg') AND body ?& ARRAY['mime','width','height','validation','acquiredAt','storedAt','method','receiptHash']) IS TRUE),
 CHECK(((body->>'width')::numeric>0 AND (body->>'height')::numeric>0 AND (body->>'width')::numeric*(body->>'height')::numeric<=16000000) IS TRUE),
 CHECK(((body->>'width')::numeric=trunc((body->>'width')::numeric) AND (body->>'height')::numeric=trunc((body->>'height')::numeric)) IS TRUE),
 CHECK((jsonb_typeof(body->'width')='number' AND jsonb_typeof(body->'height')='number' AND jsonb_typeof(body->'byteLength')='number') IS TRUE),
 CHECK((body->>'method'='linked-image-response' AND jsonb_typeof(body->'validation')='string' AND length(body->>'validation') BETWEEN 1 AND 128 AND body->>'receiptHash' ~ '^[a-f0-9]{64}$') IS TRUE),
 CHECK((jsonb_typeof(body->'acquiredAt')='string' AND jsonb_typeof(body->'storedAt')='string'
   AND body->>'acquiredAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
   AND body->>'storedAt' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
   AND (body->>'acquiredAt')::timestamptz IS NOT NULL AND (body->>'storedAt')::timestamptz IS NOT NULL) IS TRUE)
);
--> statement-breakpoint
CREATE TABLE public.snapshot_media_payload (
 intent_id uuid PRIMARY KEY REFERENCES public.snapshot_media_receipt(intent_id), bytes bytea NOT NULL,
 CHECK(octet_length(bytes) BETWEEN 1 AND 2000000)
);
--> statement-breakpoint
CREATE FUNCTION public.guard_snapshot_media() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE i public.snapshot_media_intent; r public.capture_request; s public.snapshot; old_state text;
BEGIN
 IF TG_TABLE_NAME='snapshot_media_intent' THEN
   IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'immutable media intent' USING ERRCODE='23514'; END IF;
   SELECT * INTO r FROM public.capture_request WHERE id=NEW.capture_request_id;
   SELECT * INTO s FROM public.snapshot WHERE id=NEW.snapshot_id;
   IF r.id IS NULL OR s.id IS NULL OR s.adapter_id IS DISTINCT FROM 'linkedin' OR s.capture_type<>'post'
      OR r.snapshot_id<>NEW.snapshot_id OR r.encounter_id<>NEW.encounter_id
      OR r.payload_hash<>NEW.parent_hash OR s.content_hash IS DISTINCT FROM NEW.content_hash THEN
     -- gzip decompression and HTML selection are application checks, not implemented in PostgreSQL.
     RAISE EXCEPTION 'media parent mismatch' USING ERRCODE='23514';
   END IF;
   IF NEW.registered_at<r.received_at OR NEW.registered_at>r.received_at+interval '30 minutes'
      OR NEW.registered_at>clock_timestamp()+interval '5 seconds'
      OR NOT EXISTS(SELECT 1 FROM public.encounter e JOIN public.object_ref ref ON ref.id=e.id
        WHERE e.id=NEW.encounter_id AND e.snapshot_id=NEW.snapshot_id AND ref.archived_at IS NULL
        AND e.source_context#>>'{mediaEnrollment,contract}'='selected-image-preservation-v1'
        AND e.source_context#>>'{mediaEnrollment,id}' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$') THEN
     RAISE EXCEPTION 'media parent not enrolled' USING ERRCODE='23514';
   END IF;
 ELSIF TG_TABLE_NAME='snapshot_media_state' THEN
   IF TG_OP='DELETE' THEN RAISE EXCEPTION 'retain media tombstone' USING ERRCODE='23514'; END IF;
   IF TG_OP='INSERT' THEN
     SELECT * INTO i FROM public.snapshot_media_intent WHERE id=NEW.intent_id;
     IF NEW.state<>'registered' OR NEW.generation<>1 OR NEW.selection IS NULL
       OR NEW.upload_until<>i.registered_at+interval '24 hours' THEN
       RAISE EXCEPTION 'invalid initial media state' USING ERRCODE='23514'; END IF;
   ELSIF NEW IS DISTINCT FROM OLD THEN
     IF NEW.intent_id<>OLD.intent_id OR NEW.upload_until<>OLD.upload_until
       OR NOT ((OLD.state='registered' AND NEW.state IN ('stored','withdrawn','cancelled','erased'))
          OR (OLD.state='stored' AND NEW.state IN ('withdrawn','erased'))
          OR (OLD.state='withdrawn' AND NEW.state='erased'))
       OR NEW.generation<>(OLD.generation+(CASE WHEN NEW.state='stored' THEN 0 ELSE 1 END))
       OR (NEW.state IN ('erased','cancelled') AND NEW.selection IS NOT NULL)
       OR (NEW.state NOT IN ('erased','cancelled') AND NEW.selection IS DISTINCT FROM OLD.selection) THEN
       RAISE EXCEPTION 'invalid media transition' USING ERRCODE='23514'; END IF;
   END IF;
 ELSIF TG_TABLE_NAME='snapshot_media_receipt' THEN
   IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'immutable media receipt' USING ERRCODE='23514'; END IF;
   SELECT * INTO i FROM public.snapshot_media_intent WHERE id=NEW.intent_id;
   SELECT * INTO r FROM public.capture_request WHERE id=i.capture_request_id;
   SELECT * INTO s FROM public.snapshot WHERE id=i.snapshot_id;
   IF i.id IS NULL OR (SELECT count(*) FROM jsonb_object_keys(NEW.body))<>15
      OR (NEW.body->>'intentId') IS DISTINCT FROM i.id::text
      OR (NEW.body->>'requestId') IS DISTINCT FROM i.capture_request_id::text
      OR (NEW.body->>'snapshotId') IS DISTINCT FROM i.snapshot_id::text
      OR (NEW.body->>'registrationHash') IS DISTINCT FROM i.registration_hash
      OR (NEW.body->>'selectionHash') IS DISTINCT FROM i.selection_hash
      OR NOT EXISTS(SELECT 1 FROM public.snapshot_media_state st WHERE st.intent_id=i.id AND st.state='registered' AND st.upload_until>=clock_timestamp())
      OR NOT EXISTS(SELECT 1 FROM public.object_ref ref WHERE ref.id=i.encounter_id AND ref.archived_at IS NULL)
      OR EXISTS(SELECT 1 FROM public.object_alias WHERE former_object_id IN (i.encounter_id,s.artifact_id))
      OR NOT EXISTS(SELECT 1 FROM public.encounter e WHERE e.id=i.encounter_id AND e.source_context#>>'{mediaEnrollment,contract}'='selected-image-preservation-v1'
        AND e.source_context#>>'{mediaEnrollment,id}' ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$')
      OR (NEW.body->>'storedAt')::timestamptz<i.registered_at
      OR (NEW.body->>'storedAt')::timestamptz>clock_timestamp()+interval '5 seconds'
      OR (s.artifact_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.object_ref ref WHERE ref.id=s.artifact_id AND ref.archived_at IS NULL)) THEN
     RAISE EXCEPTION 'invalid media receipt binding' USING ERRCODE='23514'; END IF;
 ELSIF TG_TABLE_NAME='snapshot_media_payload' THEN
   IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'immutable media bytes' USING ERRCODE='23514'; END IF;
   IF TG_OP='DELETE' THEN
     SELECT state INTO old_state FROM public.snapshot_media_state WHERE intent_id=OLD.intent_id;
     IF old_state IS DISTINCT FROM 'erased' THEN RAISE EXCEPTION 'explicit media erasure required' USING ERRCODE='23514'; END IF;
     RETURN OLD;
   END IF;
   IF (SELECT count(*) FROM public.snapshot_media_payload)>=10
      OR (SELECT coalesce(sum(octet_length(bytes)),0) FROM public.snapshot_media_payload)+octet_length(NEW.bytes)>20000000 THEN
     RAISE EXCEPTION 'media trial capacity' USING ERRCODE='23514'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.snapshot_media_receipt WHERE intent_id=NEW.intent_id
      AND byte_hash=encode(sha256(NEW.bytes),'hex') AND byte_length=octet_length(NEW.bytes)) THEN
     RAISE EXCEPTION 'media byte digest mismatch' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.check_snapshot_media_complete() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE key uuid; st public.snapshot_media_state; has_receipt boolean; has_payload boolean;
BEGIN
 IF TG_TABLE_NAME='snapshot_media_intent' THEN key=NEW.id;
 ELSIF TG_OP='DELETE' THEN key=OLD.intent_id; ELSE key=NEW.intent_id; END IF;
 SELECT * INTO st FROM public.snapshot_media_state WHERE intent_id=key;
 SELECT EXISTS(SELECT 1 FROM public.snapshot_media_receipt WHERE intent_id=key) INTO has_receipt;
 SELECT EXISTS(SELECT 1 FROM public.snapshot_media_payload WHERE intent_id=key) INTO has_payload;
 IF st.intent_id IS NULL OR (st.state='stored' AND NOT(has_receipt AND has_payload))
   OR (st.state='withdrawn' AND has_receipt<>has_payload)
   OR (st.state IN ('registered','cancelled') AND (has_receipt OR has_payload))
   OR (st.state='erased' AND has_payload)
   OR (st.state IN ('cancelled','erased') AND st.selection IS NOT NULL) THEN
   RAISE EXCEPTION 'incomplete media commit' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
-- Statement locks precede row locks, including direct SQL writes. Row triggers alone
-- would risk graph-lock/row-lock inversion against the adapter.
CREATE FUNCTION public.lock_snapshot_media_statement() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(1790703955,1);
 PERFORM pg_advisory_xact_lock(1790703955,3);
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER snapshot_media_intent_lock BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_intent FOR EACH STATEMENT EXECUTE FUNCTION public.lock_snapshot_media_statement();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_state_lock BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_state FOR EACH STATEMENT EXECUTE FUNCTION public.lock_snapshot_media_statement();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_receipt_lock BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_receipt FOR EACH STATEMENT EXECUTE FUNCTION public.lock_snapshot_media_statement();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_payload_lock BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_payload FOR EACH STATEMENT EXECUTE FUNCTION public.lock_snapshot_media_statement();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_intent_guard BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_intent FOR EACH ROW EXECUTE FUNCTION public.guard_snapshot_media();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_state_guard BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_state FOR EACH ROW EXECUTE FUNCTION public.guard_snapshot_media();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_receipt FOR EACH ROW EXECUTE FUNCTION public.guard_snapshot_media();
--> statement-breakpoint
CREATE TRIGGER snapshot_media_payload_guard BEFORE INSERT OR UPDATE OR DELETE ON public.snapshot_media_payload FOR EACH ROW EXECUTE FUNCTION public.guard_snapshot_media();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER snapshot_media_intent_complete AFTER INSERT ON public.snapshot_media_intent DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_snapshot_media_complete();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER snapshot_media_state_complete AFTER INSERT OR UPDATE ON public.snapshot_media_state DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_snapshot_media_complete();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER snapshot_media_receipt_complete AFTER INSERT ON public.snapshot_media_receipt DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_snapshot_media_complete();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER snapshot_media_payload_complete AFTER INSERT OR DELETE ON public.snapshot_media_payload DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_snapshot_media_complete();
