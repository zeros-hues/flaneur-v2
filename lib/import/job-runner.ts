// Durable server-side Archive Import & Hydration job runner for Settings -> Archive & Import.
// Persists live stage, cursor, counts, and heartbeats in `public.import_batch` (zero schema
// migrations), stages parsed payloads on local server disk for crash/refresh resumability,
// and executes work inside Next.js 16 `after()` with single-flight protection.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type postgres from "postgres";
import { isDailyQuotaError } from "../enrich/gemini";
import {
  analyzeImageWithGroqFallback,
  analyzeMediaWithGemini,
  extractPdfCarouselText,
  fetchPublicImageBytes,
  fetchPublicLinkedinDocumentPdf,
  formatVisualExtractionBlock,
} from "../enrich/multimodal";
import { runDormantBatchEmbed } from "../processing/batch-embed";
import {
  CONNECTIONS_CSV_ADAPTER_ID,
  parseConnectionsCsv,
  type ParsedConnectionRow,
} from "./connections-csv";
import {
  buildImportBatchSnapshot,
  humanizeImportErrorReason,
  parseImportBatchMeta,
  serializeImportBatchMeta,
  type ImportBatchMetaV2,
  type ImportBatchRowInput,
  type ImportBatchSnapshot,
  type ImportErrorEntry,
  type ImportJobSubKind,
} from "./job-metadata";
import {
  extractPublicLinkedinPostHtml,
  parseSavedItemsCsv,
  shouldRunVisionOnPost,
  type ParsedSavedItemRow,
} from "./saved-items-csv";
import {
  resolveSavedPostIdentity,
  savedPostImportItemSchema,
  type SavedPostImportItem,
} from "./saved-posts";

const CHUNK_SIZE = 25;
const HYDRATE_DELAY_MIN_MS = 2200;
const HYDRATE_DELAY_MAX_MS = 4400;
const MAX_CONSECUTIVE_RATE_LIMITS = 4;
const FETCH_TIMEOUT_MS = 15_000;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

function normalizeSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return slug || `org-${sha256(name).slice(0, 12)}`;
}

// Single-flight process-level runner registry (survives HMR in dev via globalThis)
const GLOBAL_RUNNER_KEY = Symbol.for("flaneur.importJobRunner.v1");

interface RunnerRegistry {
  activeControllers: Map<string, AbortController>;
}

function getRunnerRegistry(): RunnerRegistry {
  const g = globalThis as Record<symbol, RunnerRegistry | undefined>;
  if (!g[GLOBAL_RUNNER_KEY]) {
    g[GLOBAL_RUNNER_KEY] = { activeControllers: new Map() };
  }
  return g[GLOBAL_RUNNER_KEY]!;
}

export function isJobRunningInMemory(batchId: string): boolean {
  return getRunnerRegistry().activeControllers.has(batchId);
}

export function requestJobPause(batchId: string): boolean {
  const ctrl = getRunnerRegistry().activeControllers.get(batchId);
  if (!ctrl) return false;
  ctrl.abort("user_pause");
  return true;
}

// ---- Server-Side Staging Storage -------------------------------------------

function resolveStagingDir(): string {
  const preferred = resolve(process.cwd(), "node_modules", ".cache", "flaneur", "import-jobs");
  try {
    mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallback = join(tmpdir(), "flaneur-import-jobs");
    mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

function stagingPathFor(batchId: string): string {
  const safeId = batchId.replace(/[^a-zA-Z0-9_-]/g, "");
  return join(resolveStagingDir(), `${safeId}.json`);
}

export interface StagedConnectionsPayload {
  subKind: "connections_csv";
  rows: Array<{
    rowNumber: number;
    firstName: string;
    lastName: string;
    fullName: string;
    profileUrl: string | null;
    company: string | null;
    position: string | null;
    headline: string | null;
    connectedOnIso: string | null;
    identityKind: string;
    externalKey: string;
  }>;
  parseErrors: ImportErrorEntry[];
  runEmbedAfter: boolean;
}

export interface StagedSavedPostsPayload {
  subKind: "saved_posts_json";
  items: Array<{ rowNumber: number; item: SavedPostImportItem }>;
  parseErrors: ImportErrorEntry[];
  runEmbedAfter: boolean;
}

export interface StagedSavedItemsPayload {
  subKind: "saved_items_csv";
  rows: ParsedSavedItemRow[];
  sittingCap: number;
  enableVision: boolean;
  runEmbedAfter: boolean;
}

export interface StagedEmbedOnlyPayload {
  subKind: "embed_remaining";
  target: "both" | "person" | "artifact";
}

export type StagedImportPayload =
  | StagedConnectionsPayload
  | StagedSavedPostsPayload
  | StagedSavedItemsPayload
  | StagedEmbedOnlyPayload;

export function hasStagedJobPayload(batchId: string): boolean {
  return existsSync(stagingPathFor(batchId));
}

export function writeStagedJobPayload(batchId: string, payload: StagedImportPayload): void {
  writeFileSync(stagingPathFor(batchId), JSON.stringify(payload), "utf8");
}

export function readStagedJobPayload(batchId: string): StagedImportPayload | null {
  const path = stagingPathFor(batchId);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as StagedImportPayload;
  } catch {
    return null;
  }
}

export function deleteStagedJobPayload(batchId: string): void {
  const path = stagingPathFor(batchId);
  if (existsSync(path)) {
    try {
      rmSync(path, { force: true });
    } catch {
      // Non-fatal cleanup failure
    }
  }
}

// ---- Unified File Parser & Preview -----------------------------------------

export interface ImportPreviewSampleRow {
  primary: string;
  secondary: string;
  detail: string;
}

export interface ImportPreviewSummary {
  subKind: ImportJobSubKind;
  fileName: string;
  totalReady: number;
  duplicatesInFile: number;
  invalidCount: number;
  chunksEstimated: number;
  byYear?: Record<string, number>;
  sampleRows: ImportPreviewSampleRow[];
  warningGroups: Array<{ reason: string; label: string; count: number }>;
  errorsPreview: Array<{ row: number; reason: string; label: string }>;
}

/** Parses either JSON array, `{ items: [...] }`, or hydrator JSONL text into raw items. */
export function parseSavedPostsRawText(rawText: string): unknown[] | null {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // Try standard JSON first
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === "object" && "items" in parsed && Array.isArray((parsed as { items: unknown }).items)) {
        return (parsed as { items: unknown[] }).items;
      }
      // Single JSON object on line 1 might be JSONL; fall through if multiple lines exist
      if (!trimmed.includes("\n")) return null;
    } catch {
      // Might be JSONL; fall through
    }
  }

  // Parse JSONL (one JSON record per line; accepts hydrator `{ status: "hydrated", item }` or raw item)
  const items: unknown[] = [];
  let validJsonLines = 0;
  for (const line of trimmed.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;
    try {
      const rec = JSON.parse(clean) as Record<string, unknown>;
      validJsonLines++;
      if (rec && typeof rec === "object" && rec.status === "hydrated" && rec.item) {
        items.push(rec.item);
      } else if (rec && typeof rec === "object" && typeof rec.sourceUrl === "string" && typeof rec.bodyText === "string") {
        items.push(rec);
      }
    } catch {
      return null;
    }
  }
  return validJsonLines > 0 ? items : null;
}

