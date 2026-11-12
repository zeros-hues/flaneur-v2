import { inputFingerprint } from "./fingerprint";

export const TEXT_NORMALIZER_VERSION = "linkedin-captured-text-v1";
export const WEB_NORMALIZER_VERSION = 'web-captured-text-v1';
export const POST_NORMALIZER_VERSION = 'linkedin-post-captured-text-v2';
// New profile snapshots opt in; the emitted text remains identical to v1.
export const PROFILE_NORMALIZER_VERSION = 'linkedin-profile-row-text-v2';
export const GROUPED_PROFILE_NORMALIZER_VERSION = 'linkedin-profile-group-text-v3';
export const captureKind = (adapterId: string, captureType: string): 'profile_page' | 'social_post' | 'article' =>
  adapterId === 'web' ? 'article' : captureType === 'profile' ? 'profile_page' : 'social_post';
export const normalizerVersion = (kind: string) => kind === 'article' ? WEB_NORMALIZER_VERSION : TEXT_NORMALIZER_VERSION;
/** Snapshot marker pins new posts without invalidating older immutable evidence. */
export const captureNormalizerVersion = (kind: string, parserVersion?: string) =>
  kind === 'social_post' && parserVersion === POST_NORMALIZER_VERSION ? POST_NORMALIZER_VERSION :
  kind === 'profile_page' && [PROFILE_NORMALIZER_VERSION, GROUPED_PROFILE_NORMALIZER_VERSION].includes(parserVersion ?? '') ? parserVersion! : normalizerVersion(kind);
export const supportedNormalizer = (kind: string, version: string) =>
  version === normalizerVersion(kind) || (kind === 'social_post' && version === POST_NORMALIZER_VERSION) ||
  (kind === 'profile_page' && [PROFILE_NORMALIZER_VERSION, GROUPED_PROFILE_NORMALIZER_VERSION].includes(version));
export const FIELD_EXTRACTOR_VERSION = "linkedin-field-evidence-v1";
export const fieldExtractorVersion = (version: string) => version.split(':')[0] === GROUPED_PROFILE_NORMALIZER_VERSION ?
  'linkedin-field-evidence-v3' : version.split(':')[0] === PROFILE_NORMALIZER_VERSION ?
  'linkedin-field-evidence-v2' : FIELD_EXTRACTOR_VERSION;
export function parseFingerprint(input: { contentHash: string; sourceUrl: string;
  kind: "profile_page" | "social_post" | "article"; adapterId: string; identityObservationId?: string | null; textNormalizerVersion?: string }) {
  const version=input.textNormalizerVersion??normalizerVersion(input.kind);
  if(!supportedNormalizer(input.kind,version))throw new Error('UNSUPPORTED_CAPTURE_NORMALIZER');
  return inputFingerprint({ contentHash: input.contentHash, sourceUrl: input.sourceUrl,
    kind: input.kind, adapterId: input.adapterId, identityObservationId: input.identityObservationId ?? null },
  { parser: `${fieldExtractorVersion(version)}:${version}` });
}
