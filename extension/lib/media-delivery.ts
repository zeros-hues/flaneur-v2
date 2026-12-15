// Pure HTTPS transport helpers for selected-image acquisition and server media routes.
// No global URL, secret, permission or background registration side effects.
import type { MediaMime, MediaUploadMetadata } from "./media-journal";
import { verifyMediaWireReceipt, wireDigest, type PreparedMedia } from "./media-wire";

export const MEDIA_MAX_BYTES = 2_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMEOUT_MS = 15_000;

export interface AcquiredImage {
  blob: Blob;
  byteHash: string;
  mime: MediaMime;
}

export type MediaRegisterDelivery =
  | { state: "registered"; intentId: string; snapshotId: string; generation: number; remoteState: "registered" | "stored" }
  | { state: "retry" | "blocked" | "unavailable" | "failed"; code: string };

export type MediaUploadDelivery =
  | { state: "stored"; receipt: unknown }
  | { state: "retry" | "blocked" | "unavailable" | "failed"; code: string };

function isHttpsEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}

function parseMime(header: string | null): MediaMime | null {
  const base = header?.split(";")[0]?.trim().toLowerCase();
  if (base === "image/png" || base === "image/jpeg") return base;
  return null;
}

async function readErrorCode(response: Response): Promise<string | null> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return null;
}

async function readBoundedBytes(response: Response, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = response.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit)) {
    throw new Error("MEDIA_BODY_LIMIT");
  }
  if (!response.body) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < 1 || buffer.byteLength > limit) throw new Error("MEDIA_BODY_LIMIT");
    return new Uint8Array(buffer);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        throw new Error("MEDIA_BODY_LIMIT");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total < 1) throw new Error("MEDIA_BODY_EMPTY");
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Acquires bytes strictly from a reviewed HTTPS origin without ambient credentials or redirects. */
export async function fetchReviewedImage(
  src: string,
  reviewedOrigins: readonly string[],
  transport: typeof fetch = fetch,
): Promise<AcquiredImage> {
  if (!reviewedOrigins.length) throw new Error("MEDIA_ORIGIN_UNREVIEWED");
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    throw new Error("MEDIA_URL_INVALID");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("MEDIA_URL_INVALID");
  }
  if (!reviewedOrigins.includes(url.origin)) {
    throw new Error("MEDIA_ORIGIN_UNREVIEWED");
  }
  const response = await transport(url.href, {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401 || response.status === 403) throw new Error("MEDIA_RESOURCE_AUTH_REQUIRED");
  if (!response.ok) throw new Error("MEDIA_RESOURCE_UNAVAILABLE");
  const mime = parseMime(response.headers.get("content-type"));
  if (!mime) throw new Error("MEDIA_RESOURCE_TYPE_INVALID");
  const bytes = await readBoundedBytes(response, MEDIA_MAX_BYTES);
  const byteHash = await wireDigest(bytes);
  return { blob: new Blob([bytes], { type: mime }), byteHash, mime };
}

