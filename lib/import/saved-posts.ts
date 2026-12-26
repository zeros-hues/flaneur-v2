import { createHash, randomUUID } from "node:crypto";
import type postgres from "postgres";
import { z } from "zod";
import { postPermalinkUrn } from "../capture/linkedin-post-id";
import { SOURCE_RESOLUTION_VERSION } from "../capture/source-plan";
import { DEFAULT_IMPORT_CHUNK_SIZE, MAX_IMPORT_CHUNK_SIZE } from "./connections-csv";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const POST_URN_RE = /^urn:li:(activity|ugcPost|share):\d+$/;

export const savedPostImportItemSchema = z
  .object({
    urn: z.string().trim().nullable().optional(),
    sourceUrl: z.string().trim().url(),
    authorName: z.string().trim().nullable().optional(),
    authorProfileUrl: z.string().trim().nullable().optional(),
    authorHeadline: z.string().trim().nullable().optional(),
    bodyText: z.string().trim().min(1).max(40_000),
    publishedAt: z.string().trim().nullable().optional(),
    savedAt: z.string().trim().nullable().optional(),
    postType: z.string().trim().max(80).nullable().optional(),
    hashtags: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  })
  .strict();

export type SavedPostImportItem = z.infer<typeof savedPostImportItemSchema>;

export interface ResolvedSavedPostIdentity {
  adapterId: "linkedin" | "web";
  type: "social_post" | "article";
  sourceUrl: string;
  urn: string | null;
  identityKind: string;
  externalKey: string;
  migrationKey: string;
}

export interface SavedPostsImportSummary {
  batchId: string | null;
  sourceKind: "linkedin_saved_posts_json";
  sourceHash: string;
  status: "completed" | "partial" | "dry_run";
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  duplicatesInFile: number;
  chunksProcessed: number;
  errors: Array<{ row: number; reason: string }>;
}

export interface SavedPostsImportProgress {
  chunkIndex: number;
  totalChunks: number;
  processed: number;
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
}

export interface ImportSavedPostsOptions {
  fileName?: string | null;
  chunkSize?: number;
  dryRun?: boolean;
  now?: Date;
  onProgress?: (progress: SavedPostsImportProgress) => void;
}

/**
 * Resolves a saved post into the EXACT capture-source-v1 source_identity and migration_key
 * used by lib/capture/source-plan.ts so future Le Billet re-captures seamlessly match
 * and promote the dormant artifact to 'stamped' with zero registered_source_conflict.
 */
export function resolveSavedPostIdentity(item: Pick<SavedPostImportItem, "urn" | "sourceUrl">): ResolvedSavedPostIdentity | null {
  let url: URL;
  try {
    url = new URL(item.sourceUrl);
  } catch {
    return null;
  }

  const suppliedUrn = item.urn && POST_URN_RE.test(item.urn) ? item.urn : null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const isLinkedin = host === "linkedin.com" || host.endsWith(".linkedin.com");

  if (isLinkedin || suppliedUrn) {
    const feedMatch = /^\/feed\/update\/(urn:li:(?:activity|ugcPost|share):\d+)\/?$/.exec(url.pathname);
    const urn = suppliedUrn ?? feedMatch?.[1] ?? postPermalinkUrn(item.sourceUrl);
    if (!urn) return null;

    const sourceUrl = `https://www.linkedin.com/feed/update/${urn}/`;
    const identityKind = "artifact_post_urn_sha256_v1";
    const externalKey = sha256(urn);
    const migrationKey = `${SOURCE_RESOLUTION_VERSION}:${sha256(JSON.stringify(["linkedin", identityKind, externalKey]))}`;
    return {
      adapterId: "linkedin",
      type: "social_post",
      sourceUrl,
      urn,
      identityKind,
      externalKey,
      migrationKey,
    };
  }

  const canonicalWebUrl = url.toString();
  const identityKind = "artifact_web_url_sha256_v1";
  const externalKey = sha256(canonicalWebUrl);
  const migrationKey = `${SOURCE_RESOLUTION_VERSION}:${sha256(JSON.stringify(["web", identityKind, externalKey]))}`;
  return {
    adapterId: "web",
    type: "article",
    sourceUrl: canonicalWebUrl,
    urn: null,
    identityKind,
    externalKey,
    migrationKey,
  };
}

function parseIsoOrLinkedinDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // LinkedIn CSV uses "YYYY-MM-DD HH:MM:SS" in UTC without a trailing Z.
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed);
}

function parsePublishedAt(raw: string | null | undefined): { publishedAt: Date | null; precision: "absent" | "day" } {
  const date = parseIsoOrLinkedinDate(raw);
  if (!date) return { publishedAt: null, precision: "absent" };
  return { publishedAt: date, precision: "day" };
}

