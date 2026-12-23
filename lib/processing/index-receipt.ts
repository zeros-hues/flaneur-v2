import { createHash } from 'node:crypto';
import { z } from 'zod';

/** Prospective processing metadata only. No worker, reader or database imports. */
export const INDEX_RECEIPT_CONTRACT = 'capture-index-receipt-v1';
export const VECTOR_DIGEST_VERSION = 'pgvector-f32be-v1';
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const uuid = z.uuid();
const bindingSchema = z.object({
  contract: z.literal(INDEX_RECEIPT_CONTRACT),
  targetId: uuid, snapshotId: uuid, representationId: uuid,
  textHash: hash, parseFingerprint: hash, indexFingerprint: hash,
  providerInputDigest: hash, model: z.string().min(1).max(256),
  task: z.literal('RETRIEVAL_DOCUMENT'), dimensions: z.number().int().min(1).max(16000),
}).strict();
const receiptSchema = bindingSchema.extend({
  jobId: uuid, runId: uuid, leaseToken: uuid,
  vectorDigest: hash, digestVersion: z.literal(VECTOR_DIGEST_VERSION),
  // A database-supplied timestamp, never supplied by a provider or browser.
  recordedAt: z.iso.datetime({ offset: true }),
}).strict();
export type IndexBinding = z.infer<typeof bindingSchema>;
export type IndexReceipt = z.infer<typeof receiptSchema>;
export interface IndexInput {
  targetId: string; snapshotId: string; representationId: string; textHash: string;
  parseFingerprint: string; indexFingerprint: string; text: string;
  notes: { id: string; body: string }[];
  significance?: { coreClaim: string; significance: string } | null;
  model: string; dimensions: number;
}
const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

/**
 * Mirrors capture-semantic-v1's exact UTF-16 slicing and ordered note format,
 * enriching the embedded document with `core_claim` + `significance` when available.
 */
export function captureDocumentText(
  input: Pick<IndexInput, 'text' | 'notes'> & { significance?: { coreClaim: string; significance: string } | null },
) {
  const base = input.text.slice(0, 8000) + input.notes.map(note => `\nOwner reason: ${note.body}`).join('').slice(0, 5000);
  if (!input.significance) return base;
  const sigBlock = `\nCore claim: ${input.significance.coreClaim}\nSignificance: ${input.significance.significance}`.slice(0, 1200);
  return base + sigBlock;
}

export function indexBinding(input: IndexInput): IndexBinding {
  return bindingSchema.parse({ contract: INDEX_RECEIPT_CONTRACT,
    targetId: input.targetId, snapshotId: input.snapshotId, representationId: input.representationId,
    textHash: input.textHash, parseFingerprint: input.parseFingerprint, indexFingerprint: input.indexFingerprint,
    providerInputDigest: sha256(JSON.stringify([INDEX_RECEIPT_CONTRACT, input.model,
      'RETRIEVAL_DOCUMENT', input.dimensions, captureDocumentText(input)])),
    model: input.model, task: 'RETRIEVAL_DOCUMENT', dimensions: input.dimensions });
}

/**
 * Hash pgvector's finite float32 values, not decimal spellings or JS float64s.
 * Frame: uint32BE UTF-8-header byte length, JSON [version,model,task,dimensions],
 * then dimensions float32BE values. Normalize signed zero. Reject underflow to
 * an all-zero vector and overflow before a receipt can be issued.
 */
export function storedVectorDigest(values: readonly number[], model: string, dimensions: number): string {
  if (!Number.isInteger(dimensions) || dimensions < 1 || dimensions > 16000 ||
      typeof model !== 'string' || !model.length || model.length > 256 ||
      values.length !== dimensions) throw new Error('INDEX_VECTOR_INVALID');
  const header = Buffer.from(JSON.stringify([VECTOR_DIGEST_VERSION, model, 'RETRIEVAL_DOCUMENT', dimensions]), 'utf8');
  const bytes = Buffer.alloc(4 + header.length + dimensions * 4);
  bytes.writeUInt32BE(header.length, 0); header.copy(bytes, 4);
  let nonzero = false;
  for (let i = 0; i < dimensions; i++) {
    const value = values[i];
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('INDEX_VECTOR_INVALID');
    const f32 = Math.fround(value);
    if (!Number.isFinite(f32)) throw new Error('INDEX_VECTOR_INVALID');
    if (f32 !== 0) nonzero = true;
    bytes.writeFloatBE(f32 === 0 ? 0 : f32, 4 + header.length + i * 4);
  }
  if (!nonzero) throw new Error('INDEX_VECTOR_INVALID');
  return sha256(bytes);
}

export interface IndexReceiptState {
  binding: IndexBinding;
  jobId: string; runId: string; leaseToken: string;
  jobOutcome: string; runOutcome: string;
  indexHead: string; parseHead: string;
  sourceEligible: boolean; prospectiveContract: boolean;
  storedModel: string; storedVector: readonly number[];
}
export type BindingVerdict = { verified: true } | { verified: false; reason:
  'missing_receipt' | 'invalid_receipt' | 'inactive_source' | 'legacy_contract' |
  'input_changed' | 'run_changed' | 'unfinished_run' | 'head_changed' | 'output_changed' };

