// Pure, zero-DB metadata codec, stale-batch detector, and plain-English formatter
// for Flaneur's durable server-side Archive & Import pipeline.
// Stores compact (< 15 KB) v2 state inside existing `import_batch.error_summary` jsonb
// so `EXPORT_IMPORT_CATALOG` and `validateExportCatalog()` remain 100% unchanged.

export type ImportJobSubKind =
  | "connections_csv"
  | "saved_posts_json"
  | "saved_items_csv"
  | "embed_remaining";

export type ImportJobStage =
  | "uploading"
  | "writing_dormant"
  | "hydrating_and_embedding"
  | "complete"
  | "paused_rate_limit"
  | "paused_user"
  | "interrupted"
  | "failed";

export interface ImportErrorEntry {
  row: number;
  reason: string;
  detail?: string;
}

export interface ImportBatchMetaV2 {
  v: 2;
  subKind: ImportJobSubKind;
  stage: ImportJobStage;
  currentTask: string;
  heartbeatAt: string;
  processedRows: number;
  hydratedCount: number;
  embeddedCount: number;
  failedCount: number;
  rateLimitUntil: string | null;
  failureReason: string | null;
  canResume: boolean;
  sittingCap?: number;
  errors: ImportErrorEntry[];
}

export interface ImportBatchRowInput {
  id: string;
  sourceKind: string;
  fileName: string | null;
  status: string;
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  lastCursor: number;
  errorSummary: unknown;
  startedAt: Date | string;
  finishedAt: Date | string | null;
}

export interface ImportBatchSnapshot {
  id: string;
  sourceKind: string;
  subKind: ImportJobSubKind;
  sourceLabel: string;
  fileName: string;
  dbStatus: string;
  stage: ImportJobStage;
  displayStatus: "RUNNING" | "PAUSED" | "RATE LIMITED" | "INTERRUPTED" | "COMPLETE" | "PARTIAL" | "FAILED";
  totalRows: number;
  processedRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  hydratedCount: number;
  embeddedCount: number;
  failedCount: number;
  lastCursor: number;
  progressPercent: number;
  currentTask: string;
  failureReason: string | null;
  rateLimitUntil: string | null;
  rateLimitSecondsRemaining: number | null;
  isActive: boolean;
  isStale: boolean;
  canResume: boolean;
  canRetryFailed: boolean;
  canPause: boolean;
  canDismissStale: boolean;
  startedLabel: string;
  finishedLabel: string | null;
  errors: Array<{ row: number; reason: string; label: string; detail?: string }>;
}

export const STALE_HEARTBEAT_MS = 90_000;
export const LEGACY_STALE_AGE_MS = 5 * 60_000;
export const MAX_STORED_ERRORS = 40;

const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