function normalizeHashtags(hashtags: string[] | undefined): string[] {
  if (!hashtags?.length) return [];
  return [...new Set(hashtags.map((tag) => tag.replace(/^#/, "").trim().toLowerCase()).filter(Boolean))];
}

/**
 * Chunked, idempotent bulk importer for LinkedIn Saved Posts JSON exports.
 * - Inserts new artifacts strictly into the 'dormant' tier with zero synthetic encounters.
 * - Produces capture-source-v1 compatible source_identity keys for seamless Le Billet promotion.
 * - Never downgrades an existing 'stamped' artifact or overwrites user notes.
 */
export async function importSavedPosts(
  connection: ReturnType<typeof postgres>,
  rawItems: unknown[],
  options: ImportSavedPostsOptions = {},
): Promise<SavedPostsImportSummary> {
  const chunkSize = Math.max(1, Math.min(options.chunkSize ?? DEFAULT_IMPORT_CHUNK_SIZE, MAX_IMPORT_CHUNK_SIZE));
  const now = options.now ?? new Date();
  const sourceHash = sha256(JSON.stringify(rawItems));

  const validItems: Array<{
    rowNumber: number;
    item: SavedPostImportItem;
    identity: ResolvedSavedPostIdentity;
  }> = [];
  const errors: Array<{ row: number; reason: string }> = [];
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
    validItems.push({ rowNumber: i + 1, item: parsed.data, identity });
  }

  if (options.dryRun) {
    return {
      batchId: null,
      sourceKind: "linkedin_saved_posts_json",
      sourceHash,
      status: "dry_run",
      totalRows: validItems.length,
      insertedCount: 0,
      skippedCount: 0,
      errorCount: errors.length,
      duplicatesInFile,
      chunksProcessed: Math.ceil(validItems.length / chunkSize),
      errors: errors.slice(0, 50),
    };
  }

  const batchId = randomUUID();
  await connection`
    insert into public.import_batch (
      id, source_kind, source_hash, file_name, status, total_rows, error_count, error_summary, started_at
    ) values (
      ${batchId}, 'linkedin_saved_posts_json', ${sourceHash}, ${options.fileName ?? null},
      'running', ${validItems.length}, ${errors.length},
      ${errors.length ? JSON.stringify(errors.slice(0, 50)) : null}::jsonb,
      ${now}
    )
  `;

  let insertedCount = 0;
  let skippedCount = 0;
  let chunksProcessed = 0;
  const totalChunks = Math.ceil(validItems.length / chunkSize);

  try {
    for (let offset = 0; offset < validItems.length; offset += chunkSize) {
      const chunk = validItems.slice(offset, offset + chunkSize);
      const runChunk = async () =>
        connection.begin(async (tx) => {
          let chunkInserted = 0;
          let chunkSkipped = 0;

          for (const { item, identity } of chunk) {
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
              chunkSkipped++;
              continue;
            }

            const artifactId = randomUUID();
            const { publishedAt, precision } = parsePublishedAt(item.publishedAt);
            const capturedAt = parseIsoOrLinkedinDate(item.savedAt) ?? now;
            const authorSnapshot =
              item.authorName && item.authorHeadline
                ? `${item.authorName} · ${item.authorHeadline}`
                : item.authorHeadline ?? item.authorName ?? null;
            const hashtags = normalizeHashtags(item.hashtags);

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
                ${artifactId},
                ${identity.type},
                ${identity.sourceUrl},
                ${identity.urn},
                ${identity.migrationKey},
                ${publishedAt},
                ${precision},
                ${item.postType ?? null},
                ${item.bodyText},
                ${hashtags},
                ${authorSnapshot},
                ${capturedAt},
                ${now}
              )
            `;
            await tx`
              insert into public.source_identity (
                object_id, adapter_id, identity_kind, external_key, canonical_url, resolution_layer
              ) values (
                ${artifactId},
                ${identity.adapterId},
                ${identity.identityKind},
                ${identity.externalKey},
                ${identity.sourceUrl},
                'extracted'
              )
            `;

            chunkInserted++;
          }

          return { chunkInserted, chunkSkipped };
        });

      let chunkResult: { chunkInserted: number; chunkSkipped: number };
      for (let attempt = 0; ; attempt++) {
        try {
          chunkResult = await runChunk();
          break;
        } catch (err) {
          const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
          const transient =
            code === "CONNECTION_CLOSED" ||
            code === "CONNECTION_ENDED" ||
            code === "ECONNRESET" ||
            code === "ETIMEDOUT";
          if (!transient || attempt >= 2) throw err;
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }

      insertedCount += chunkResult.chunkInserted;
      skippedCount += chunkResult.chunkSkipped;
      chunksProcessed++;

      await connection`
        update public.import_batch
        set inserted_count = ${insertedCount},
            skipped_count = ${skippedCount},
            last_cursor = ${offset + chunk.length}
        where id = ${batchId}
      `;

      options.onProgress?.({
        chunkIndex: chunksProcessed,
        totalChunks,
        processed: offset + chunk.length,
        totalRows: validItems.length,
        insertedCount,
        skippedCount,
      });
    }

    const finalStatus = errors.length > 0 ? "partial" : "completed";
    await connection`
      update public.import_batch
      set status = ${finalStatus},
          inserted_count = ${insertedCount},
          skipped_count = ${skippedCount},
          error_count = ${errors.length},
          error_summary = ${errors.length ? JSON.stringify(errors.slice(0, 50)) : null}::jsonb,
          finished_at = now()
      where id = ${batchId}
    `;

    return {
      batchId,
      sourceKind: "linkedin_saved_posts_json",
      sourceHash,
      status: finalStatus,
      totalRows: validItems.length,
      insertedCount,
      skippedCount,
      errorCount: errors.length,
      duplicatesInFile,
      chunksProcessed,
      errors: errors.slice(0, 50),
    };
  } catch (error) {
    await connection`
      update public.import_batch
      set status = 'failed',
          inserted_count = ${insertedCount},
          skipped_count = ${skippedCount},
          error_count = ${errors.length + 1},
          error_summary = ${JSON.stringify([
            ...errors.slice(0, 49),
            { row: 0, reason: error instanceof Error ? error.message.slice(0, 200) : "import_failed" },
          ])}::jsonb,
          finished_at = now()
      where id = ${batchId}
    `;
    throw error;
  }
}
