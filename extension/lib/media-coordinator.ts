// Default-off durable media coordinator for Chrome MV3 extension workers.
// While disabled (or with empty reviewedOrigins), fails closed without storage or network access.
import { linkedinPage, type CaptureEnvelope } from "./capture-v2";
import {
  fetchReviewedImage,
  sendMediaRegister,
  sendMediaUpload,
  type AcquiredImage,
  type MediaRegisterDelivery,
  type MediaUploadDelivery,
} from "./media-delivery";
import {
  summarizeMediaEntry,
  type MediaJournalStore,
  type MediaJournalSummary,
  type MediaMime,
  type MediaUploadMetadata,
} from "./media-journal";
import { prepareMediaWire, wireDigest, type PreparedMedia } from "./media-wire";

export interface MediaSenderScope {
  extensionId: string;
  url: string;
  frameId: number;
  documentId: string;
}

export interface MediaParentCoordinator {
  accept(envelope: CaptureEnvelope): Promise<unknown>;
  pump(): Promise<unknown>;
  hasReceipt(requestId: string): Promise<boolean>;
}

export interface MediaRemoteTransport {
  register(prepared: PreparedMedia): Promise<MediaRegisterDelivery>;
  upload(
    prepared: PreparedMedia,
    snapshotId: string,
    upload: MediaUploadMetadata,
    bytes: Uint8Array,
    mime: MediaMime,
  ): Promise<MediaUploadDelivery>;
}

export interface MediaCoordinatorDeps {
  enabled?: () => boolean;
  reviewedOrigins: readonly string[];
  journal: () => Promise<MediaJournalStore>;
  parent: () => Promise<MediaParentCoordinator>;
  remote: MediaRemoteTransport;
  acquireImage?: (src: string, reviewedOrigins: readonly string[]) => Promise<AcquiredImage>;
  expectedExtensionId?: string;
  senderAllowed?: (scope: MediaSenderScope) => boolean;
  ticketTtlMs?: number;
  clock?: () => number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ERROR_CODE = /^MEDIA_[A-Z0-9_]{1,48}$/;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function validateReviewedOrigins(origins: readonly string[]): readonly string[] {
  const copy = Object.freeze([...origins]);
  for (const origin of copy) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error("MEDIA_ORIGIN_CONFIG_INVALID");
    }
    if (url.protocol !== "https:" || url.origin !== origin || url.username || url.password) {
      throw new Error("MEDIA_ORIGIN_CONFIG_INVALID");
    }
  }
  return copy;
}

function sanitizeCode(error: unknown, fallback: string): string {
  if (error instanceof Error && ERROR_CODE.test(error.message)) return error.message;
  return fallback;
}

function scopeKey(scope: MediaSenderScope): string {
  return JSON.stringify([scope.extensionId, scope.url, scope.frameId, scope.documentId]);
}

function parseSenderScope(raw: Partial<MediaSenderScope> | null | undefined): MediaSenderScope | null {
  if (
    !raw ||
    typeof raw.extensionId !== "string" || !raw.extensionId.length ||
    typeof raw.url !== "string" || !raw.url.length ||
    raw.frameId !== 0 ||
    typeof raw.documentId !== "string" || !raw.documentId.length
  ) {
    return null;
  }
  return {
    extensionId: raw.extensionId,
    url: raw.url,
    frameId: 0,
    documentId: raw.documentId,
  };
}

/** Helper to construct HTTPS remote transport bound to a fixed app origin. */
export function createHttpsMediaRemote(
  appOrigin: string,
  readSecret: () => Promise<string | null>,
  transport: typeof fetch = fetch,
): MediaRemoteTransport {
  const registerUrl = new URL("/api/media/v1/register", appOrigin).href;
  return {
    register: async (prepared) => sendMediaRegister(prepared, registerUrl, await readSecret(), transport),
    upload: async (prepared, snapshotId, upload, bytes, mime) => {
      const uploadUrl = new URL(`/api/media/v1/intents/${encodeURIComponent(prepared.registration.intentId)}/upload`, appOrigin).href;
      return sendMediaUpload(prepared, snapshotId, upload, bytes, mime, uploadUrl, await readSecret(), transport);
    },
  };
}

