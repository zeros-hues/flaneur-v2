// A1 executable specification. Injected transaction/selection proof only; no SQL/routes/auth wiring.
import { createHash } from 'node:crypto';
const fail = code => { throw new Error(code); };
const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object'
  ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value);
export const hash = value => createHash('sha256').update(typeof value === 'string' ? value : canonical(value)).digest('hex');
export const byteHash = bytes => createHash('sha256').update(bytes).digest('hex');
const active = parent => { if (!parent?.active || !parent.enrolled) fail('MEDIA_PARENT_UNAVAILABLE'); };

export async function registerModel(store, request) {
  return store.transaction(async tx => {
    const parent = await tx.parent(request.parentRequestId); active(parent);
    if (request.parentPayloadHash !== parent.payloadHash || request.snapshotContentHash !== parent.contentHash)
      fail('MEDIA_PARENT_BINDING_CONFLICT');
    // Production port MUST re-resolve locator/attributes against actual stored HTML.
    if (!await tx.selectionBound(parent, request.selection)) fail('MEDIA_SELECTION_UNBOUND');
    const fingerprint = hash({ domain: 'media-registration-draft-v1', request });
    const existing = await tx.byId(request.intentId);
    if (existing) {
      if (['cancelled', 'erased'].includes(existing.state)) fail('MEDIA_GONE');
      if (existing.fingerprint !== fingerprint) fail('MEDIA_INTENT_CONFLICT');
      return existing;
    }
    if (await tx.byParent(parent.requestId)) fail('MEDIA_PARENT_ALREADY_HAS_INTENT');
    const row = { id: request.intentId, requestId: parent.requestId, snapshotId: parent.snapshotId,
      fingerprint, selectionHash: hash(request.selection), generation: 1, state: 'registered', receipt: null, bytes: null };
    await tx.put(row); return row;
  });
}

export async function commitModel(store, id, expectedGeneration, validated) {
  // Represents output of an independently bounded decoder, NOT client assertions.
  if (!Buffer.isBuffer(validated.bytes) || byteHash(validated.bytes) !== validated.byteHash) fail('MEDIA_BYTES_MISMATCH');
  const receiptFingerprint = hash({ domain: 'media-commit-draft-v1', byteHash: validated.byteHash,
    mime: validated.mime, width: validated.width, height: validated.height, acquiredAt: validated.acquiredAt });
  return store.transaction(async tx => {
    const row = await tx.byId(id);
    if (!row || ['cancelled', 'erased'].includes(row.state)) fail('MEDIA_GONE');
    if (row.generation !== expectedGeneration) fail('MEDIA_STALE_GENERATION');
    active(await tx.parent(row.requestId));
    if (row.state === 'stored') {
      if (row.receipt.fingerprint !== receiptFingerprint) fail('MEDIA_BYTES_CONFLICT');
      return row; // lost-ack replay, never another attachment
    }
    if (row.state !== 'registered') fail('MEDIA_NOT_WRITABLE');
    const receipt = { intentId: row.id, requestId: row.requestId, snapshotId: row.snapshotId,
      selectionHash: row.selectionHash, byteHash: validated.byteHash, fingerprint: receiptFingerprint };
    const stored = { ...row, state: 'stored', receipt, bytes: Buffer.from(validated.bytes) };
    await tx.put(stored); return stored;
  });
}

export async function retireModel(store, id, operation) {
  if (!['withdraw', 'erase', 'cancel'].includes(operation)) fail('MEDIA_OPERATION_INVALID');
  return store.transaction(async tx => {
    const row = await tx.byId(id); if (!row) fail('MEDIA_GONE');
    if (['erased', 'cancelled'].includes(row.state)) return row;
    if (operation === 'cancel' && row.receipt) fail('MEDIA_CANCEL_REQUIRES_UNSTORED');
    const state = operation === 'erase' ? 'erased' : operation === 'cancel' ? 'cancelled' : 'withdrawn';
    // Terminal metadata fence and byte erasure must commit together in real storage.
    if (row.state === state) return row;
    const retired = { ...row, state, generation: row.generation + 1,
      bytes: state === 'withdrawn' ? row.bytes : null };
    await tx.put(retired); return retired;
  });
}

export function exportModel(rows, maxBytes) {
  // Media-fragment specification only. NOT a complete notebook export/version.
  const exported = rows.map(row => {
    if (row.receipt && !['cancelled', 'erased'].includes(row.state)) {
      if (!Buffer.isBuffer(row.bytes) || byteHash(row.bytes) !== row.receipt.byteHash) fail('MEDIA_EXPORT_INCOMPLETE');
    } else if (row.bytes !== null) fail('MEDIA_EXPORT_STATE_INVALID');
    return { ...row, bytes: row.bytes?.toString('hex') ?? null };
  });
  const result = JSON.stringify({ format: 'synthetic-media-fragment', rows: exported });
  if (Buffer.byteLength(result) > maxBytes) fail('MEDIA_EXPORT_SIZE_LIMIT');
  return result;
}
