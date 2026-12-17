// Pure server configuration parser for default-off media routes.
// Never reads process.env directly, touches files, or creates connections.
import { z } from 'zod';
import { mediaCaptureWindow, type MediaCaptureWindow } from './capture-enrollment';

const uuidSchema = z.uuid().transform(value => value.toLowerCase());

const decoderBindingSchema = z.strictObject({
  version: z.literal(1),
  contract: z.literal('media-decoder-package-v1'),
  manifestHash: z.string().regex(/^[a-f0-9]{64}$/),
  platform: z.string().min(1).max(64),
  arch: z.string().min(1).max(64),
  libc: z.enum(['glibc', 'musl']).nullable(),
  nodeAbi: z.string().min(1).max(32),
  sharpVersion: z.literal('0.35.4'),
  fileCount: z.number().int().min(3).max(2048),
});

export interface MediaRuntimeConfig {
  readonly captureEnabled: boolean;
  readonly ownerEnabled: boolean;
  readonly enrollmentId: string | null;
  readonly origins: readonly string[];
}

export type DecoderBinding = Readonly<z.infer<typeof decoderBindingSchema>>;

function parseOrigins(raw: string | undefined): readonly string[] | null {
  if (!raw || !raw.trim()) return Object.freeze([]);
  const parsed: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) return null;
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return null;
    }
    if (url.protocol !== 'https:' || url.origin !== trimmed || url.username || url.password) {
      return null;
    }
    if (!parsed.includes(trimmed)) parsed.push(trimmed);
  }
  return Object.freeze(parsed);
}

/** Fail-closed parser: both capture and owner media gates default off. */
export function parseMediaRuntimeConfig(
  env: Readonly<Record<string, string | undefined>>,
): MediaRuntimeConfig {
  const wantCapture = env.MEDIA_PRESERVATION_ENABLED === 'true';
  const wantOwner = env.MEDIA_OWNER_ENABLED === 'true';
  const idResult = uuidSchema.safeParse(env.MEDIA_PRESERVATION_ENROLLMENT_ID?.trim());
  if (!idResult.success) {
    return Object.freeze({
      captureEnabled: false,
      ownerEnabled: false,
      enrollmentId: null,
      origins: Object.freeze([]),
    });
  }
  const origins = parseOrigins(env.MEDIA_PRESERVATION_ORIGINS);
  const validCapture = wantCapture && origins !== null && origins.length > 0;
  return Object.freeze({
    captureEnabled: validCapture,
    ownerEnabled: wantOwner,
    enrollmentId: idResult.data,
    origins: validCapture ? origins : Object.freeze([]),
  });
}

export function parseDecoderBinding(raw: unknown): DecoderBinding | null {
  const parsed = decoderBindingSchema.safeParse(raw);
  return parsed.success ? Object.freeze(parsed.data) : null;
}

/** Server-only one-permalink <=30m fresh capture enrollment window parser.
 * Defaults strictly off; never wired into /api/capture/v2 without explicit trial approval.
 */
export function parseMediaCaptureWindow(
  env: Readonly<Record<string, string | undefined>>,
): MediaCaptureWindow | null {
  if (env.MEDIA_CAPTURE_ENROLLMENT_ENABLED !== 'true') return null;
  return mediaCaptureWindow({
    enabled: true,
    id: env.MEDIA_PRESERVATION_ENROLLMENT_ID?.trim(),
    sourceUrl: env.MEDIA_CAPTURE_ENROLLMENT_SOURCE_URL?.trim(),
    from: env.MEDIA_CAPTURE_ENROLLMENT_FROM?.trim(),
    until: env.MEDIA_CAPTURE_ENROLLMENT_UNTIL?.trim(),
  });
}
