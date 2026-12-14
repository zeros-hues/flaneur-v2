import { createHash } from 'node:crypto';
import { z } from 'zod';
import { canonical } from '../migration/batch';

export const MEDIA_CONTRACT = 'selected-image-preservation-v1';
export const MEDIA_BYTES = 2_000_000;
export const MEDIA_PIXELS = 16_000_000;
export const hashBytes = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export const hashContract = (domain: string, value: unknown) => hashBytes(`${domain}\0${canonical(value)}`);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const resource = z.url().max(8000).refine(value => {
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
});
export const mediaSelection = z.strictObject({ version: z.literal(1),
  path: z.array(z.number().int().min(0).max(4095)).min(1).max(64), src: resource, resolvedUrl: resource,
}).refine(value => value.src === value.resolvedUrl);
const timestamp = z.iso.datetime().transform(value => new Date(value).toISOString());
export const mediaRegistration = z.strictObject({ version: z.literal(1), intentId: z.uuid().transform(value => value.toLowerCase()), captureRequestId: z.uuid().transform(value => value.toLowerCase()),
  parentPayloadHash: digest, snapshotContentHash: digest, selection: mediaSelection, selectedAt: timestamp,
});
export const mediaUpload = z.strictObject({ version: z.literal(1), expectedGeneration: z.number().int().min(1).max(2147483646),
  acquiredAt: timestamp, method: z.literal('linked-image-response'),
});
export const mediaDecoded = z.strictObject({ byteHash: digest, byteLength: z.number().int().min(1).max(MEDIA_BYTES),
  mime: z.enum(['image/png', 'image/jpeg']), width: z.number().int().min(1).max(MEDIA_PIXELS),
  height: z.number().int().min(1).max(MEDIA_PIXELS), validation: z.string().min(1).max(128),
}).refine(value => value.width * value.height <= MEDIA_PIXELS);
export type MediaRegistration = z.infer<typeof mediaRegistration>;
export type MediaUpload = z.infer<typeof mediaUpload>;
export type MediaDecoded = z.infer<typeof mediaDecoded>;
export type MediaState = 'registered' | 'stored' | 'withdrawn' | 'cancelled' | 'erased';
export interface MediaParent { requestId: string; snapshotId: string; encounterId: string; payloadHash: string;
  contentHash: string; contentGzip: Buffer; sourceUrl: string; receivedAt: string; active: boolean; enrolled: boolean }
export interface MediaReceipt extends MediaDecoded { intentId: string; requestId: string; snapshotId: string;
  registrationHash: string; selectionHash: string; acquiredAt: string; method: 'linked-image-response';
  receiptHash: string; storedAt: string }
export const mediaReceipt = mediaDecoded.safeExtend({ intentId: z.uuid(), requestId: z.uuid(), snapshotId: z.uuid(),
  registrationHash: digest, selectionHash: digest, acquiredAt: timestamp, method: z.literal('linked-image-response'),
  receiptHash: digest, storedAt: timestamp });
export interface MediaRecord { id: string; requestId: string; snapshotId: string; encounterId: string;
  parentHash: string; contentHash: string; registrationHash: string; selectionHash: string;
  selectedAt: string; registeredAt: string; uploadUntil: string; generation: number; state: MediaState;
  selection: MediaRegistration['selection'] | null; receipt: MediaReceipt | null }
export class MediaError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
export function mediaFail(code: string, status = 409): never { throw new MediaError(code, status); }