function summarizeWarningGroups(errors: ImportErrorEntry[]) {
  const counts = new Map<string, number>();
  for (const err of errors) {
    counts.set(err.reason, (counts.get(err.reason) ?? 0) + 1);
  }
  return [...counts.entries()].map(([reason, count]) => ({
    reason,
    label: humanizeImportErrorReason(reason),
    count,
  }));
}

export function buildImportPreview(input: {
  subKind: "connections_csv" | "saved_posts_json" | "saved_items_csv";
  fileName: string;
  rawText: string;
}): {
  preview: ImportPreviewSummary;
  sourceHash: string;
  staged: StagedImportPayload;
} {
  const sourceHash = sha256(input.rawText);

  if (input.subKind === "connections_csv") {
    const parsed = parseConnectionsCsv(input.rawText);
    const sampleRows: ImportPreviewSampleRow[] = parsed.rows.slice(0, 5).map((r: ParsedConnectionRow) => ({
      primary: r.fullName,
      secondary: r.headline ?? ([r.position, r.company].filter(Boolean).join(" at ") || "LinkedIn connection"),
      detail: r.connectedOn ? r.connectedOn.toISOString().slice(0, 10) : "Connected",
    }));

    return {
      sourceHash: parsed.sourceHash,
      preview: {
        subKind: "connections_csv",
        fileName: input.fileName,
        totalReady: parsed.rows.length,
        duplicatesInFile: parsed.duplicatesInFile,
        invalidCount: parsed.errors.length,
        chunksEstimated: Math.ceil(parsed.rows.length / CHUNK_SIZE),
        sampleRows,
        warningGroups: summarizeWarningGroups(parsed.errors),
        errorsPreview: parsed.errors.slice(0, 15).map((e) => ({
          row: e.row,
          reason: e.reason,
          label: humanizeImportErrorReason(e.reason),
        })),
      },
      staged: {
        subKind: "connections_csv",
        rows: parsed.rows.map((r) => ({
          rowNumber: r.rowNumber,
          firstName: r.firstName,
          lastName: r.lastName,
          fullName: r.fullName,
          profileUrl: r.profileUrl,
          company: r.company,
          position: r.position,
          headline: r.headline,
          connectedOnIso: r.connectedOn ? r.connectedOn.toISOString() : null,
          identityKind: r.identityKind,
          externalKey: r.externalKey,
        })),
        parseErrors: parsed.errors,
        runEmbedAfter: true,
      },
    };
  }

  if (input.subKind === "saved_items_csv") {
    const parsed = parseSavedItemsCsv(input.rawText);
    const sampleRows: ImportPreviewSampleRow[] = parsed.rows.slice(0, 5).map((r) => ({
      primary: r.urn,
      secondary: r.sourceUrl,
      detail: (r.savedAt ?? r.snowflakePublishedAt)?.slice(0, 10) ?? "Saved post",
    }));
    const parseErrors: ImportErrorEntry[] =
      parsed.invalidRows > 0
        ? [{ row: 0, reason: "unresolvable_post_identity", detail: `${parsed.invalidRows} rows were not LinkedIn post links` }]
        : [];

    return {
      sourceHash,
      preview: {
        subKind: "saved_items_csv",
        fileName: input.fileName,
        totalReady: parsed.rows.length,
        duplicatesInFile: parsed.duplicatesInFile,
        invalidCount: parsed.invalidRows,
        chunksEstimated: Math.ceil(Math.min(parsed.rows.length, 250) / CHUNK_SIZE),
        byYear: parsed.byYear,
        sampleRows,
        warningGroups: summarizeWarningGroups(parseErrors),
        errorsPreview: parseErrors.map((e) => ({
          row: e.row,
          reason: e.reason,
          label: humanizeImportErrorReason(e.reason),
        })),
      },
      staged: {
        subKind: "saved_items_csv",
        rows: parsed.rows,
        sittingCap: 250,
        enableVision: true,
        runEmbedAfter: true,
      },
    };
  }

  // saved_posts_json (accepts JSON array, { items }, or hydrator JSONL)
  const rawItems = parseSavedPostsRawText(input.rawText);
  if (!rawItems) {
    throw new Error("INVALID_SAVED_POSTS_FORMAT");
  }

  const validItems: Array<{ rowNumber: number; item: SavedPostImportItem }> = [];
  const errors: ImportErrorEntry[] = [];
  const seenKeys = new Set<string>();
  let duplicatesInFile = 0;

  for (let i = 0; i < rawItems.length; i++) {
    const parsed = savedPostImportItemSchema.safeParse(rawItems[i]);
    if (!parsed.success) {
      errors.push({ row: i + 1, reason: "invalid_saved_post_item" });
      continue;
    }
    const identity = resolveSavedPostIdentity(parsed.data);
    if (!identity) {
      errors.push({ row: i + 1, reason: "unresolvable_post_identity" });
      continue;
    }
    const dedupeKey = `${identity.adapterId}:${identity.identityKind}:${identity.externalKey}`;
    if (seenKeys.has(dedupeKey)) {
      duplicatesInFile++;
      continue;
    }
    seenKeys.add(dedupeKey);
    validItems.push({ rowNumber: i + 1, item: parsed.data });
  }

  const sampleRows: ImportPreviewSampleRow[] = validItems.slice(0, 5).map(({ item }) => ({
    primary: item.authorName?.trim() || "Saved post",
    secondary: item.bodyText.replace(/\s+/g, " ").trim().slice(0, 110),
    detail: (item.savedAt ?? item.publishedAt)?.slice(0, 10) ?? (item.postType ?? "post"),
  }));

  return {
    sourceHash,
    preview: {
      subKind: "saved_posts_json",
      fileName: input.fileName,
      totalReady: validItems.length,
      duplicatesInFile,
      invalidCount: errors.length,
      chunksEstimated: Math.ceil(validItems.length / CHUNK_SIZE),
      sampleRows,
      warningGroups: summarizeWarningGroups(errors),
      errorsPreview: errors.slice(0, 15).map((e) => ({
        row: e.row,
        reason: e.reason,
        label: humanizeImportErrorReason(e.reason),
      })),
    },
    staged: {
      subKind: "saved_posts_json",
      items: validItems,
      parseErrors: errors,
      runEmbedAfter: true,
    },
  };
}

