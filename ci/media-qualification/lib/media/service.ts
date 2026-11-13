import { z } from 'zod';
import { MEDIA_BYTES, hashBytes, hashContract, mediaDecoded, mediaFail, mediaRegistration, mediaUpload,
  type MediaParent, type MediaReceipt, type MediaRecord, type MediaState } from './contracts';
import { verifyMediaSelection } from './selection';

export interface MediaTransaction {
  now(): Promise<string>;
  parent(requestId: string): Promise<MediaParent | null>;
  find(id: string): Promise<MediaRecord | null>;
  findParent(requestId: string): Promise<MediaRecord | null>;
  payload(id: string): Promise<Buffer | null>;
  insert(record: MediaRecord): Promise<void>;
  capacity(): Promise<{ images: number; bytes: number }>;
  store(record: MediaRecord, receipt: MediaReceipt, bytes: Buffer): Promise<void>;
  retire(id: string, state: MediaState, generation: number, erase: boolean): Promise<void>;
}
export interface MediaStore { transaction<T>(work: (tx: MediaTransaction) => Promise<T>): Promise<T> }
const active = (parent: MediaParent | null): MediaParent => {
  if (!parent || !parent.active || !parent.enrolled) mediaFail('media_parent_unavailable', 403);
  return parent;
};
function available(record: MediaRecord | null): MediaRecord {
  if (!record) mediaFail('media_not_found', 404);
  if (['cancelled', 'erased'].includes(record.state)) mediaFail('media_gone', 410);
  return record;
}
export async function registerMedia(store: MediaStore, raw: unknown, origins: readonly string[]) {
  const input = mediaRegistration.parse(raw);
  return store.transaction(async tx => {
    const existing = await tx.find(input.intentId);
    const registrationHash = hashContract('media-registration-v1', input);
    if (existing) {
      available(existing);
      if (existing.registrationHash !== registrationHash) mediaFail('media_intent_conflict');
      return existing;
    }
    const parent = active(await tx.parent(input.captureRequestId));
    const now = await tx.now();
    if (Date.parse(now) - Date.parse(parent.receivedAt) > 30 * 60_000 || Date.parse(now) < Date.parse(parent.receivedAt))
      mediaFail('media_registration_expired', 410);
    verifyMediaSelection(parent, input, origins);
    if (await tx.findParent(input.captureRequestId)) mediaFail('media_parent_already_has_intent');
    const record: MediaRecord = { id: input.intentId, requestId: parent.requestId, snapshotId: parent.snapshotId,
      encounterId: parent.encounterId, parentHash: parent.payloadHash, contentHash: parent.contentHash,
      registrationHash, selectionHash: hashContract('media-selection-v1', input.selection), selectedAt: input.selectedAt,
      registeredAt: now, uploadUntil: new Date(Date.parse(now) + 24 * 3600_000).toISOString(),
      generation: 1, state: 'registered', selection: input.selection, receipt: null };
    await tx.insert(record); return record;
  });
}
/** Preflight must run before reading upload bytes or invoking the separately supplied decoder. */
export async function preflightMedia(store: MediaStore, rawId: unknown, rawUpload: unknown) {
  const id = z.uuid().parse(rawId), upload = mediaUpload.parse(rawUpload);
  return store.transaction(async tx => {
    const record = available(await tx.find(id));
    if (record.generation !== upload.expectedGeneration || !['registered', 'stored'].includes(record.state)) mediaFail('media_stale_generation');
    active(await tx.parent(record.requestId));
    if (record.state !== 'stored' && Date.parse(await tx.now()) > Date.parse(record.uploadUntil)) mediaFail('media_upload_expired', 410);
    return record;
  });
}
export async function commitMedia(store: MediaStore, rawId: unknown, rawUpload: unknown, rawBytes: Uint8Array, rawDecoded: unknown) {
  const id = z.uuid().parse(rawId), upload = mediaUpload.parse(rawUpload), decoded = mediaDecoded.parse(rawDecoded);
  if (rawBytes.byteLength > MEDIA_BYTES) mediaFail('media_body_limit', 413);
  const bytes = Buffer.from(rawBytes);
  if (bytes.length !== decoded.byteLength || hashBytes(bytes) !== decoded.byteHash) mediaFail('media_bytes_mismatch', 400);
  return store.transaction(async tx => {
    const record = available(await tx.find(id));
    if (record.generation !== upload.expectedGeneration || !['registered', 'stored'].includes(record.state)) mediaFail('media_stale_generation');
    const parent = active(await tx.parent(record.requestId));
    if (parent.snapshotId !== record.snapshotId || parent.payloadHash !== record.parentHash || parent.contentHash !== record.contentHash)
      mediaFail('media_parent_binding_conflict');
    const binding = { ...decoded, intentId: id, requestId: record.requestId, snapshotId: record.snapshotId,
      registrationHash: record.registrationHash, selectionHash: record.selectionHash, acquiredAt: upload.acquiredAt, method: upload.method };
    const receiptHash = hashContract('media-receipt-v1', binding);
    if (record.state === 'stored') {
      if (record.receipt?.receiptHash !== receiptHash) mediaFail('media_bytes_conflict');
      return record.receipt;
    }
    const now = await tx.now();
    if (Date.parse(now) > Date.parse(record.uploadUntil)) mediaFail('media_upload_expired', 410);
    const capacity = await tx.capacity();
    if (capacity.images >= 10 || capacity.bytes + bytes.length > 20_000_000) mediaFail('media_trial_capacity', 413);
    const receipt: MediaReceipt = { ...binding, receiptHash, storedAt: now };
    await tx.store(record, receipt, bytes); return receipt;
  });
}
export async function retireMedia(store: MediaStore, rawId: unknown, operation: 'withdraw' | 'cancel' | 'erase') {
  const id = z.uuid().parse(rawId);
  return store.transaction(async tx => {
    const record = await tx.find(id); if (!record) mediaFail('media_not_found', 404);
    if (['cancelled', 'erased'].includes(record.state)) return { id, state: record.state, generation: record.generation };
    if (operation === 'cancel' && record.receipt) mediaFail('media_cancel_requires_unstored');
    const state = operation === 'erase' ? 'erased' : operation === 'cancel' ? 'cancelled' : 'withdrawn';
    if (state !== record.state) await tx.retire(id, state, record.generation + 1, state !== 'withdrawn');
    return { id, state, generation: record.generation + (state === record.state ? 0 : 1) };
  });
}