/** Caller must load all state in one consistent transaction. Never grants relevance. */
export function verifyIndexReceipt(raw: unknown, current: IndexReceiptState): BindingVerdict {
  if (raw === null || raw === undefined) return { verified: false, reason: 'missing_receipt' };
  const parsed = receiptSchema.safeParse(raw);
  if (!parsed.success) return { verified: false, reason: 'invalid_receipt' };
  const receipt = parsed.data;
  if (!current.sourceEligible) return { verified: false, reason: 'inactive_source' };
  if (!current.prospectiveContract) return { verified: false, reason: 'legacy_contract' };
  const binding = bindingSchema.safeParse(current.binding);
  if (!binding.success || Object.keys(bindingSchema.shape).some(key =>
    receipt[key as keyof IndexBinding] !== binding.data[key as keyof IndexBinding]))
    return { verified: false, reason: 'input_changed' };
  if (receipt.jobId !== current.jobId || receipt.runId !== current.runId || receipt.leaseToken !== current.leaseToken)
    return { verified: false, reason: 'run_changed' };
  if (current.jobOutcome !== 'succeeded' || current.runOutcome !== 'succeeded')
    return { verified: false, reason: 'unfinished_run' };
  if (current.indexHead !== receipt.indexFingerprint || current.parseHead !== receipt.parseFingerprint)
    return { verified: false, reason: 'head_changed' };
  try {
    if (current.storedModel !== receipt.model ||
        storedVectorDigest(current.storedVector, current.storedModel, receipt.dimensions) !== receipt.vectorDigest)
      return { verified: false, reason: 'output_changed' };
  } catch { return { verified: false, reason: 'output_changed' }; }
  return { verified: true };
}

export interface ReceiptLease {
  jobId: string; token: string; snapshotId: string; inputFingerprint: string;
}
export interface IndexReceiptTransaction {
  /** Acquire graph then index-scope/job/head locks; check unexpired current lease.
   * Load/recompute current semantic input and prospective capture opt-in here. */
  lockCurrent(lease: ReceiptLease): Promise<{
    binding: IndexBinding; runId: string; leaseValid: boolean; prospectiveContract: boolean;
  } | null>;
  /** UPDATE ... RETURNING the actual stored float32 vector and model. */
  writeVector(targetId: string, vector: readonly number[], model: string): Promise<{
    vector: readonly number[]; model: string;
  }>;
  /** Unique run ID; immutable, conflict-rejecting insert. Timestamp from database. */
  insertReceipt(receipt: Omit<IndexReceipt, 'recordedAt'>): Promise<void>;
  /** Recheck lease with database clock; complete job/run in this same transaction. */
  finish(lease: ReceiptLease): Promise<boolean>;
}
export interface IndexReceiptStore {
  /** Must roll back vector, receipt AND completion on any thrown error. */
  transaction<T>(work: (tx: IndexReceiptTransaction) => Promise<T>): Promise<T>;
}

/** Atomic orchestration; capture eligibility and transaction fencing belong to the store. */
export async function commitIndexReceipt(store: IndexReceiptStore, lease: ReceiptLease,
  expected: IndexBinding, providerVector: readonly number[]) {
  const binding = bindingSchema.parse(expected);
  const expectedOutput = storedVectorDigest(providerVector, binding.model, binding.dimensions);
  return store.transaction(async tx => {
    const current = await tx.lockCurrent(lease);
    if (!current?.leaseValid || !current.prospectiveContract || lease.snapshotId !== binding.snapshotId ||
        lease.inputFingerprint !== binding.indexFingerprint ||
        !bindingSchema.safeParse(current.binding).success || Object.keys(bindingSchema.shape).some(key =>
          current.binding[key as keyof IndexBinding] !== binding[key as keyof IndexBinding]))
      throw new Error('INDEX_RECEIPT_STALE');
    const stored = await tx.writeVector(binding.targetId, providerVector, binding.model);
    if (stored.model !== binding.model || storedVectorDigest(stored.vector, stored.model, binding.dimensions) !== expectedOutput)
      throw new Error('INDEX_RECEIPT_OUTPUT_MISMATCH');
    // The receipt digest comes from the returned storage value, not provider JSON.
    await tx.insertReceipt(receiptSchema.omit({ recordedAt: true }).parse({ ...binding,
      jobId: lease.jobId, runId: current.runId, leaseToken: lease.token,
      vectorDigest: storedVectorDigest(stored.vector, stored.model, binding.dimensions), digestVersion: VECTOR_DIGEST_VERSION }));
    if (!await tx.finish(lease)) throw new Error('INDEX_RECEIPT_LEASE_LOST');
    return 'committed' as const;
  });
}