/** Registers a frozen media selection against the server's /api/media/v1/register route. */
export async function sendMediaRegister(
  prepared: PreparedMedia,
  endpoint: string,
  secret: string | null,
  transport: typeof fetch = fetch,
): Promise<MediaRegisterDelivery> {
  if (!isHttpsEndpoint(endpoint)) return { state: "blocked", code: "HTTPS_REQUIRED" };
  if (!secret) return { state: "blocked", code: "AUTH_REQUIRED" };
  const response = await transport(endpoint, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: { "content-type": "application/json", "x-capture-secret": secret },
    body: JSON.stringify(prepared.registration),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) return { state: "blocked", code: "AUTH_REJECTED" };
  if (response.status === 403) {
    const code = await readErrorCode(response);
    return code === "media_parent_unavailable"
      ? { state: "unavailable", code: "MEDIA_PARENT_UNAVAILABLE" }
      : { state: "blocked", code: "AUTH_REJECTED" };
  }
  if (response.status === 410) return { state: "unavailable", code: "MEDIA_GONE" };
  if (response.status === 409) return { state: "failed", code: "MEDIA_CONFLICT" };
  if (response.status === 404 || response.status === 405 || response.status === 429 || response.status >= 500) {
    return { state: "retry", code: "MEDIA_SERVER_UNAVAILABLE" };
  }
  if (!response.ok) return { state: "failed", code: "MEDIA_REJECTED" };

  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body !== "object" || body === null ||
    !("intentId" in body) || body.intentId !== prepared.registration.intentId ||
    !("requestId" in body) || body.requestId !== prepared.envelope.requestId ||
    !("snapshotId" in body) || typeof body.snapshotId !== "string" || !UUID.test(body.snapshotId) ||
    !("registrationHash" in body) || body.registrationHash !== prepared.registrationHash ||
    !("selectionHash" in body) || body.selectionHash !== prepared.selectionHash ||
    !("state" in body) || (body.state !== "registered" && body.state !== "stored") ||
    !("generation" in body) || typeof body.generation !== "number" || !Number.isInteger(body.generation) || body.generation < 1
  ) {
    return { state: "retry", code: "INVALID_REGISTER_ACK" };
  }
  return {
    state: "registered",
    intentId: body.intentId,
    snapshotId: body.snapshotId,
    generation: body.generation,
    remoteState: body.state,
  };
}

/** Uploads verified image bytes and validates the returned receipt before returning stored. */
export async function sendMediaUpload(
  prepared: PreparedMedia,
  snapshotId: string,
  upload: MediaUploadMetadata,
  bytes: Uint8Array,
  mime: MediaMime,
  endpoint: string,
  secret: string | null,
  transport: typeof fetch = fetch,
): Promise<MediaUploadDelivery> {
  if (!isHttpsEndpoint(endpoint)) return { state: "blocked", code: "HTTPS_REQUIRED" };
  if (!secret) return { state: "blocked", code: "AUTH_REQUIRED" };
  if (bytes.byteLength < 1 || bytes.byteLength > MEDIA_MAX_BYTES) {
    return { state: "failed", code: "MEDIA_BODY_LIMIT" };
  }
  const copy = new Uint8Array(bytes);
  const response = await transport(endpoint, {
    method: "PUT",
    credentials: "omit",
    redirect: "error",
    headers: {
      "content-type": mime,
      "x-capture-secret": secret,
      "x-media-upload": JSON.stringify(upload),
    },
    body: copy,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) return { state: "blocked", code: "AUTH_REJECTED" };
  if (response.status === 403) {
    const code = await readErrorCode(response);
    return code === "media_parent_unavailable"
      ? { state: "unavailable", code: "MEDIA_PARENT_UNAVAILABLE" }
      : { state: "blocked", code: "AUTH_REJECTED" };
  }
  if (response.status === 410) return { state: "unavailable", code: "MEDIA_GONE" };
  if (response.status === 409) return { state: "failed", code: "MEDIA_CONFLICT" };
  if (response.status === 404 || response.status === 405 || response.status === 429 || response.status >= 500) {
    return { state: "retry", code: "MEDIA_SERVER_UNAVAILABLE" };
  }
  if (!response.ok) return { state: "failed", code: "MEDIA_REJECTED" };

  const body: unknown = await response.json().catch(() => null);
  if (typeof body !== "object" || body === null || !("state" in body) || body.state !== "stored" || !("receipt" in body)) {
    return { state: "retry", code: "INVALID_UPLOAD_ACK" };
  }
  const verified = await verifyMediaWireReceipt(prepared, snapshotId, upload, copy, mime, body.receipt);
  if (!verified) return { state: "retry", code: "INVALID_MEDIA_RECEIPT" };
  return { state: "stored", receipt: body.receipt };
}
