import { z } from 'zod';
import { MEDIA_BYTES, MediaError, mediaFail, mediaUpload, type MediaDecoded } from './contracts';
import { commitMedia, preflightMedia, registerMedia, retireMedia, type MediaStore } from './service';

const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: {
  'cache-control': 'no-store', vary: 'Cookie, Authorization, x-capture-secret', 'x-content-type-options': 'nosniff',
} });
async function bounded(request: Request, max: number) {
  const declared = request.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > max)) mediaFail('media_body_limit', 413);
  if (!request.body) mediaFail('media_body_required', 400);
  const reader = request.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > max) { await reader.cancel(); mediaFail('media_body_limit', 413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, size);
}
/** Unregistered, disabled by default. Decoder must be separately hardened; no native decoder import. */
export function mediaHandlers(deps: { store: MediaStore; origins: readonly string[];
  captureAuthorized(request: Request): boolean | Promise<boolean>;
  ownerAuthorized(request: Request): Promise<Response | null>;
  decode(bytes: Buffer, mime: string): Promise<MediaDecoded>; enabled?: () => boolean; ownerEnabled?: () => boolean }) {
  const wrap = (method: string, owner: boolean, work: (request: Request, id: string) => Promise<unknown>) =>
    async (request: Request, id = '') => {
      try {
        if (request.method !== method) return respond({ error: 'method_not_allowed' }, 405);
        if (owner) { const denied = await deps.ownerAuthorized(request); if (denied) return denied; }
        else if (!await deps.captureAuthorized(request)) return respond({ error: 'unauthorised' }, 401);
        if (!(owner ? (deps.ownerEnabled ?? deps.enabled)?.() : deps.enabled?.())) return respond({ error: 'media_disabled' }, 503);
        return respond(await work(request, id));
      } catch (error) {
        if (error instanceof MediaError) return respond({ error: error.code }, error.status);
        if (error instanceof z.ZodError || error instanceof SyntaxError || error instanceof TypeError) return respond({ error: 'invalid_media' }, 400);
        return respond({ error: 'media_unavailable' }, 503);
      }
    };
  return {
    register: wrap('POST', false, async request => {
      if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') mediaFail('media_type_invalid', 415);
      const record = await registerMedia(deps.store, JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await bounded(request, 32000))), deps.origins);
      return { intentId: record.id, requestId: record.requestId, snapshotId: record.snapshotId,
        registrationHash: record.registrationHash, selectionHash: record.selectionHash, state: record.state,
        generation: record.generation, uploadUntil: record.uploadUntil };
    }),
    upload: wrap('PUT', false, async (request, id) => {
      const header = request.headers.get('x-media-upload');
      if (!header || header.length > 4096) mediaFail('invalid_media', 400);
      const metadata = mediaUpload.parse(JSON.parse(header));
      await preflightMedia(deps.store, id, metadata);
      const mime = request.headers.get('content-type');
      if (mime !== 'image/png' && mime !== 'image/jpeg') mediaFail('media_type_invalid', 415);
      const bytes = await bounded(request, MEDIA_BYTES);
      const decoded = await deps.decode(bytes, mime);
      if (decoded.mime !== mime) mediaFail('media_type_invalid', 415);
      return { state: 'stored', receipt: await commitMedia(deps.store, id, metadata, bytes, decoded) };
    }),
    status: wrap('GET', false, async (_, id) => deps.store.transaction(async tx => {
      const record = await tx.find(z.uuid().parse(id)); if (!record) mediaFail('media_not_found', 404);
      return { intentId: record.id, state: record.state, generation: record.generation,
        requestId: record.requestId, snapshotId: record.snapshotId, receipt: record.receipt };
    })),
    withdraw: wrap('POST', true, (_, id) => retireMedia(deps.store, id, 'withdraw')),
    cancel: wrap('POST', true, (_, id) => retireMedia(deps.store, id, 'cancel')),
    erase: wrap('DELETE', true, (_, id) => retireMedia(deps.store, id, 'erase')),
  };
}
