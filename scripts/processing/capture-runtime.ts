import type postgres from 'postgres';
import { captureActivation } from '../../lib/capture/activation';
import { readExtractionTransaction } from '../../lib/processing/postgres-extraction';
import { extractionProcessor } from '../../lib/processing/extraction';
import { applyExtraction } from '../../lib/processing/apply-extraction';
import { postgresJobs } from '../../lib/processing/postgres-jobs';
import { runProcessingBatch, type BatchOptions } from '../../lib/processing/batch';
import { scheduleCaptureSemantics, type CaptureProviders } from '../../lib/processing/capture-semantic';
import { captureSemanticDispatchWorker } from '../../lib/processing/capture-semantic-dispatch';
import { INDEX_RECEIPT_CONTRACT } from '../../lib/processing/index-receipt';

/** Only post-activation V2 request snapshots; never drains the general/historical queue. */
export async function runCaptureCycle(connection: ReturnType<typeof postgres>,
  env: Record<string, string | undefined>, providers: CaptureProviders, options: BatchOptions,receiptRequestId?:string) {
  if(receiptRequestId!==undefined&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receiptRequestId))
    throw new Error('INDEX_RECEIPT_REQUEST_INVALID');
  const policy = captureActivation(env);
  if (!policy.enabled || !policy.since) throw new Error('CONTROLLED_CAPTURE_NOT_ENABLED');
  const rows = await connection.begin('isolation level repeatable read read only', async sql => {
    await sql`set local statement_timeout='10s'`;
    return sql<{ snapshotId: string; sourceUrl: string; receiptContract:string|null }[]>`select q.snapshot_id as "snapshotId",q.source_url as "sourceUrl",
      e.source_context->>'semanticIndexContract' as "receiptContract" from public.capture_request q
      join public.encounter e on e.id=q.encounter_id where q.received_at>=${policy.since}::timestamptz
      and (${receiptRequestId===undefined} or (q.id=${receiptRequestId??null}::uuid
        and e.source_context->>'semanticIndexContract'=${INDEX_RECEIPT_CONTRACT}
        and e.source_context->>'semanticIndexEnrollment' ~ '^[0-9a-f]{64}$'))
      order by q.received_at,q.id limit 1001`;
  });
  if (rows.length > 1000) throw new Error('CONTROLLED_CAPTURE_WINDOW_LIMIT');
  const snapshots = rows.filter(row => policy.accepts(row.sourceUrl)).map(row => row.snapshotId);
  if(receiptRequestId!==undefined&&snapshots.length!==1)throw new Error('INDEX_RECEIPT_CAPTURE_NOT_READY');
  if (!snapshots.length) return { snapshots: 0, parse: null, semantic: null };
  const parse = await runProcessingBatch(postgresJobs(connection, applyExtraction, ['parse'], snapshots),
    extractionProcessor(snapshotId => connection.begin('isolation level repeatable read read only',
      sql => readExtractionTransaction(sql, snapshotId))), options);
  for (const snapshot of snapshots) await connection.begin('isolation level read committed', async sql => {
    await sql`set local statement_timeout='15s'`;
    await sql`set local lock_timeout='5s'`;
    await scheduleCaptureSemantics(sql, snapshot);
  });
  const receiptSnapshots=rows.filter(row=>snapshots.includes(row.snapshotId)&&row.receiptContract===INDEX_RECEIPT_CONTRACT).map(row=>row.snapshotId);
  const semantic = captureSemanticDispatchWorker(connection, snapshots, receiptSnapshots, providers);
  return { snapshots: snapshots.length, parse,
    semantic: await runProcessingBatch(semantic.store, semantic.process, options) };
}
