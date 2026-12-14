import type postgres from 'postgres';
import { semanticInput } from './capture-semantic';
import { receiptBindingFromInput } from './receipt-index-input';
export { receiptIndexFingerprint } from './receipt-index-input';
import { databaseTimestamp } from '../database-timestamp';
import { INDEX_RECEIPT_CONTRACT, verifyIndexReceipt,
  type BindingVerdict, type IndexBinding, type IndexReceipt, type IndexReceiptStore,
  type ReceiptLease } from './index-receipt';

export async function currentReceiptBinding(sql: postgres.TransactionSql, snapshotId: string): Promise<IndexBinding | null> {
  const [capture] = await sql`select e.source_context->>'semanticIndexContract' as contract
    from public.capture_request q join public.encounter e on e.id=q.encounter_id where q.snapshot_id=${snapshotId}`;
  if (capture?.contract !== INDEX_RECEIPT_CONTRACT) return null;
  const input = await semanticInput(sql, snapshotId);
  if (!input) return null;
  return receiptBindingFromInput(input);
}

/** Injected adapter for the opted-in index worker. No pool/environment/provider calls. */
export function postgresIndexReceiptStore(connection: ReturnType<typeof postgres>): IndexReceiptStore {
  return { transaction(work) {
    return connection.begin('isolation level read committed', async sql => {
      let locked: { binding: IndexBinding; runId: string; lease: ReceiptLease } | null = null;
      return work({
        async lockCurrent(lease) {
          if (locked) throw new Error('INDEX_RECEIPT_ALREADY_LOCKED');
          await sql`select pg_advisory_xact_lock(1790703955,1)`;
          const [job] = await sql`select scope_key from public.processing_job where id=${lease.jobId}`;
          if (!job) return null;
          await sql`select pg_advisory_xact_lock(hashtextextended(${`processing:${job.scope_key}`},0))`;
          const rows = await sql`select r.id as "runId",j.target_id as "targetId" from public.processing_job j
            join public.processing_head h on h.scope_key=j.scope_key and h.input_fingerprint=j.input_fingerprint
            join public.processing_run r on r.job_id=j.id and r.lease_token=j.lease_token and r.input_fingerprint=j.input_fingerprint
            where j.id=${lease.jobId} and j.kind='index' and j.snapshot_id=${lease.snapshotId}
              and j.scope_key='index:object:'||j.target_id::text and j.input_fingerprint=${lease.inputFingerprint}
              and j.lease_token=${lease.token} and j.state='leased' and j.leased_until>clock_timestamp()
              and r.outcome='running' for update of j,h,r`;
          if (rows.length !== 1) return null;
          const binding = await currentReceiptBinding(sql, lease.snapshotId);
          if (!binding || binding.targetId !== rows[0]!.targetId || binding.indexFingerprint !== lease.inputFingerprint) return null;
          locked = { binding, runId: rows[0]!.runId, lease: { ...lease } };
          return { binding, runId: locked.runId, leaseValid: true, prospectiveContract: true };
        },
        async writeVector(targetId, vector, model) {
          if (!locked || locked.binding.targetId !== targetId || locked.binding.model !== model)
            throw new Error('INDEX_RECEIPT_NOT_LOCKED');
          const [row] = await sql`update public.artifact set item_embedding=${JSON.stringify(vector)}::vector,
            embedding_model=${model} where id=${targetId}
            returning item_embedding::text as vector,embedding_model as model`;
          if (!row) throw new Error('INDEX_RECEIPT_TARGET_MISSING');
          return { vector: JSON.parse(row.vector) as number[], model: row.model as string };
        },
        async insertReceipt(row) {
          if (!locked || row.runId !== locked.runId || row.jobId !== locked.lease.jobId || row.leaseToken !== locked.lease.token)
            throw new Error('INDEX_RECEIPT_NOT_LOCKED');
          await sql`insert into public.processing_index_receipt
            (run_id,job_id,lease_token,target_id,snapshot_id,representation_id,contract,text_hash,parse_fingerprint,
              index_fingerprint,provider_input_digest,model,task,dimensions,vector_digest,digest_version)
            values(${row.runId},${row.jobId},${row.leaseToken},${row.targetId},${row.snapshotId},${row.representationId},
              ${row.contract},${row.textHash},${row.parseFingerprint},${row.indexFingerprint},${row.providerInputDigest},
              ${row.model},${row.task},${row.dimensions},${row.vectorDigest},${row.digestVersion})`;
        },
        async finish(lease) {
          if (!locked || Object.keys(locked.lease).some(k => locked!.lease[k as keyof ReceiptLease] !== lease[k as keyof ReceiptLease]))
            throw new Error('INDEX_RECEIPT_NOT_LOCKED');
          const jobs = await sql`update public.processing_job j set state='succeeded',lease_token=null,leased_until=null,last_error_code=null
            from public.processing_head h where j.id=${lease.jobId} and j.state='leased' and j.lease_token=${lease.token}
              and j.leased_until>clock_timestamp() and j.input_fingerprint=${lease.inputFingerprint}
              and h.scope_key=j.scope_key and h.input_fingerprint=j.input_fingerprint returning j.id`;
          if (jobs.length !== 1) return false;
          const runs = await sql`update public.processing_run set outcome='succeeded',finished_at=clock_timestamp(),
            model=${locked.binding.model},prompt_version=${INDEX_RECEIPT_CONTRACT}
            where id=${locked.runId} and job_id=${lease.jobId} and lease_token=${lease.token}
              and input_fingerprint=${lease.inputFingerprint} and outcome='running' returning id`;
          if (runs.length !== 1) throw new Error('INDEX_RECEIPT_RUN_LOST');
          return true;
        },
      });
    }) as Promise<Awaited<ReturnType<typeof work>>>;
  } };
}