// ---- DB Helper Queries & Heartbeat Updates ---------------------------------

async function updateBatchState(
  sql: ReturnType<typeof postgres>,
  batchId: string,
  patch: {
    status?: "running" | "completed" | "partial" | "failed";
    totalRows?: number;
    insertedCount?: number;
    skippedCount?: number;
    errorCount?: number;
    lastCursor?: number;
    meta: ImportBatchMetaV2;
    finished?: boolean;
  },
): Promise<void> {
  const serialized = serializeImportBatchMeta(patch.meta);
  await sql`
    update public.import_batch
    set status = coalesce(${patch.status ?? null}, status),
        total_rows = coalesce(${patch.totalRows ?? null}, total_rows),
        inserted_count = coalesce(${patch.insertedCount ?? null}, inserted_count),
        skipped_count = coalesce(${patch.skippedCount ?? null}, skipped_count),
        error_count = coalesce(${patch.errorCount ?? null}, error_count),
        last_cursor = coalesce(${patch.lastCursor ?? null}, last_cursor),
        error_summary = ${JSON.stringify(serialized)}::jsonb,
        finished_at = case when ${Boolean(patch.finished)} then now() else finished_at end
    where id = ${batchId}
  `;
}

async function runWithTransientRetry<T>(work: () => Promise<T>, maxRetries = 2): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
      const transient =
        code === "CONNECTION_CLOSED" ||
        code === "CONNECTION_ENDED" ||
        code === "ECONNRESET" ||
        code === "ETIMEDOUT";
      if (!transient || attempt >= maxRetries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
}

function parseIsoOrLinkedinDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : new Date(ms);
}

// ---- Chunk Writers (Resumable From `last_cursor`) --------------------------

async function writeConnectionsChunk(
  sql: ReturnType<typeof postgres>,
  chunk: StagedConnectionsPayload["rows"],
  now: Date,
): Promise<{ inserted: number; skipped: number }> {
  return runWithTransientRetry(() =>
    sql.begin(async (tx) => {
      let inserted = 0;
      let skipped = 0;

      for (const row of chunk) {
        const [existingIdentity] = await tx<{ objectId: string }[]>`
          select i.object_id as "objectId"
          from public.source_identity i
          where i.adapter_id = ${CONNECTIONS_CSV_ADAPTER_ID}
            and i.identity_kind = ${row.identityKind}
            and i.external_key = ${row.externalKey}
          limit 1
        `;

        let existingPersonId = existingIdentity?.objectId ?? null;
        if (!existingPersonId && row.profileUrl) {
          const withoutSlash = row.profileUrl.replace(/\/+$/, "");
          const [existingByUrl] = await tx<{ id: string }[]>`
            select id from public.person
            where lower(profile_url) = ${row.profileUrl.toLowerCase()}
               or lower(profile_url) = ${withoutSlash.toLowerCase()}
            limit 1
          `;
          existingPersonId = existingByUrl?.id ?? null;
        }

        if (existingPersonId) {
          skipped++;
          continue;
        }

        const personId = randomUUID();
        const connectedAt = row.connectedOnIso ? new Date(row.connectedOnIso) : now;
        await tx`
          insert into public.object_ref (id, kind, attention_tier)
          values (${personId}, 'person', 'dormant')
        `;
        await tx`
          insert into public.person (id, profile_url, name, headline, captured_at)
          values (${personId}, ${row.profileUrl}, ${row.fullName}, ${row.headline}, ${connectedAt})
        `;
        await tx`
          insert into public.source_identity (
            object_id, adapter_id, identity_kind, external_key, canonical_url, resolution_layer
          ) values (
            ${personId}, ${CONNECTIONS_CSV_ADAPTER_ID}, ${row.identityKind},
            ${row.externalKey}, ${row.profileUrl}, 'extracted'
          )
        `;

        let orgId: string | null = null;
        if (row.company) {
          const slug = normalizeSlug(row.company);
          const [existingOrg] = await tx<{ id: string }[]>`
            select id from public.organisation where slug = ${slug} limit 1
          `;
          if (existingOrg) {
            orgId = existingOrg.id;
          } else {
            orgId = randomUUID();
            await tx`
              insert into public.object_ref (id, kind, attention_tier)
              values (${orgId}, 'organisation', 'dormant')
            `;
            await tx`
              insert into public.organisation (id, slug, display_name)
              values (${orgId}, ${slug}, ${row.company})
            `;
          }
        }

        if (row.position || orgId) {
          await tx`
            insert into public.role (person_id, organisation_id, title, is_current, is_primary, sort_index)
            values (${personId}, ${orgId}, ${row.position ?? "Connection"}, true, true, 0)
          `;
        }

        inserted++;
      }

      return { inserted, skipped };
    }),
  );
}

