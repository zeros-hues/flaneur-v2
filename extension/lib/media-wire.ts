// Prepared contract bridge only. No listener, transport, permission or acquisition side effects.
import { payloadHash, validateCapture, type CaptureEnvelope } from './capture-v2';

export interface WireSelection { version: 1; path: number[]; src: string; resolvedUrl: string }
export interface WireRegistration { version: 1; intentId: string; captureRequestId: string;
  parentPayloadHash: string; snapshotContentHash: string; selection: WireSelection; selectedAt: string }
export interface PreparedMedia { envelope: CaptureEnvelope; localPayloadHash: string;
  registration: WireRegistration; registrationHash: string; selectionHash: string }
const fail = (): never => { throw new Error('MEDIA_WIRE_INVALID'); };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest = /^[a-f0-9]{64}$/;
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  return value as Record<string, unknown>;
};
function exact(value: unknown, keys: string[]) {
  const row = object(value);
  if (Object.keys(row).length !== keys.length || keys.some(key => !Object.hasOwn(row, key))) fail();
  return row;
}
// Mirrors the server's existing canonical domain, not the local queue JSON encoding.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
export async function wireDigest(value: string | Uint8Array) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}
const contractHash = (domain: string, value: unknown) => wireDigest(`${domain}\0${canonical(value)}`);
function timestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) || !Number.isFinite(Date.parse(value))) return fail();
  return new Date(value).toISOString();
}
function resource(value: unknown) {
  if (typeof value !== 'string' || value.length > 8000) return fail();
  let url: URL; try { url = new URL(value); } catch { return fail(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) fail();
  return { value, origin: url.origin };
}
/** reviewedOrigins must come from trusted configuration, never a page message.
 * Caller must separately prove a current user gesture and cleaned-DOM IMG binding.
 * This function validates wire data; it grants no resource or sender authority.
 */
export async function prepareMediaWire(rawParent: unknown, rawSelection: unknown, intentId: string,
  selectedAt: string, reviewedOrigins: readonly string[]): Promise<PreparedMedia> {
  const envelope = validateCapture(rawParent);
  if (envelope.adapterId !== 'linkedin' || envelope.kind !== 'social_post' || !uuid.test(intentId)) fail();
  const input = exact(rawSelection, ['version', 'path', 'src', 'resolvedUrl']);
  if (input.version !== 1 || !Array.isArray(input.path) || input.path.length < 1 || input.path.length > 64 ||
    input.path.some(index => !Number.isInteger(index) || index < 0 || index > 4095)) fail();
  const src = resource(input.src), resolved = resource(input.resolvedUrl);
  if (src.value !== resolved.value || !reviewedOrigins.includes(src.origin)) fail();
  const selection: WireSelection = { version: 1, path: [...input.path as number[]], src: src.value, resolvedUrl: resolved.value };
  const registration: WireRegistration = { version: 1, intentId: intentId.toLowerCase(), captureRequestId: envelope.requestId,
    parentPayloadHash: await wireDigest(canonical(envelope)), snapshotContentHash: await wireDigest(envelope.html),
    selection, selectedAt: timestamp(selectedAt) };
  return { envelope, localPayloadHash: await payloadHash(envelope), registration,
    registrationHash: await contractHash('media-registration-v1', registration),
    selectionHash: await contractHash('media-selection-v1', selection) };
}
/** Returns true only for a complete matching stored-byte receipt. Caller still must
 * atomically recheck journal state/generation before deleting its local Blob.
 * Native image decoding remains the server's responsibility.
 */
export async function verifyMediaWireReceipt(prepared: PreparedMedia, snapshotId: string, rawUpload: unknown,
  bytes: Uint8Array, mime: string, rawReceipt: unknown): Promise<boolean> {
  try {
    if (!uuid.test(snapshotId) || bytes.byteLength < 1 || bytes.byteLength > 2_000_000) return false;
    const upload = exact(rawUpload, ['version', 'expectedGeneration', 'acquiredAt', 'method']);
    if (upload.version !== 1 || !Number.isInteger(upload.expectedGeneration) || Number(upload.expectedGeneration) < 1 ||
      Number(upload.expectedGeneration) > 2147483646 || upload.method !== 'linked-image-response') return false;
    const receipt = exact(rawReceipt, ['byteHash', 'byteLength', 'mime', 'width', 'height', 'validation', 'intentId',
      'requestId', 'snapshotId', 'registrationHash', 'selectionHash', 'acquiredAt', 'method', 'receiptHash', 'storedAt']);
    const fresh = await prepareMediaWire(prepared.envelope, prepared.registration.selection, prepared.registration.intentId,
      prepared.registration.selectedAt, [resource(prepared.registration.selection.src).origin]);
    if (canonical(fresh) !== canonical(prepared)) return false;
    if (receipt.intentId !== prepared.registration.intentId || receipt.requestId !== prepared.envelope.requestId ||
      receipt.snapshotId !== snapshotId || receipt.registrationHash !== prepared.registrationHash || receipt.selectionHash !== prepared.selectionHash ||
      receipt.acquiredAt !== timestamp(upload.acquiredAt) || receipt.method !== upload.method || receipt.mime !== mime ||
      !['image/png', 'image/jpeg'].includes(mime) || receipt.byteLength !== bytes.byteLength || receipt.byteHash !== await wireDigest(bytes) ||
      typeof receipt.receiptHash !== 'string' || !digest.test(receipt.receiptHash) ||
      typeof receipt.validation !== 'string' || !receipt.validation.length || receipt.validation.length > 128 ||
      !Number.isInteger(receipt.width) || !Number.isInteger(receipt.height) || Number(receipt.width) < 1 || Number(receipt.height) < 1 ||
      Number(receipt.width) * Number(receipt.height) > 16_000_000) return false;
    timestamp(receipt.storedAt);
    const { receiptHash, storedAt: _storedAt, ...binding } = receipt;
    return await contractHash('media-receipt-v1', binding) === receiptHash;
  } catch { return false; }
}
