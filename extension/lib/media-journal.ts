// Durable local media journal contract and IndexedDB implementation.
// Performs no network activity and opens storage only when explicitly called.
import type { PreparedMedia } from "./media-wire";

export type MediaJournalState =
  | "pending"
  | "saved"
  | "cancelled-local"
  | "unavailable"
  | "local-error";

export type MediaMime = "image/png" | "image/jpeg";

export interface MediaUploadMetadata {
  version: 1;
  expectedGeneration: number;
  acquiredAt: string;
  method: "linked-image-response";
}

export interface MediaJournalEntry {
  id: string;
  prepared: PreparedMedia;
  generation: number;
  state: MediaJournalState;
  blob: Blob | null;
  byteHash: string | null;
  mime: MediaMime | null;
  upload: MediaUploadMetadata | null;
  snapshotId: string | null;
  receiptVerified: boolean;
  lastErrorCode: string | null;
  attempts: number;
  nextAttemptAt: number;
}

export interface MediaJournalSummary {
  id: string;
  requestId: string;
  state: MediaJournalState;
  generation: number;
  hasBlob: boolean;
  byteHash: string | null;
  receiptVerified: boolean;
  lastErrorCode: string | null;
}

export interface MediaJournalStore {
  get(id: string): Promise<MediaJournalEntry | null>;
  list(): Promise<MediaJournalEntry[]>;
  /** Single atomic read-modify-write for one intent ID. Return null to leave unchanged. */
  mutate(
    id: string,
    change: (current: MediaJournalEntry | null) => MediaJournalEntry | null,
  ): Promise<MediaJournalEntry | null>;
}

export const MEDIA_JOURNAL_DB = "flaneur-media-journal-v1";
const STORE_NAME = "journal";

export function summarizeMediaEntry(entry: MediaJournalEntry): MediaJournalSummary {
  return {
    id: entry.id,
    requestId: entry.prepared.envelope.requestId,
    state: entry.state,
    generation: entry.generation,
    hasBlob: entry.blob instanceof Blob,
    byteHash: entry.byteHash,
    receiptVerified: entry.receiptVerified === true,
    lastErrorCode: entry.lastErrorCode,
  };
}

function cloneEntry(entry: MediaJournalEntry): MediaJournalEntry {
  const { blob, ...rest } = entry;
  return {
    ...structuredClone(rest),
    blob: blob instanceof Blob ? blob.slice(0, blob.size, blob.type) : null,
  };
}

/** IndexedDB-backed journal for Chrome MV3 service workers. */
export async function indexedDbMediaJournal(dbName = MEDIA_JOURNAL_DB): Promise<MediaJournalStore> {
  if (typeof indexedDB === "undefined") throw new Error("MEDIA_JOURNAL_UNAVAILABLE");
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("MEDIA_JOURNAL_STORAGE"));
  });

  return {
    get(id) {
      return new Promise<MediaJournalEntry | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(id);
        let value: MediaJournalEntry | null = null;
        request.onsuccess = () => {
          value = (request.result as MediaJournalEntry | undefined) ?? null;
        };
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(new Error("MEDIA_JOURNAL_STORAGE"));
        tx.onerror = () => reject(new Error("MEDIA_JOURNAL_STORAGE"));
      });
    },
    list() {
      return new Promise<MediaJournalEntry[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).getAll();
        let value: MediaJournalEntry[] = [];
        request.onsuccess = () => {
          value = (request.result as MediaJournalEntry[] | undefined) ?? [];
        };
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(new Error("MEDIA_JOURNAL_STORAGE"));
        tx.onerror = () => reject(new Error("MEDIA_JOURNAL_STORAGE"));
      });
    },
    mutate(id, change) {
      return new Promise<MediaJournalEntry | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(id);
        let value: MediaJournalEntry | null = null;
        let failure: unknown = null;
        request.onsuccess = () => {
          try {
            const current = (request.result as MediaJournalEntry | undefined) ?? null;
            const next = change(current);
            if (next !== null) {
              if (next.id !== id) throw new Error("MEDIA_JOURNAL_ID_MISMATCH");
              store.put(next);
              value = next;
            } else {
              value = current;
            }
          } catch (error) {
            failure = error;
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(failure ?? new Error("MEDIA_JOURNAL_STORAGE"));
        tx.onerror = () => {};
      });
    },
  };
}

/** Deterministic serialized in-memory store for synthetic unit testing. */
export function memoryMediaJournal(): MediaJournalStore {
  const rows = new Map<string, MediaJournalEntry>();
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => T | Promise<T>): Promise<T> => {
    const next = tail.then(work);
    tail = next.catch(() => undefined);
    return next;
  };
  return {
    get: (id) => serial(() => {
      const row = rows.get(id);
      return row ? cloneEntry(row) : null;
    }),
    list: () => serial(() => Array.from(rows.values(), cloneEntry)),
    mutate: (id, change) => serial(() => {
      const current = rows.get(id);
      const snapshot = current ? cloneEntry(current) : null;
      const next = change(snapshot);
      if (next !== null) {
        if (next.id !== id) throw new Error("MEDIA_JOURNAL_ID_MISMATCH");
        rows.set(id, cloneEntry(next));
        return cloneEntry(next);
      }
      return snapshot;
    }),
  };
}
