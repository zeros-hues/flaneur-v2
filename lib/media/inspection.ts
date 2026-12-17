// Privacy-safe owner inspection summary for preserved Snapshot media.
// Never returns raw signed CDN URLs, query tokens, or raw bytes; exposes redacted origin + receipt metadata only.
import type postgres from 'postgres';
import { z } from 'zod';
import { mediaReceipt, mediaSelection, type MediaState } from './contracts';

export interface SnapshotMediaSummary {
  intentId: string;
  requestId: string;
  snapshotId: string;
  encounterId: string;
  state: MediaState;
  generation: number;
  selectedAt: string;
  registeredAt: string;
  uploadUntil: string;
  /** Redacted HTTPS origin only (never path or signed query parameters). */
  sourceOrigin: string | null;
  receipt: {
    byteHash: string;
    byteLength: number;
    mime: 'image/png' | 'image/jpeg';
    width: number;
    height: number;
    validation: string;
    acquiredAt: string;
    storedAt: string;
    method: 'linked-image-response';
    receiptHash: string;
  } | null;
  originalPath: string | null;
}

export function redactMediaOrigin(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export interface MediaInspectionRow {
  id: string;
  capture_request_id: string;
  snapshot_id: string;
  encounter_id: string;
  selected_at: string | Date;
  registered_at: string | Date;
  upload_until: string | Date;
  state: string;
  generation: number;
  selection: unknown;
  receipt: unknown;
  has_payload: boolean;
}

const VALID_STATES = new Set<MediaState>(['registered', 'stored', 'withdrawn', 'cancelled', 'erased']);

export function formatSnapshotMediaSummary(row: MediaInspectionRow): SnapshotMediaSummary {
  const id = z.uuid().parse(row.id).toLowerCase();
  const state = row.state as MediaState;
  if (!VALID_STATES.has(state)) throw new Error('MEDIA_INSPECTION_STATE_INVALID');
  const parsedSelection = row.selection === null ? null : mediaSelection.parse(row.selection);
  const parsedReceipt = row.receipt === null ? null : mediaReceipt.parse(row.receipt);
  const canDownloadOriginal = row.has_payload === true && (state === 'stored' || state === 'withdrawn');

  return {
    intentId: id,
    requestId: z.uuid().parse(row.capture_request_id).toLowerCase(),
    snapshotId: z.uuid().parse(row.snapshot_id).toLowerCase(),
    encounterId: z.uuid().parse(row.encounter_id).toLowerCase(),
    state,
    generation: row.generation,
    selectedAt: new Date(row.selected_at).toISOString(),
    registeredAt: new Date(row.registered_at).toISOString(),
    uploadUntil: new Date(row.upload_until).toISOString(),
    sourceOrigin: parsedSelection ? redactMediaOrigin(parsedSelection.resolvedUrl) : null,
    receipt: parsedReceipt
      ? {
          byteHash: parsedReceipt.byteHash,
          byteLength: parsedReceipt.byteLength,
          mime: parsedReceipt.mime,
          width: parsedReceipt.width,
          height: parsedReceipt.height,
          validation: parsedReceipt.validation,
          acquiredAt: parsedReceipt.acquiredAt,
          storedAt: parsedReceipt.storedAt,
          method: parsedReceipt.method,
          receiptHash: parsedReceipt.receiptHash,
        }
      : null,
    originalPath: canDownloadOriginal ? `/api/media/v1/intents/${id}/original` : null,
  };
}

/** Read-only query using a supplied connection; returns empty list if media schema is not installed. */
export async function listSnapshotMediaSummaries(
  connection: ReturnType<typeof postgres>,
  rawSnapshotId: string,
): Promise<SnapshotMediaSummary[]> {
  const snapshotId = z.uuid().parse(rawSnapshotId).toLowerCase();
  const rows = await connection.begin('isolation level repeatable read read only', async sql => {
    await sql`set local statement_timeout = '10s'`;
    const [present] = await sql`select to_regclass('public.snapshot_media_intent') is not null as installed`;
    if (!present?.installed) return [] as MediaInspectionRow[];
    return sql<MediaInspectionRow[]>`
      select i.id, i.capture_request_id, i.snapshot_id, i.encounter_id,
        i.selected_at, i.registered_at,
        s.state, s.generation, s.upload_until, s.selection,
        r.body as receipt,
        exists(select 1 from public.snapshot_media_payload p where p.intent_id = i.id) as has_payload
      from public.snapshot_media_intent i
      join public.snapshot_media_state s on s.intent_id = i.id
      left join public.snapshot_media_receipt r on r.intent_id = i.id
      where i.snapshot_id = ${snapshotId}
      order by i.registered_at asc, i.id asc
    `;
  });
  return rows.map(formatSnapshotMediaSummary);
}
