import type { ExportTable } from '../export/v2';
import { hashBytes, hashContract, mediaReceipt, mediaRegistration, MEDIA_BYTES } from './contracts';
import { verifyMediaSelection } from './selection';
const table = (name: string, fields: [string, string, boolean?][], key: string): ExportTable => ({ name, primaryKey: [key],
  columns: fields.map(([name, type, nullable = false]) => ({ name, type, nullable })) });
export const EXPORT_MEDIA_CATALOG = [
  table('snapshot_media_intent', [['id','uuid'],['capture_request_id','uuid'],['snapshot_id','uuid'],['encounter_id','uuid'],
    ['parent_hash','text'],['content_hash','text'],['registration_hash','text'],['selection_hash','text'],
    ['selected_at','timestamp with time zone'],['registered_at','timestamp with time zone']], 'id'),
  table('snapshot_media_state', [['intent_id','uuid'],['state','text'],['generation','integer'],
    ['upload_until','timestamp with time zone'],['selection','jsonb',true]], 'intent_id'),
  table('snapshot_media_receipt', [['intent_id','uuid'],['body','jsonb'],['byte_hash','text'],['byte_length','integer']], 'intent_id'),
  table('snapshot_media_payload', [['intent_id','uuid'],['bytes','bytea']], 'intent_id'),
];
type Exported = ExportTable & { rows: (string | null)[][] };
function invalid(): never { throw new Error('EXPORT_MEDIA_INCOMPLETE'); }
const date = (value: string | null | undefined) => { const t = Date.parse(value ?? ''); if (!Number.isFinite(t)) invalid(); return new Date(t).toISOString(); };
/** Checks all binary references before a complete v5 document can be returned. No URL fetching/decoding. */
export function verifyExportMedia(tables: Exported[]) {
  function rows(name: string, key: string) {
    const t = tables.find(t => t.name === name); if (!t) return invalid();
    return new Map(t.rows.map(row => {
      const value = Object.fromEntries(t.columns.map((c, i) => [c.name, row[i]!])) as Record<string, string | null>;
      if (!value[key]) invalid(); return [value[key]!, value];
    }));
  }
  const intents = rows('snapshot_media_intent','id'), states = rows('snapshot_media_state','intent_id');
  const receipts = rows('snapshot_media_receipt','intent_id'), payloads = rows('snapshot_media_payload','intent_id');
  const captures = rows('capture_request','id'), snapshots = rows('snapshot','id'), encounters = rows('encounter','id');
  for (const set of [states, receipts, payloads]) for (const id of set.keys()) if (!intents.has(id)) invalid();
  for (const [id, intent] of intents) {
    const state = states.get(id), capture = captures.get(intent.capture_request_id!), snapshot = snapshots.get(intent.snapshot_id!);
    const encounter = encounters.get(intent.encounter_id!);
    if (!state || !capture || !snapshot || !encounter || capture.snapshot_id !== intent.snapshot_id ||
      capture.encounter_id !== intent.encounter_id || encounter.snapshot_id !== intent.snapshot_id ||
      capture.payload_hash !== intent.parent_hash || snapshot.content_hash !== intent.content_hash) invalid();
    for (const field of ['parent_hash','content_hash','registration_hash','selection_hash'])
      if (!/^[a-f0-9]{64}$/.test(intent[field] ?? '')) invalid();
    const registeredAt = date(intent.registered_at), until = date(state.upload_until), generation = Number(state.generation);
    if (Date.parse(until) !== Date.parse(registeredAt) + 24 * 3600_000 || !Number.isInteger(generation) || generation < 1 ||
      !['registered','stored','withdrawn','cancelled','erased'].includes(state.state ?? '')) invalid();
    if ((['registered','stored'].includes(state.state!) && generation !== 1) ||
      (['withdrawn','cancelled','erased'].includes(state.state!) && generation < 2)) invalid();
    if (state.selection !== null) {
      const input = mediaRegistration.parse({ version: 1, intentId: id, captureRequestId: intent.capture_request_id,
        parentPayloadHash: intent.parent_hash, snapshotContentHash: intent.content_hash,
        selectedAt: date(intent.selected_at), selection: JSON.parse(state.selection!) });
      if (hashContract('media-registration-v1', input) !== intent.registration_hash ||
        hashContract('media-selection-v1', input.selection) !== intent.selection_hash) invalid();
      const hex = snapshot.content_gzip;
      if (!hex || !/^\\x(?:[a-f0-9]{2})+$/.test(hex)) invalid();
      verifyMediaSelection({ requestId: intent.capture_request_id!, snapshotId: intent.snapshot_id!, encounterId: intent.encounter_id!,
        payloadHash: intent.parent_hash!, contentHash: intent.content_hash!, contentGzip: Buffer.from(hex.slice(2),'hex'),
        sourceUrl: capture.source_url!, receivedAt: registeredAt, active: true, enrolled: true }, input,
      [new URL(input.selection.resolvedUrl).origin]);
    } else if (!['erased','cancelled'].includes(state.state!)) invalid();
    const r = receipts.get(id), p = payloads.get(id);
    if ((state.state === 'stored' && (!r || !p)) || (state.state === 'withdrawn' && !!r !== !!p) ||
      (['registered','cancelled'].includes(state.state!) && (r || p)) || (state.state === 'erased' && p) ||
      (['erased','cancelled'].includes(state.state!) && state.selection !== null)) invalid();
    if (r) {
      const receipt = mediaReceipt.parse(JSON.parse(r.body!));
      const { receiptHash, storedAt, ...binding } = receipt;
      if (receipt.intentId !== id || receipt.requestId !== intent.capture_request_id || receipt.snapshotId !== intent.snapshot_id ||
        receipt.registrationHash !== intent.registration_hash || receipt.selectionHash !== intent.selection_hash ||
        receipt.byteHash !== r.byte_hash || receipt.byteLength !== Number(r.byte_length) ||
        hashContract('media-receipt-v1', binding) !== receiptHash || Date.parse(storedAt) < Date.parse(registeredAt) || Date.parse(storedAt) > Date.parse(until)) invalid();
      if (p) {
        const hex = p.bytes;
        if (!hex || hex.length > MEDIA_BYTES * 2 + 2 || !/^\\x(?:[a-f0-9]{2})+$/.test(hex)) invalid();
        const bytes = Buffer.from(hex.slice(2), 'hex');
        if (bytes.length !== receipt.byteLength || hashBytes(bytes) !== receipt.byteHash) invalid();
      }
    } else if (p) invalid();
  }
}
