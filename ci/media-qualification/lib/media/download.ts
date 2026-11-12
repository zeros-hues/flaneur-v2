import { z } from 'zod';
import { MEDIA_BYTES, hashBytes, hashContract, mediaReceipt, MediaError, mediaFail } from './contracts';
import type { MediaStore } from './service';

/** Owner read guard only. Unregistered/default-off; never accepts capture credentials itself. */
export function mediaOriginalDownload(deps: { store: MediaStore;
  authorize(request: Request): Promise<Response | null>; enabled?: () => boolean }) {
  const headers = { 'cache-control': 'private, no-store', vary: 'Cookie, Authorization', 'x-content-type-options': 'nosniff' };
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
  return async (request: Request, rawId: string) => {
    if (request.method !== 'GET') return fail('method_not_allowed',405);
    try { const denied = await deps.authorize(request); if (denied) return denied; }
    catch { return fail('media_unavailable',503); }
    if (!deps.enabled?.()) return fail('media_disabled',503);
    const id = z.uuid().safeParse(rawId); if (!id.success) return fail('invalid_media',400);
    try {
      const result = await deps.store.transaction(async tx => {
        const record = await tx.find(id.data.toLowerCase()); if (!record) mediaFail('media_not_found',404);
        if (['cancelled','erased'].includes(record.state)) mediaFail('media_gone',410);
        if (!record.receipt) mediaFail('media_not_found',404);
        // Archived parent/withdrawn media are owner history, not live retrieval eligibility.
        const receipt = mediaReceipt.parse(record.receipt), bytes = await tx.payload(record.id);
        const { receiptHash, storedAt: _storedAt, ...binding } = receipt;
        if (!bytes || bytes.length>MEDIA_BYTES || bytes.length!==receipt.byteLength || hashBytes(bytes)!==receipt.byteHash ||
          receipt.intentId!==record.id || receipt.requestId!==record.requestId || receipt.snapshotId!==record.snapshotId ||
          receipt.registrationHash!==record.registrationHash || receipt.selectionHash!==record.selectionHash ||
          hashContract('media-receipt-v1',binding)!==receiptHash) throw new Error('MEDIA_ORIGINAL_CORRUPT');
        return { bytes: new Uint8Array(bytes), mime: receipt.mime };
      });
      const extension = result.mime==='image/png'?'png':'jpg';
      return new Response(result.bytes, { headers: { ...headers, 'content-type': result.mime,
        'content-length': String(result.bytes.length), 'content-disposition': `attachment; filename="flaneur-image-${id.data.toLowerCase()}.${extension}"` } });
    } catch(error) {
      if(error instanceof MediaError)return fail(error.code,error.status);
      return fail('media_unavailable',503);
    }
  };
}