/** Disconnected diagnostic readback. Existing retrieval never calls this. */
export async function readIndexReceipt(connection: ReturnType<typeof postgres>, snapshotId: string): Promise<BindingVerdict> {
  return connection.begin('isolation level repeatable read read only', async sql => {
    await sql`set local statement_timeout='15s'`;
    const [guard] = await sql`show transaction_read_only`;
    if (guard?.transaction_read_only !== 'on') throw new Error('INDEX_RECEIPT_READ_ONLY_REQUIRED');
    return readIndexReceiptTransaction(sql,snapshotId);
  }) as Promise<BindingVerdict>;
}

/** Shared SQL body for rollback-only integration fixtures; starts no transaction. */
export async function readIndexReceiptTransaction(sql: postgres.TransactionSql, snapshotId: string): Promise<BindingVerdict> {
    const binding = await currentReceiptBinding(sql, snapshotId);
    if (!binding) return { verified: false, reason: 'inactive_source' } as const;
    const rows = await sql`select c.*,j.state as job_outcome,r.outcome as run_outcome,
      h.input_fingerprint as index_head,p.input_fingerprint as parse_head,
      a.item_embedding::text as vector,a.embedding_model as stored_model,
      r.job_id as actual_job_id,r.lease_token as actual_token,r.input_fingerprint as run_input,
      r.model as run_model,r.prompt_version as run_contract
      from public.processing_index_receipt c
      join public.processing_job j on j.id=c.job_id
      join public.processing_run r on r.id=c.run_id
      join public.processing_head h on h.scope_key=j.scope_key and h.scope_key=${`index:object:${binding.targetId}`}
      join public.processing_head p on p.scope_key=${`parse:snapshot:${snapshotId}`}
      join public.artifact a on a.id=c.target_id
      where c.target_id=${binding.targetId} and c.snapshot_id=${snapshotId}
        and c.index_fingerprint=${binding.indexFingerprint} and j.target_id=c.target_id
        and j.snapshot_id=c.snapshot_id and j.kind='index' and j.input_fingerprint=c.index_fingerprint
      order by c.recorded_at desc,c.run_id limit 2`;
    if (rows.length !== 1) return { verified: false, reason: 'missing_receipt' } as const;
    const r = rows[0]!;
    if (r.actual_job_id !== r.job_id || r.actual_token !== r.lease_token || r.run_input !== r.index_fingerprint ||
        r.run_model !== r.model || r.run_contract !== INDEX_RECEIPT_CONTRACT)
      return { verified: false, reason: 'run_changed' } as const;
    const receipt: IndexReceipt = { runId: r.run_id, jobId: r.job_id, leaseToken: r.lease_token,
      targetId: r.target_id, snapshotId: r.snapshot_id, representationId: r.representation_id,
      contract: r.contract, textHash: r.text_hash, parseFingerprint: r.parse_fingerprint,
      indexFingerprint: r.index_fingerprint, providerInputDigest: r.provider_input_digest,
      model: r.model, task: r.task, dimensions: r.dimensions, vectorDigest: r.vector_digest,
      digestVersion: r.digest_version, recordedAt: databaseTimestamp(r.recorded_at).toISOString() };
    return verifyIndexReceipt(receipt, { binding, jobId: r.actual_job_id, runId: r.run_id, leaseToken: r.actual_token,
      jobOutcome: r.job_outcome, runOutcome: r.run_outcome, indexHead: r.index_head, parseHead: r.parse_head,
      sourceEligible: true, prospectiveContract: true, storedModel: r.stored_model,
      storedVector: r.vector ? JSON.parse(r.vector) as number[] : [] });
}