export function createMediaCoordinator(deps: MediaCoordinatorDeps) {
  const origins = validateReviewedOrigins(deps.reviewedOrigins);
  const clock = deps.clock ?? Date.now;
  const ticketTtlMs = deps.ticketTtlMs ?? 30_000;
  const acquire = deps.acquireImage ?? ((src, allowed) => fetchReviewedImage(src, allowed));
  const tickets = new Map<string, { prepared: PreparedMedia; scope: string; deadline: number }>();
  let pumping: Promise<void> | null = null;

  function isEnabled(): boolean {
    if (!origins.length) return false;
    try {
      return deps.enabled?.() === true;
    } catch {
      return false;
    }
  }

  function requireEnabled(): void {
    if (!isEnabled()) throw new Error("MEDIA_DISABLED");
  }

  function validateSender(raw: Partial<MediaSenderScope> | null | undefined): MediaSenderScope {
    const scope = parseSenderScope(raw);
    if (!scope) throw new Error("MEDIA_SENDER_DENIED");
    if (deps.expectedExtensionId && scope.extensionId !== deps.expectedExtensionId) {
      throw new Error("MEDIA_SENDER_DENIED");
    }
    const allowed = deps.senderAllowed ?? ((candidate) => linkedinPage(candidate.url));
    if (!allowed(scope)) throw new Error("MEDIA_SENDER_DENIED");
    return scope;
  }

  async function verifyPrepared(prepared: PreparedMedia): Promise<PreparedMedia> {
    const fresh = await prepareMediaWire(
      prepared.envelope,
      prepared.registration.selection,
      prepared.registration.intentId,
      prepared.registration.selectedAt,
      origins,
    );
    if (canonical(fresh) !== canonical(prepared)) throw new Error("MEDIA_WIRE_BINDING");
    return fresh;
  }

  function pruneExpiredTickets(now: number): void {
    for (const [token, ticket] of tickets) {
      if (ticket.deadline < now) tickets.delete(token);
    }
  }

  async function pump(): Promise<void> {
    if (!isEnabled()) return;
    if (pumping) return pumping;
    pumping = (async () => {
      const [journal, parent] = await Promise.all([deps.journal(), deps.parent()]);
      const rows = await journal.list();
      for (const row of rows) {
        if (row.state !== "pending") continue;
        try {
          await verifyPrepared(row.prepared);
        } catch {
          await journal.mutate(row.id, (current) =>
            current && current.state === "pending" && current.generation === row.generation
              ? { ...current, state: "local-error", blob: null, lastErrorCode: "MEDIA_WIRE_BINDING" }
              : null,
          );
          continue;
        }
        await parent.accept(row.prepared.envelope);
      }
      await parent.pump();

      const currentRows = await journal.list();
      for (const row of currentRows) {
        if (!isEnabled()) return;
        if (row.state !== "pending" || row.nextAttemptAt > clock()) continue;
        if (!(row.blob instanceof Blob) || !row.byteHash || !row.mime || !row.upload) {
          await journal.mutate(row.id, (current) =>
            current && current.state === "pending" && current.generation === row.generation
              ? { ...current, state: "unavailable", blob: null, lastErrorCode: "MEDIA_BYTES_MISSING" }
              : null,
          );
          continue;
        }
        if (!(await parent.hasReceipt(row.prepared.envelope.requestId))) continue;

        const bytes = new Uint8Array(await row.blob.arrayBuffer());
        if ((await wireDigest(bytes)) !== row.byteHash) {
          await journal.mutate(row.id, (current) =>
            current && current.state === "pending" && current.generation === row.generation
              ? { ...current, state: "local-error", blob: null, lastErrorCode: "MEDIA_BYTES_CORRUPT" }
              : null,
          );
          continue;
        }

        const recordRetry = async (code: string) => {
          const now = clock();
          await journal.mutate(row.id, (current) => {
            if (!current || current.state !== "pending" || current.generation !== row.generation) return null;
            const attempts = current.attempts + 1;
            const backoff = Math.min(3_600_000, 1_000 * 2 ** Math.min(attempts, 12));
            return { ...current, attempts, nextAttemptAt: now + backoff, lastErrorCode: code };
          });
        };

        const recordTerminal = async (state: "unavailable" | "local-error", code: string) => {
          await journal.mutate(row.id, (current) =>
            current && current.state === "pending" && current.generation === row.generation
              ? { ...current, state, blob: null, lastErrorCode: code }
              : null,
          );
        };

        let reg: MediaRegisterDelivery;
        try {
          reg = await deps.remote.register(row.prepared);
        } catch {
          await recordRetry("MEDIA_NETWORK_ERROR");
          continue;
        }
        if (reg.state === "retry" || reg.state === "blocked") {
          await recordRetry(reg.code);
          continue;
        }
        if (reg.state === "unavailable") {
          await recordTerminal("unavailable", reg.code);
          continue;
        }
        if (reg.state === "failed") {
          await recordTerminal("local-error", reg.code);
          continue;
        }

        let uploaded: MediaUploadDelivery;
        try {
          uploaded = await deps.remote.upload(row.prepared, reg.snapshotId, row.upload, bytes, row.mime);
        } catch {
          await recordRetry("MEDIA_NETWORK_ERROR");
          continue;
        }
        if (uploaded.state === "retry" || uploaded.state === "blocked") {
          await recordRetry(uploaded.code);
          continue;
        }
        if (uploaded.state === "unavailable") {
          await recordTerminal("unavailable", uploaded.code);
          continue;
        }
        if (uploaded.state === "failed") {
          await recordTerminal("local-error", uploaded.code);
          continue;
        }

        // Atomic single-transaction check fences concurrent cancellation and any changed binding/Blob identity.
        await journal.mutate(row.id, (current) => {
          if (
            !current ||
            current.generation !== row.generation ||
            current.state !== "pending" ||
            current.byteHash !== row.byteHash ||
            canonical(current.prepared) !== canonical(row.prepared)
          ) {
            return null;
          }
          return {
            ...current,
            state: "saved",
            blob: null,
            snapshotId: reg.snapshotId,
            receiptVerified: true,
            lastErrorCode: null,
          };
        });
      }
    })().finally(() => {
      pumping = null;
    });
    return pumping;
  }

  return {
    isEnabled,

    async recover(): Promise<void> {
      if (!isEnabled()) return;
      const [journal, parent] = await Promise.all([deps.journal(), deps.parent()]);
      for (const row of await journal.list()) {
        if (row.state === "pending" && !(row.blob instanceof Blob)) {
          // Never re-acquire image bytes in the background after an interrupted commit;
          // preserve the parent text Save instead.
          await journal.mutate(row.id, (current) =>
            current && current.state === "pending" && current.generation === row.generation && !(current.blob instanceof Blob)
              ? { ...current, state: "unavailable", blob: null, lastErrorCode: "MEDIA_BYTES_MISSING" }
              : null,
          );
          await parent.accept(row.prepared.envelope).catch(() => {});
        }
      }
      await pump();
    },

    pump,

    async issue(prepared: PreparedMedia, rawSender: Partial<MediaSenderScope>): Promise<{ token: string; id: string }> {
      requireEnabled();
      const sender = validateSender(rawSender);
      const verified = await verifyPrepared(prepared);
      const id = verified.registration.intentId;
      const journal = await deps.journal();
      if (await journal.get(id)) throw new Error("MEDIA_INTENT_EXISTS");
      const now = clock();
      pruneExpiredTickets(now);
      const token = crypto.randomUUID();
      tickets.set(token, {
        prepared: structuredClone(verified),
        scope: scopeKey(sender),
        deadline: now + ticketTtlMs,
      });
      return { token, id };
    },

    async commit(token: string, rawSender: Partial<MediaSenderScope>): Promise<MediaJournalSummary> {
      requireEnabled();
      const sender = validateSender(rawSender);
      const ticket = tickets.get(token);
      tickets.delete(token);
      if (!ticket || ticket.deadline < clock()) throw new Error("MEDIA_TOKEN_EXPIRED");
      if (ticket.scope !== scopeKey(sender)) throw new Error("MEDIA_TOKEN_SCOPE");

      const prepared = await verifyPrepared(ticket.prepared);
      const id = prepared.registration.intentId;
      const [journal, parent] = await Promise.all([deps.journal(), deps.parent()]);
      const now = clock();

      await journal.mutate(id, (existing) => {
        if (existing) throw new Error("MEDIA_INTENT_EXISTS");
        return {
          id,
          prepared: structuredClone(prepared),
          generation: 1,
          state: "pending",
          blob: null,
          byteHash: null,
          mime: null,
          upload: null,
          snapshotId: null,
          receiptVerified: false,
          lastErrorCode: null,
          attempts: 0,
          nextAttemptAt: now,
        };
      });

      // Text Save is always durable regardless of image acquisition outcome.
      await parent.accept(prepared.envelope);

      let acquired: AcquiredImage;
      try {
        acquired = await acquire(prepared.registration.selection.src, origins);
      } catch (error) {
        const code = sanitizeCode(error, "MEDIA_ACQUISITION_FAILED");
        const failed = await journal.mutate(id, (current) =>
          current && current.state === "pending" && current.generation === 1
            ? { ...current, state: "unavailable", blob: null, lastErrorCode: code }
            : null,
        );
        if (!failed) throw new Error("MEDIA_JOURNAL_STORAGE");
        return summarizeMediaEntry(failed);
      }

      const upload: MediaUploadMetadata = {
        version: 1,
        expectedGeneration: 1,
        acquiredAt: new Date(clock()).toISOString(),
        method: "linked-image-response",
      };
      const committed = await journal.mutate(id, (current) =>
        current && current.state === "pending" && current.generation === 1
          ? {
              ...current,
              blob: acquired.blob,
              byteHash: acquired.byteHash,
              mime: acquired.mime,
              upload,
              lastErrorCode: null,
            }
          : null,
      );
      if (!committed) throw new Error("MEDIA_JOURNAL_STORAGE");
      return summarizeMediaEntry(committed);
    },

    async status(id: string): Promise<MediaJournalSummary | null> {
      requireEnabled();
      if (!UUID.test(id)) throw new Error("MEDIA_ID_INVALID");
      const entry = await (await deps.journal()).get(id.toLowerCase());
      return entry ? summarizeMediaEntry(entry) : null;
    },

    async cancel(id: string): Promise<MediaJournalSummary | null> {
      requireEnabled();
      if (!UUID.test(id)) throw new Error("MEDIA_ID_INVALID");
      const normalized = id.toLowerCase();
      const updated = await (await deps.journal()).mutate(normalized, (current) => {
        if (!current) return null;
        if (current.state !== "pending") return null;
        return {
          ...current,
          state: "cancelled-local",
          generation: current.generation + 1,
          blob: null,
          lastErrorCode: null,
        };
      });
      return updated ? summarizeMediaEntry(updated) : null;
    },
  };
}
