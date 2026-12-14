import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { snapshot } from './artifacts';
import { objectRef } from './memory';
import { snapshotRepresentation } from './evidence';
import { processingJob, processingRun } from './processing';
import { timestamptz } from './columns';

/** Processing provenance, never a notebook assertion or a semantic relationship. */
export const processingIndexReceipt = pgTable('processing_index_receipt', {
  runId: uuid('run_id').primaryKey().references(() => processingRun.id),
  jobId: uuid('job_id').notNull().references(() => processingJob.id),
  leaseToken: uuid('lease_token').notNull().unique(),
  targetId: uuid('target_id').notNull().references(() => objectRef.id),
  snapshotId: uuid('snapshot_id').notNull().references(() => snapshot.id),
  representationId: uuid('representation_id').notNull().references(() => snapshotRepresentation.id),
  contract: text('contract').notNull(),
  textHash: text('text_hash').notNull(),
  parseFingerprint: text('parse_fingerprint').notNull(),
  indexFingerprint: text('index_fingerprint').notNull(),
  providerInputDigest: text('provider_input_digest').notNull(),
  model: text('model').notNull(), task: text('task').notNull(), dimensions: integer('dimensions').notNull(),
  vectorDigest: text('vector_digest').notNull(), digestVersion: text('digest_version').notNull(),
  recordedAt: timestamptz('recorded_at').notNull().default(sql`clock_timestamp()`),
}, t => [index('processing_index_receipt_target_idx').on(t.targetId, t.recordedAt),
  index('processing_index_receipt_job_idx').on(t.jobId),
  check('processing_index_receipt_hashes', sql`${t.textHash} ~ '^[0-9a-f]{64}$' and ${t.parseFingerprint} ~ '^[0-9a-f]{64}$' and ${t.indexFingerprint} ~ '^[0-9a-f]{64}$' and ${t.providerInputDigest} ~ '^[0-9a-f]{64}$' and ${t.vectorDigest} ~ '^[0-9a-f]{64}$'`),
  check('processing_index_receipt_contract', sql`${t.contract} = 'capture-index-receipt-v1' and ${t.digestVersion} = 'pgvector-f32be-v1' and ${t.task} = 'RETRIEVAL_DOCUMENT' and ${t.model} = 'gemini-embedding-001@768' and ${t.dimensions} = 768`),
]);