async function writeSavedPostsChunk(
  sql: ReturnType<typeof postgres>,
  chunk: Array<{ rowNumber: number; item: SavedPostImportItem }>,
  now: Date,
): Promise<{ inserted: number; skipped: number }> {
  return runWithTransientRetry(() =>
    sql.begin(async (tx) => {
      let inserted = 0;
      let skipped = 0;

      for (const { item } of chunk) {
        const identity = resolveSavedPostIdentity(item);
        if (!identity) {
          skipped++;
          continue;
        }
        const [existingIdentity] = await tx<{ objectId: string }[]>`
          select object_id as "objectId"
          from public.source_identity
          where adapter_id = ${identity.adapterId}
            and identity_kind = ${identity.identityKind}
            and external_key = ${identity.externalKey}
          limit 1
        `;

        let existingArtifactId = existingIdentity?.objectId ?? null;
        if (!existingArtifactId) {
          const [existingArtifact] = await tx<{ id: string }[]>`
            select id from public.artifact
            where migration_key = ${identity.migrationKey}
               or (${identity.urn}::text is not null and urn = ${identity.urn})
            limit 1
          `;
          existingArtifactId = existingArtifact?.id ?? null;
        }

        if (existingArtifactId) {
          skipped++;
          continue;
        }

        const artifactId = randomUUID();
        const publishedAt = parseIsoOrLinkedinDate(item.publishedAt);
        const precision = publishedAt ? "day" : "absent";
        const capturedAt = parseIsoOrLinkedinDate(item.savedAt) ?? now;
        const authorSnapshot =
          item.authorName && item.authorHeadline
            ? `${item.authorName} · ${item.authorHeadline}`
            : item.authorHeadline ?? item.authorName ?? null;
        const hashtags = item.hashtags?.length
          ? [...new Set(item.hashtags.map((t) => t.replace(/^#/, "").trim().toLowerCase()).filter(Boolean))]
          : [];

        await tx`
          insert into public.object_ref (id, kind, attention_tier)
          values (${artifactId}, 'artifact', 'dormant')
        `;
        await tx`
          insert into public.artifact (
            id, type, source_url, urn, migration_key,
            published_at, published_precision, post_type, body_text,
            hashtags, author_headline_snapshot, captured_at, last_captured_at
          ) values (
            ${artifactId}, ${identity.type}, ${identity.sourceUrl}, ${identity.urn},
            ${identity.migrationKey}, ${publishedAt}, ${precision}, ${item.postType ?? null},
            ${item.bodyText}, ${hashtags}, ${authorSnapshot}, ${capturedAt}, ${now}
          )
        `;
        await tx`
          insert into public.source_identity (
            object_id, adapter_id, identity_kind, external_key, canonical_url, resolution_layer
          ) values (
            ${artifactId}, ${identity.adapterId}, ${identity.identityKind},
            ${identity.externalKey}, ${identity.sourceUrl}, 'extracted'
          )
        `;

        inserted++;
      }

      return { inserted, skipped };
    }),
  );
}

// ---- Signed-Out Public Post Fetch (For Saved_Items.csv Browser Imports) ----

async function fetchPublicLinkedinHtml(url: string, signal: AbortSignal): Promise<
  | { kind: "html"; html: string }
  | { kind: "auth_required" | "not_found" | "rate_limited" | "error"; reason: string }
> {
  const timeoutCtrl = new AbortController();
  const onAbort = () => timeoutCtrl.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => timeoutCtrl.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      credentials: "omit",
      redirect: "manual",
      signal: timeoutCtrl.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location") ?? "";
      const lowerLoc = location.toLowerCase();
      if (lowerLoc.includes("authwall") || lowerLoc.includes("/login") || lowerLoc.includes("/uas/") || lowerLoc.includes("checkpoint")) {
        return { kind: "auth_required", reason: "auth_required" };
      }
      try {
        const parsedLoc = new URL(location, url);
        const host = parsedLoc.hostname.toLowerCase();
        if (
          (host === "linkedin.com" || host.endsWith(".linkedin.com")) &&
          /^\/(?:posts|feed\/update|pulse)\//i.test(parsedLoc.pathname)
        ) {
          const second = await fetch(parsedLoc.toString(), {
            method: "GET",
            credentials: "omit",
            redirect: "manual",
            signal: timeoutCtrl.signal,
            headers: {
              "user-agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
              accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
          });
          if (second.status === 429 || second.status === 999) return { kind: "rate_limited", reason: `http_${second.status}` };
          if (second.status === 404 || second.status === 410) return { kind: "not_found", reason: `http_${second.status}` };
          if (second.status >= 300 && second.status < 400) return { kind: "auth_required", reason: "auth_required" };
          return { kind: "html", html: await second.text() };
        }
      } catch {
        // Fall through
      }
      return { kind: "auth_required", reason: "auth_required" };
    }

    if (response.status === 429 || response.status === 999) return { kind: "rate_limited", reason: `http_${response.status}` };
    if (response.status === 404 || response.status === 410) return { kind: "not_found", reason: `http_${response.status}` };
    if (response.status === 401 || response.status === 403) return { kind: "auth_required", reason: "auth_required" };
    if (!response.ok) return { kind: "error", reason: `http_${response.status}` };
    return { kind: "html", html: await response.text() };
  } catch (err) {
    return { kind: "error", reason: err instanceof Error ? err.message.slice(0, 120) : "fetch_failed" };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}

async function sleepAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return false;
  return new Promise((resolvePromise) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolvePromise(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolvePromise(false);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

// ---- Job Creation & Background Runner --------------------------------------

export async function createImportJob(
  sql: ReturnType<typeof postgres>,
  input:
    | {
        subKind: "connections_csv" | "saved_posts_json" | "saved_items_csv";
        fileName: string;
        rawText: string;
        sittingCap?: number;
        enableVision?: boolean;
      }
    | {
        subKind: "embed_remaining";
        target?: "both" | "person" | "artifact";
      },
): Promise<{ batchId: string; snapshot: ImportBatchSnapshot }> {
  const now = new Date();
  const batchId = randomUUID();

  if (input.subKind === "embed_remaining") {
    const target = input.target ?? "both";
    const counts = await readArchiveCounts(sql);
    const totalPending =
      target === "person"
        ? counts.unembeddedPeople
        : target === "artifact"
          ? counts.unembeddedArtifacts
          : counts.unembeddedPeople + counts.unembeddedArtifacts;

    const meta: ImportBatchMetaV2 = {
      v: 2,
      subKind: "embed_remaining",
      stage: "hydrating_and_embedding",
      currentTask: `Preparing search index for ${totalPending} dormant entries`,
      heartbeatAt: now.toISOString(),
      processedRows: 0,
      hydratedCount: 0,
      embeddedCount: 0,
      failedCount: 0,
      rateLimitUntil: null,
      failureReason: null,
      canResume: true,
      errors: [],
    };
    const sourceHash = sha256(`embed_remaining:${target}:${now.toISOString()}`);
    const fileName = "Dormant Search Indexing";
    const dbSourceKind = target === "person" ? "linkedin_connections_csv" : "linkedin_saved_posts_json";

    await sql`
      insert into public.import_batch (
        id, source_kind, source_hash, file_name, status, total_rows,
        inserted_count, skipped_count, error_count, last_cursor, error_summary, started_at
      ) values (
        ${batchId}, ${dbSourceKind}, ${sourceHash}, ${fileName}, 'running', ${totalPending},
        0, 0, 0, 0, ${JSON.stringify(serializeImportBatchMeta(meta))}::jsonb, ${now}
      )
    `;

    writeStagedJobPayload(batchId, { subKind: "embed_remaining", target });

    const snapshot = buildImportBatchSnapshot(
      {
        id: batchId,
        sourceKind: dbSourceKind,
        fileName,
        status: "running",
        totalRows: totalPending,
        insertedCount: 0,
        skippedCount: 0,
        errorCount: 0,
        lastCursor: 0,
        errorSummary: meta,
        startedAt: now,
        finishedAt: null,
      },
      { stagedFileExists: true, runningInMemory: true },
    );
    return { batchId, snapshot };
  }

  const { preview, sourceHash, staged } = buildImportPreview({
    subKind: input.subKind,
    fileName: input.fileName,
    rawText: input.rawText,
  });

  if (staged.subKind === "saved_items_csv") {
    staged.sittingCap = Math.max(10, Math.min(input.sittingCap ?? 250, 1000));
    staged.enableVision = input.enableVision ?? true;
  }

  const effectiveTotal =
    staged.subKind === "saved_items_csv"
      ? Math.min(staged.rows.length, staged.sittingCap)
      : preview.totalReady;

  const parseErrors =
    staged.subKind === "connections_csv" || staged.subKind === "saved_posts_json"
      ? staged.parseErrors
      : [];

  const meta: ImportBatchMetaV2 = {
    v: 2,
    subKind: input.subKind,
    stage: "writing_dormant",
    currentTask:
      input.subKind === "saved_items_csv"
        ? `Starting signed-out hydration for ${effectiveTotal} saved posts`
        : `Queued ${effectiveTotal} entries for Dormant Substratum`,
    heartbeatAt: now.toISOString(),
    processedRows: 0,
    hydratedCount: 0,
    embeddedCount: 0,
    failedCount: parseErrors.length,
    rateLimitUntil: null,
    failureReason: null,
    canResume: true,
    sittingCap: staged.subKind === "saved_items_csv" ? staged.sittingCap : undefined,
    errors: parseErrors.slice(0, 40),
  };

  const dbSourceKind =
    input.subKind === "connections_csv" ? "linkedin_connections_csv" : "linkedin_saved_posts_json";

  await sql`
    insert into public.import_batch (
      id, source_kind, source_hash, file_name, status, total_rows,
      inserted_count, skipped_count, error_count, last_cursor, error_summary, started_at
    ) values (
      ${batchId}, ${dbSourceKind}, ${sourceHash}, ${input.fileName.slice(0, 255)},
      'running', ${effectiveTotal}, 0, 0, ${parseErrors.length}, 0,
      ${JSON.stringify(serializeImportBatchMeta(meta))}::jsonb, ${now}
    )
  `;

  writeStagedJobPayload(batchId, staged);

  const snapshot = buildImportBatchSnapshot(
    {
      id: batchId,
      sourceKind: dbSourceKind,
      fileName: input.fileName,
      status: "running",
      totalRows: effectiveTotal,
      insertedCount: 0,
      skippedCount: 0,
      errorCount: parseErrors.length,
      lastCursor: 0,
      errorSummary: meta,
      startedAt: now,
      finishedAt: null,
    },
    { stagedFileExists: true, runningInMemory: true },
  );

  return { batchId, snapshot };
}

/**
 * Executes or resumes a durable import/hydration/embedding job in the server background.
 * Safe to invoke inside Next.js 16 `after()` — guarded against duplicate concurrent runs.
 */
export async function runImportJob(
  sql: ReturnType<typeof postgres>,
  batchId: string,
  options: { retryFailedOnly?: boolean } = {},
): Promise<void> {
  const registry = getRunnerRegistry();
  if (registry.activeControllers.has(batchId)) return;

  const controller = new AbortController();
  registry.activeControllers.set(batchId, controller);

  try {
    const [row] = await sql<ImportBatchRowInput[]>`
      select id, source_kind as "sourceKind", file_name as "fileName", status,
             total_rows as "totalRows", inserted_count as "insertedCount",
             skipped_count as "skippedCount", error_count as "errorCount",
             last_cursor as "lastCursor", error_summary as "errorSummary",
             started_at as "startedAt", finished_at as "finishedAt"
      from public.import_batch
      where id = ${batchId}
      limit 1
    `;
    if (!row) return;

    const { meta } = parseImportBatchMeta(row);
    const staged = readStagedJobPayload(batchId);

    if (!staged && meta.subKind !== "embed_remaining") {
      await updateBatchState(sql, batchId, {
        status: row.insertedCount > 0 ? "partial" : "failed",
        meta: {
          ...meta,
          stage: "failed",
          heartbeatAt: new Date().toISOString(),
          canResume: false,
          failureReason: "The temporary staged file for this earlier batch is no longer available. Re-drop the file to safely continue (existing entries are skipped automatically).",
        },
        finished: true,
      });
      return;
    }

    let insertedCount = row.insertedCount;
    let skippedCount = row.skippedCount;
    let errorCount = row.errorCount;
    let lastCursor = options.retryFailedOnly ? 0 : row.lastCursor;
    let hydratedCount = meta.hydratedCount;
    let embeddedCount = meta.embeddedCount;
    const errors: ImportErrorEntry[] = [...meta.errors];
    const now = new Date();

    const heartbeat = async (
      stage: ImportBatchMetaV2["stage"],
      currentTask: string,
      extra: Partial<ImportBatchMetaV2> = {},
    ) => {
      await updateBatchState(sql, batchId, {
        status: "running",
        insertedCount,
        skippedCount,
        errorCount,
        lastCursor,
        meta: {
          ...meta,
          ...extra,
          stage,
          currentTask,
          heartbeatAt: new Date().toISOString(),
          processedRows: lastCursor,
          hydratedCount,
          embeddedCount,
          failedCount: errorCount,
          canResume: true,
          errors: errors.slice(0, 40),
        },
      });
    };

    // ---- Stage 02: Writing Dormant / Public Hydration ----------------------
    let embedTarget: "person" | "artifact" | "both" = "both";
    let shouldEmbed = true;

    if (staged?.subKind === "connections_csv") {
      embedTarget = "person";
      shouldEmbed = staged.runEmbedAfter;
      const total = staged.rows.length;
      const totalChunks = Math.max(1, Math.ceil(total / CHUNK_SIZE));

      for (let offset = lastCursor; offset < total; offset += CHUNK_SIZE) {
        if (controller.signal.aborted) {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_user",
              currentTask: `Paused at contact ${lastCursor} of ${total}. Resume anytime.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              canResume: true,
              errors,
            },
          });
          return;
        }

        const chunk = staged.rows.slice(offset, offset + CHUNK_SIZE);
        const res = await writeConnectionsChunk(sql, chunk, now);
        insertedCount += res.inserted;
        skippedCount += res.skipped;
        lastCursor = offset + chunk.length;

        const chunkIndex = Math.ceil(lastCursor / CHUNK_SIZE);
        await heartbeat(
          "writing_dormant",
          `Writing dormant contacts, chunk ${chunkIndex} of ${totalChunks} (${lastCursor} of ${total})`,
        );
      }
    } else if (staged?.subKind === "saved_posts_json") {
      embedTarget = "artifact";
      shouldEmbed = staged.runEmbedAfter;
      const total = staged.items.length;
      const totalChunks = Math.max(1, Math.ceil(total / CHUNK_SIZE));

      for (let offset = lastCursor; offset < total; offset += CHUNK_SIZE) {
        if (controller.signal.aborted) {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_user",
              currentTask: `Paused at post ${lastCursor} of ${total}. Resume anytime.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              canResume: true,
              errors,
            },
          });
          return;
        }

        const chunk = staged.items.slice(offset, offset + CHUNK_SIZE);
        const res = await writeSavedPostsChunk(sql, chunk, now);
        insertedCount += res.inserted;
        skippedCount += res.skipped;
        lastCursor = offset + chunk.length;

        const chunkIndex = Math.ceil(lastCursor / CHUNK_SIZE);
        await heartbeat(
          "writing_dormant",
          `Writing dormant saved posts, chunk ${chunkIndex} of ${totalChunks} (${lastCursor} of ${total})`,
        );
      }
    } else if (staged?.subKind === "saved_items_csv") {
      embedTarget = "artifact";
      shouldEmbed = staged.runEmbedAfter;

      // Pre-skip URNs already in Neon so hydration only fetches genuinely missing posts
      const existingRows = await sql<{ urn: string }[]>`select urn from public.artifact where urn is not null`;
      const existingUrns = new Set(existingRows.map((r) => r.urn));

      const targetRows = staged.rows.slice(0, staged.sittingCap);
      const total = targetRows.length;
      let consecutiveRateLimits = 0;
      let geminiVisionExhausted = false;

      for (let idx = lastCursor; idx < total; idx++) {
        if (controller.signal.aborted) {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_user",
              currentTask: `Paused signed-out hydration at ${lastCursor} of ${total}. Resume anytime.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              canResume: true,
              errors,
            },
          });
          return;
        }

        const itemRow = targetRows[idx]!;
        if (existingUrns.has(itemRow.urn)) {
          skippedCount++;
          lastCursor = idx + 1;
          if (lastCursor % 10 === 0 || lastCursor === total) {
            await heartbeat("writing_dormant", `Checked ${lastCursor} of ${total} saved links (${hydratedCount} hydrated)`);
          }
          continue;
        }

        const fetched = await fetchPublicLinkedinHtml(itemRow.sourceUrl, controller.signal);
        if (controller.signal.aborted) {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_user",
              currentTask: `Paused signed-out hydration at ${lastCursor} of ${total}. Resume anytime.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              canResume: true,
              errors,
            },
          });
          return;
        }

        if (fetched.kind === "rate_limited") {
          consecutiveRateLimits++;
          if (consecutiveRateLimits >= MAX_CONSECUTIVE_RATE_LIMITS) {
            const resumeAt = new Date(Date.now() + 15 * 60_000).toISOString();
            await updateBatchState(sql, batchId, {
              status: "running",
              insertedCount,
              skippedCount,
              errorCount,
              lastCursor,
              meta: {
                ...meta,
                stage: "paused_rate_limit",
                currentTask: `Paused cleanly for LinkedIn rate limits after ${hydratedCount} hydrated posts. Resume later from item ${lastCursor + 1}.`,
                heartbeatAt: new Date().toISOString(),
                processedRows: lastCursor,
                hydratedCount,
                embeddedCount,
                failedCount: errorCount,
                rateLimitUntil: resumeAt,
                canResume: true,
                errors,
              },
            });
            return;
          }
        } else if (fetched.kind === "html") {
          consecutiveRateLimits = 0;
          const extracted = extractPublicLinkedinPostHtml(fetched.html, itemRow);
          if (extracted.status === "hydrated") {
            let finalItem = extracted.item;

            // Optional PDF carousel & smart Vision enrichment
            if (extracted.media.documentManifestUrl) {
              try {
                const pdf = await fetchPublicLinkedinDocumentPdf(extracted.media.documentManifestUrl);
                if (pdf) {
                  const parsedPdf = await extractPdfCarouselText(pdf.bytes);
                  if (parsedPdf.text && !parsedPdf.needsVisionFallback) {
                    finalItem = {
                      ...finalItem,
                      bodyText: `${finalItem.bodyText}\n\n[Carousel Slides (${parsedPdf.pageCount} pages)]\n${parsedPdf.text}`.slice(0, 39_000),
                    };
                  } else if (staged.enableVision && !geminiVisionExhausted) {
                    try {
                      const vis = await analyzeMediaWithGemini({
                        mimeType: "application/pdf",
                        bytes: pdf.bytes,
                        postCaption: finalItem.bodyText,
                        postKind: "carousel_pdf",
                      });
                      finalItem = {
                        ...finalItem,
                        bodyText: `${finalItem.bodyText}\n\n${formatVisualExtractionBlock("Carousel Slides (Visual OCR)", vis)}`.slice(0, 39_000),
                      };
                    } catch (err) {
                      if (isDailyQuotaError(err)) geminiVisionExhausted = true;
                    }
                  }
                }
              } catch {
                // Non-fatal PDF failure
              }
            } else if (staged.enableVision && shouldRunVisionOnPost(finalItem, extracted.media)) {
              const firstImg = extracted.media.imageUrls[0];
              if (firstImg) {
                try {
                  const img = await fetchPublicImageBytes(firstImg);
                  if (img) {
                    let vis = null;
                    if (!geminiVisionExhausted) {
                      try {
                        vis = await analyzeMediaWithGemini({
                          mimeType: img.mimeType,
                          bytes: img.bytes,
                          postCaption: finalItem.bodyText,
                          postKind: "image",
                        });
                      } catch (err) {
                        if (isDailyQuotaError(err)) geminiVisionExhausted = true;
                      }
                    }
                    if (!vis) {
                      try {
                        vis = await analyzeImageWithGroqFallback({
                          mimeType: img.mimeType,
                          bytes: img.bytes,
                          postCaption: finalItem.bodyText,
                          postKind: "image",
                        });
                      } catch {
                        // Leave text caption intact
                      }
                    }
                    if (vis) {
                      finalItem = {
                        ...finalItem,
                        bodyText: `${finalItem.bodyText}\n\n${formatVisualExtractionBlock("Image Visual Summary", vis)}`.slice(0, 39_000),
                      };
                    }
                  }
                } catch {
                  // Non-fatal vision error
                }
              }
            }

            const written = await writeSavedPostsChunk(sql, [{ rowNumber: itemRow.rowNumber, item: finalItem }], now);
            insertedCount += written.inserted;
            skippedCount += written.skipped;
            hydratedCount++;
            existingUrns.add(itemRow.urn);
          } else {
            errorCount++;
            if (errors.length < 40) {
              errors.push({ row: itemRow.rowNumber, reason: extracted.status, detail: itemRow.urn });
            }
          }
        } else {
          consecutiveRateLimits = 0;
          errorCount++;
          if (errors.length < 40) {
            errors.push({ row: itemRow.rowNumber, reason: fetched.kind, detail: itemRow.urn });
          }
        }

        lastCursor = idx + 1;
        await heartbeat(
          "writing_dormant",
          `Hydrating public posts (${lastCursor} of ${total} checked · ${hydratedCount} retrieved)`,
        );

        if (idx + 1 < total) {
          const delay =
            HYDRATE_DELAY_MIN_MS + Math.floor(Math.random() * (HYDRATE_DELAY_MAX_MS - HYDRATE_DELAY_MIN_MS + 1));
          const ok = await sleepAbortable(delay, controller.signal);
          if (!ok) {
            await updateBatchState(sql, batchId, {
              status: "running",
              insertedCount,
              skippedCount,
              errorCount,
              lastCursor,
              meta: {
                ...meta,
                stage: "paused_user",
                currentTask: `Paused signed-out hydration at ${lastCursor} of ${total}. Resume anytime.`,
                heartbeatAt: new Date().toISOString(),
                processedRows: lastCursor,
                hydratedCount,
                embeddedCount,
                failedCount: errorCount,
                canResume: true,
                errors,
              },
            });
            return;
          }
        }
      }
    } else if (staged?.subKind === "embed_remaining") {
      embedTarget = staged.target;
      shouldEmbed = true;
    }

    // ---- Stage 03: Indexing / Embedding Dormant Records --------------------
    if (shouldEmbed && (insertedCount > 0 || meta.subKind === "embed_remaining")) {
      await heartbeat("hydrating_and_embedding", "Indexing newly archived entries for semantic search");

      try {
        const embedRes = await runDormantBatchEmbed(sql, {
          target: embedTarget,
          batchSize: 45,
          requestsPerMinute: 2,
          onProgress: ({ kind, embeddedPeople, embeddedArtifacts }) => {
            embeddedCount = embeddedPeople + embeddedArtifacts;
            if (meta.subKind === "embed_remaining") {
              lastCursor = embeddedCount;
            }
            void updateBatchState(sql, batchId, {
              status: "running",
              insertedCount,
              skippedCount,
              errorCount,
              lastCursor,
              meta: {
                ...meta,
                stage: "hydrating_and_embedding",
                currentTask: `Indexing dormant ${kind === "person" ? "contacts" : "posts"} for search (${embeddedCount} indexed)`,
                heartbeatAt: new Date().toISOString(),
                processedRows: lastCursor,
                hydratedCount,
                embeddedCount,
                failedCount: errorCount,
                canResume: true,
                errors,
              },
            }).catch(() => {});
          },
        });

        embeddedCount = embedRes.embeddedPeople + embedRes.embeddedArtifacts;
        if (meta.subKind === "embed_remaining") {
          lastCursor = embeddedCount;
        }

        if (embedRes.stoppedReason === "daily_quota_exhausted") {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_rate_limit",
              currentTask: `Paused search indexing after ${embeddedCount} entries due to Gemini daily quota. All imported entries are safely stored; resume once quota resets.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              rateLimitUntil: null,
              canResume: true,
              errors,
            },
          });
          return;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "embedding_interrupted";
        if (/429|quota|PerDay/i.test(msg)) {
          await updateBatchState(sql, batchId, {
            status: "running",
            insertedCount,
            skippedCount,
            errorCount,
            lastCursor,
            meta: {
              ...meta,
              stage: "paused_rate_limit",
              currentTask: `Paused search indexing due to API rate limits (${embeddedCount} indexed so far). Resume anytime.`,
              heartbeatAt: new Date().toISOString(),
              processedRows: lastCursor,
              hydratedCount,
              embeddedCount,
              failedCount: errorCount,
              rateLimitUntil: new Date(Date.now() + 60_000).toISOString(),
              canResume: true,
              errors,
            },
          });
          return;
        }
        // Embedding failure should NOT lose already-written dormant records; mark partial with clear reason
        errors.push({ row: 0, reason: "embedding_incomplete", detail: msg.slice(0, 120) });
        errorCount++;
      }
    }

    // ---- Stage 04: Complete ------------------------------------------------
    const finalStatus = errorCount > 0 ? "partial" : "completed";
    const keepStagedForRetry = finalStatus === "partial" && meta.subKind === "saved_items_csv";
    if (!keepStagedForRetry) {
      deleteStagedJobPayload(batchId);
    }

    await updateBatchState(sql, batchId, {
      status: finalStatus,
      insertedCount,
      skippedCount,
      errorCount,
      lastCursor,
      meta: {
        ...meta,
        stage: "complete",
        currentTask:
          meta.subKind === "embed_remaining"
            ? `Indexed ${embeddedCount} dormant entries for search.`
            : `Recorded ${insertedCount} new entries into the Dormant Substratum (${embeddedCount} indexed for search).`,
        heartbeatAt: new Date().toISOString(),
        processedRows: lastCursor,
        hydratedCount,
        embeddedCount,
        failedCount: errorCount,
        rateLimitUntil: null,
        failureReason: null,
        canResume: keepStagedForRetry,
        errors,
      },
      finished: true,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "import_failed";
    const friendly = humanizeImportErrorReason(rawMsg);
    try {
      const [current] = await sql<ImportBatchRowInput[]>`
        select id, source_kind as "sourceKind", file_name as "fileName", status,
               total_rows as "totalRows", inserted_count as "insertedCount",
               skipped_count as "skippedCount", error_count as "errorCount",
               last_cursor as "lastCursor", error_summary as "errorSummary",
               started_at as "startedAt", finished_at as "finishedAt"
        from public.import_batch
        where id = ${batchId}
        limit 1
      `;
      if (current) {
        const { meta } = parseImportBatchMeta(current);
        await updateBatchState(sql, batchId, {
          status: current.insertedCount > 0 ? "partial" : "failed",
          meta: {
            ...meta,
            stage: "failed",
            currentTask: friendly,
            heartbeatAt: new Date().toISOString(),
            failureReason: friendly,
            canResume: hasStagedJobPayload(batchId),
          },
          finished: true,
        });
      }
    } catch {
      // Ignore secondary DB failure
    }
  } finally {
    registry.activeControllers.delete(batchId);
  }
}

// ---- Dashboard State & Recovery Actions ------------------------------------

export interface ArchiveCounts {
  stampedCount: number;
  dormantCount: number;
  indexedDormantCount: number;
  unembeddedPeople: number;
  unembeddedArtifacts: number;
}

export async function readArchiveCounts(sql: ReturnType<typeof postgres>): Promise<ArchiveCounts> {
  const [tierRows, embedStats] = await Promise.all([
    sql<{ tier: string; count: number }[]>`
      select r.attention_tier as tier, count(*)::int as count
      from public.object_ref r
      where r.archived_at is null
        and r.kind in ('person', 'artifact')
        and not exists (select 1 from public.object_alias a where a.former_object_id = r.id)
      group by r.attention_tier
    `.catch(() => []),
    sql<{ unembeddedPeople: number; unembeddedArtifacts: number }[]>`
      select
        (
          select count(*)::int from public.person p
          join public.object_ref r on r.id = p.id and r.kind = 'person' and r.archived_at is null and r.attention_tier = 'dormant'
          where p.profile_embedding is null
            and not exists (select 1 from public.object_alias a where a.former_object_id = p.id)
        ) as "unembeddedPeople",
        (
          select count(*)::int from public.artifact a
          join public.object_ref r on r.id = a.id and r.kind = 'artifact' and r.archived_at is null and r.attention_tier = 'dormant'
          where a.item_embedding is null
            and a.body_text is not null
            and length(trim(a.body_text)) > 0
            and not exists (select 1 from public.object_alias al where al.former_object_id = a.id)
        ) as "unembeddedArtifacts"
    `.catch(() => [{ unembeddedPeople: 0, unembeddedArtifacts: 0 }]),
  ]);

  const stampedCount = tierRows.find((r) => r.tier === "stamped")?.count ?? 0;
  const dormantCount = tierRows.find((r) => r.tier === "dormant")?.count ?? 0;
  const unembeddedPeople = embedStats[0]?.unembeddedPeople ?? 0;
  const unembeddedArtifacts = embedStats[0]?.unembeddedArtifacts ?? 0;
  const indexedDormantCount = Math.max(0, dormantCount - unembeddedPeople - unembeddedArtifacts);

  return {
    stampedCount,
    dormantCount,
    indexedDormantCount,
    unembeddedPeople,
    unembeddedArtifacts,
  };
}

export async function listImportDashboardState(sql: ReturnType<typeof postgres>): Promise<{
  activeJobs: ImportBatchSnapshot[];
  history: ImportBatchSnapshot[];
  counts: ArchiveCounts;
}> {
  const [batchRows, counts] = await Promise.all([
    sql<ImportBatchRowInput[]>`
      select id, source_kind as "sourceKind", file_name as "fileName", status,
             total_rows as "totalRows", inserted_count as "insertedCount",
             skipped_count as "skippedCount", error_count as "errorCount",
             last_cursor as "lastCursor", error_summary as "errorSummary",
             started_at as "startedAt", finished_at as "finishedAt"
      from public.import_batch
      order by started_at desc
      limit 12
    `.catch(() => []),
    readArchiveCounts(sql),
  ]);

  const snapshots = batchRows.map((row) =>
    buildImportBatchSnapshot(row, {
      stagedFileExists: hasStagedJobPayload(row.id),
      runningInMemory: isJobRunningInMemory(row.id),
    }),
  );

  const activeJobs = snapshots.filter((s) => s.dbStatus === "running");
  const history = snapshots;

  return { activeJobs, history, counts };
}

export async function markBatchDismissedStale(
  sql: ReturnType<typeof postgres>,
  batchId: string,
): Promise<ImportBatchSnapshot | null> {
  requestJobPause(batchId);
  const [row] = await sql<ImportBatchRowInput[]>`
    select id, source_kind as "sourceKind", file_name as "fileName", status,
           total_rows as "totalRows", inserted_count as "insertedCount",
           skipped_count as "skippedCount", error_count as "errorCount",
           last_cursor as "lastCursor", error_summary as "errorSummary",
           started_at as "startedAt", finished_at as "finishedAt"
    from public.import_batch
    where id = ${batchId}
    limit 1
  `;
  if (!row) return null;

  const { meta } = parseImportBatchMeta(row);
  const finalStatus = row.insertedCount > 0 ? "partial" : "failed";
  const nextMeta: ImportBatchMetaV2 = {
    ...meta,
    stage: finalStatus === "partial" ? "complete" : "failed",
    currentTask:
      row.insertedCount > 0
        ? `Closed interrupted batch. ${row.insertedCount} imported entries remain safely stored.`
        : "Closed interrupted batch.",
    heartbeatAt: new Date().toISOString(),
    failureReason: "Batch was interrupted before completion.",
    canResume: hasStagedJobPayload(batchId),
  };

  await updateBatchState(sql, batchId, {
    status: finalStatus,
    meta: nextMeta,
    finished: true,
  });

  return buildImportBatchSnapshot(
    { ...row, status: finalStatus, errorSummary: nextMeta, finishedAt: new Date() },
    { stagedFileExists: hasStagedJobPayload(batchId), runningInMemory: false },
  );
}