export function formatBatchDateLabel(value: Date | string | null | undefined): string {
  if (!value) return "ARCHIVED";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "ARCHIVED";
  return `${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function inferSubKind(sourceKind: string, fileName: string | null): ImportJobSubKind {
  const lower = (fileName ?? "").toLowerCase();
  if (lower.includes("saved_items") && lower.endsWith(".csv")) return "saved_items_csv";
  if (lower.includes("index dormant") || lower.includes("embed-dormant")) return "embed_remaining";
  if (sourceKind === "linkedin_connections_csv") return "connections_csv";
  return "saved_posts_json";
}

export function sourceKindLabel(subKind: ImportJobSubKind): string {
  switch (subKind) {
    case "connections_csv":
      return "Connections CSV";
    case "saved_posts_json":
      return "Saved Posts";
    case "saved_items_csv":
      return "Saved Items Hydration";
    case "embed_remaining":
      return "Search Indexing";
  }
}

export function humanizeImportErrorReason(reason: string): string {
  const normalized = reason.trim().toLowerCase();
  if (normalized === "missing_person_name") return "Contact row had no name";
  if (normalized === "invalid_saved_post_item") return "Post entry was missing required text or URL";
  if (normalized === "unresolvable_post_identity") return "Could not identify a valid post link";
  if (normalized === "auth_required" || normalized.includes("authwall") || normalized.includes("redirect")) {
    return "Post is private or connections-only on LinkedIn";
  }
  if (normalized === "not_found" || normalized.includes("unavailable") || normalized.includes("deleted")) {
    return "Post is no longer available on LinkedIn";
  }
  if (normalized === "rate_limited" || normalized.includes("429") || normalized.includes("999")) {
    return "Paused temporarily due to rate limit";
  }
  if (normalized === "empty_content") return "Public page had no readable post text";
  if (normalized === "stale_interrupted") return "Stopped before finishing and was marked interrupted";
  if (normalized.includes("connection_closed") || normalized.includes("econnreset")) {
    return "Temporary database disconnect occurred during batch";
  }
  if (normalized.includes("perday") || normalized.includes("quota")) {
    return "Daily API quota reached; resume tomorrow";
  }
  return reason.replace(/[_-]+/g, " ").trim() || "Row could not be imported";
}

function normalizeErrorArray(raw: unknown): ImportErrorEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ImportErrorEntry[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const row = typeof obj.row === "number" && Number.isFinite(obj.row) ? obj.row : 0;
    const reason = typeof obj.reason === "string" && obj.reason.trim() ? obj.reason.trim() : "import_error";
    const detail = typeof obj.detail === "string" && obj.detail.trim() ? obj.detail.trim().slice(0, 160) : undefined;
    out.push(detail ? { row, reason, detail } : { row, reason });
    if (out.length >= MAX_STORED_ERRORS) break;
  }
  return out;
}

/**
 * Decodes either a v2 metadata object or a legacy array from `import_batch.error_summary`.
 */
export function parseImportBatchMeta(
  row: Pick<
    ImportBatchRowInput,
    "sourceKind" | "fileName" | "status" | "totalRows" | "insertedCount" | "skippedCount" | "errorCount" | "lastCursor" | "errorSummary" | "startedAt"
  >,
): { meta: ImportBatchMetaV2; isLegacy: boolean } {
  const raw = row.errorSummary;
  if (raw && typeof raw === "object" && !Array.isArray(raw) && (raw as Record<string, unknown>).v === 2) {
    const obj = raw as Record<string, unknown>;
    const subKind =
      obj.subKind === "connections_csv" ||
      obj.subKind === "saved_posts_json" ||
      obj.subKind === "saved_items_csv" ||
      obj.subKind === "embed_remaining"
        ? obj.subKind
        : inferSubKind(row.sourceKind, row.fileName);

    const validStages = new Set<ImportJobStage>([
      "uploading",
      "writing_dormant",
      "hydrating_and_embedding",
      "complete",
      "paused_rate_limit",
      "paused_user",
      "interrupted",
      "failed",
    ]);
    const stage: ImportJobStage =
      typeof obj.stage === "string" && validStages.has(obj.stage as ImportJobStage)
        ? (obj.stage as ImportJobStage)
        : row.status === "completed" || row.status === "partial"
          ? "complete"
          : row.status === "failed"
            ? "failed"
            : "writing_dormant";

    return {
      isLegacy: false,
      meta: {
        v: 2,
        subKind,
        stage,
        currentTask: typeof obj.currentTask === "string" ? obj.currentTask : "",
        heartbeatAt:
          typeof obj.heartbeatAt === "string"
            ? obj.heartbeatAt
            : new Date(row.startedAt).toISOString(),
        processedRows:
          typeof obj.processedRows === "number" && Number.isFinite(obj.processedRows)
            ? obj.processedRows
            : Math.max(row.lastCursor, row.insertedCount + row.skippedCount),
        hydratedCount: typeof obj.hydratedCount === "number" ? obj.hydratedCount : 0,
        embeddedCount: typeof obj.embeddedCount === "number" ? obj.embeddedCount : 0,
        failedCount: typeof obj.failedCount === "number" ? obj.failedCount : row.errorCount,
        rateLimitUntil: typeof obj.rateLimitUntil === "string" ? obj.rateLimitUntil : null,
        failureReason: typeof obj.failureReason === "string" ? obj.failureReason : null,
        canResume: Boolean(obj.canResume),
        sittingCap: typeof obj.sittingCap === "number" ? obj.sittingCap : undefined,
        errors: normalizeErrorArray(obj.errors),
      },
    };
  }

  // Legacy format: error_summary is either null or Array<{ row, reason }>
  const errors = normalizeErrorArray(raw);
  const subKind = inferSubKind(row.sourceKind, row.fileName);
  const stage: ImportJobStage =
    row.status === "completed" || row.status === "partial"
      ? "complete"
      : row.status === "failed"
        ? "failed"
        : "writing_dormant";

  return {
    isLegacy: true,
    meta: {
      v: 2,
      subKind,
      stage,
      currentTask:
        row.status === "running"
          ? `Processed ${row.lastCursor} of ${row.totalRows} rows`
          : "",
      heartbeatAt: "",
      processedRows: Math.max(row.lastCursor, row.insertedCount + row.skippedCount),
      hydratedCount: 0,
      embeddedCount: 0,
      failedCount: row.errorCount,
      rateLimitUntil: null,
      failureReason:
        row.status === "failed" && errors[errors.length - 1]
          ? humanizeImportErrorReason(errors[errors.length - 1]!.reason)
          : null,
      canResume: false,
      errors,
    },
  };
}

/**
 * Serializes a v2 metadata object safely bounded under 15 KB for `import_batch.error_summary`.
 */
export function serializeImportBatchMeta(meta: ImportBatchMetaV2): ImportBatchMetaV2 {
  return {
    ...meta,
    v: 2,
    currentTask: meta.currentTask.slice(0, 220),
    failureReason: meta.failureReason ? meta.failureReason.slice(0, 260) : null,
    errors: meta.errors.slice(0, MAX_STORED_ERRORS).map((e) => ({
      row: e.row,
      reason: e.reason.slice(0, 100),
      ...(e.detail ? { detail: e.detail.slice(0, 140) } : {}),
    })),
  };
}

/**
 * Builds the clean UI snapshot for an `import_batch` row, including automatic stale/interrupted
 * detection and exact allowed recovery actions.
 */
export function buildImportBatchSnapshot(
  row: ImportBatchRowInput,
  options: { nowMs?: number; stagedFileExists?: boolean; runningInMemory?: boolean } = {},
): ImportBatchSnapshot {
  const nowMs = options.nowMs ?? Date.now();
  const { meta, isLegacy } = parseImportBatchMeta(row);
  const startedMs = new Date(row.startedAt).getTime();

  const heartbeatMs = meta.heartbeatAt ? Date.parse(meta.heartbeatAt) : Number.NaN;
  const rateLimitMs = meta.rateLimitUntil ? Date.parse(meta.rateLimitUntil) : Number.NaN;
  const rateLimitSecondsRemaining =
    Number.isFinite(rateLimitMs) && rateLimitMs > nowMs ? Math.ceil((rateLimitMs - nowMs) / 1000) : null;

  // Detect stale/interrupted `running` rows (missed heartbeat or abandoned legacy request)
  let isStale = false;
  if (row.status === "running" && !options.runningInMemory) {
    if (meta.stage === "paused_user" || meta.stage === "paused_rate_limit") {
      // Explicitly paused; not stale unless rate-limit wait already expired long ago
      if (meta.stage === "paused_rate_limit" && Number.isFinite(rateLimitMs) && nowMs - rateLimitMs > STALE_HEARTBEAT_MS) {
        isStale = true;
      }
    } else if (isLegacy || !Number.isFinite(heartbeatMs)) {
      isStale = Number.isFinite(startedMs) && nowMs - startedMs > LEGACY_STALE_AGE_MS;
    } else {
      isStale = nowMs - heartbeatMs > STALE_HEARTBEAT_MS;
    }
  }

  let effectiveStage: ImportJobStage = meta.stage;
  if (isStale) effectiveStage = "interrupted";

  let displayStatus: ImportBatchSnapshot["displayStatus"];
  if (effectiveStage === "interrupted") {
    displayStatus = "INTERRUPTED";
  } else if (effectiveStage === "paused_rate_limit") {
    displayStatus = "RATE LIMITED";
  } else if (effectiveStage === "paused_user") {
    displayStatus = "PAUSED";
  } else if (row.status === "running") {
    displayStatus = "RUNNING";
  } else if (row.status === "completed") {
    displayStatus = "COMPLETE";
  } else if (row.status === "partial") {
    displayStatus = "PARTIAL";
  } else {
    displayStatus = "FAILED";
  }

  const stagedAvailable = options.stagedFileExists ?? meta.canResume;
  const isEmbedOnly = meta.subKind === "embed_remaining";

  const canResume =
    (effectiveStage === "interrupted" ||
      effectiveStage === "paused_user" ||
      effectiveStage === "paused_rate_limit" ||
      row.status === "failed") &&
    (stagedAvailable || isEmbedOnly);

  const canRetryFailed =
    (row.status === "partial" || row.status === "failed") &&
    row.errorCount > 0 &&
    stagedAvailable;

  const canPause =
    row.status === "running" &&
    !isStale &&
    effectiveStage !== "paused_user" &&
    effectiveStage !== "complete";

  const canDismissStale =
    row.status === "running" && (isStale || effectiveStage === "paused_user" || effectiveStage === "paused_rate_limit");

  const effectiveTotal = Math.max(row.totalRows, meta.processedRows, 1);
  let progressPercent = 0;
  if (displayStatus === "COMPLETE" || displayStatus === "PARTIAL") {
    progressPercent = 100;
  } else if (effectiveStage === "uploading") {
    progressPercent = 8;
  } else if (effectiveStage === "writing_dormant") {
    progressPercent = Math.min(72, Math.max(10, Math.round((meta.processedRows / effectiveTotal) * 70)));
  } else if (effectiveStage === "hydrating_and_embedding") {
    const embedTarget = Math.max(row.insertedCount, row.totalRows, 1);
    const embedRatio = Math.min(1, meta.embeddedCount / embedTarget);
    progressPercent = Math.min(98, 72 + Math.round(embedRatio * 26));
  } else {
    progressPercent = Math.min(95, Math.round((meta.processedRows / effectiveTotal) * 100));
  }

  const defaultTask = (() => {
    if (effectiveStage === "interrupted") {
      return `Stopped before finishing at item ${meta.processedRows} of ${row.totalRows}. ${row.insertedCount} entries were safely recorded.`;
    }
    if (effectiveStage === "paused_rate_limit") {
      return rateLimitSecondsRemaining
        ? `Paused briefly for API rate limits. Resuming automatically in ${rateLimitSecondsRemaining}s.`
        : "Paused for daily API rate limits. Resume cleanly when quota resets.";
    }
    if (effectiveStage === "paused_user") {
      return `Paused at item ${meta.processedRows} of ${row.totalRows}. Resume anytime from this tab.`;
    }
    if (displayStatus === "COMPLETE") {
      return `Finished recording ${row.insertedCount} entries into the Dormant Substratum.`;
    }
    if (displayStatus === "PARTIAL") {
      return `Recorded ${row.insertedCount} entries with ${row.errorCount} skipped rows.`;
    }
    if (displayStatus === "FAILED") {
      return meta.failureReason ?? "Import stopped due to an unexpected interruption.";
    }
    return meta.currentTask || `Writing dormant entries (${meta.processedRows} of ${row.totalRows})`;
  })();

  const isActive =
    row.status === "running" &&
    !isStale &&
    effectiveStage !== "complete";

  return {
    id: row.id,
    sourceKind: row.sourceKind,
    subKind: meta.subKind,
    sourceLabel: sourceKindLabel(meta.subKind),
    fileName: row.fileName ?? sourceKindLabel(meta.subKind),
    dbStatus: row.status,
    stage: effectiveStage,
    displayStatus,
    totalRows: row.totalRows,
    processedRows: meta.processedRows,
    insertedCount: row.insertedCount,
    skippedCount: row.skippedCount,
    errorCount: row.errorCount,
    hydratedCount: meta.hydratedCount,
    embeddedCount: meta.embeddedCount,
    failedCount: meta.failedCount,
    lastCursor: row.lastCursor,
    progressPercent,
    currentTask: meta.currentTask && !isStale ? meta.currentTask : defaultTask,
    failureReason: meta.failureReason,
    rateLimitUntil: meta.rateLimitUntil,
    rateLimitSecondsRemaining,
    isActive,
    isStale,
    canResume,
    canRetryFailed,
    canPause,
    canDismissStale,
    startedLabel: formatBatchDateLabel(row.startedAt),
    finishedLabel: row.finishedAt ? formatBatchDateLabel(row.finishedAt) : null,
    errors: meta.errors.map((err) => ({
      row: err.row,
      reason: err.reason,
      label: humanizeImportErrorReason(err.reason),
      ...(err.detail ? { detail: err.detail } : {}),
    })),
  };
}
