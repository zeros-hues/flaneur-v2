import { createHash, randomUUID } from "node:crypto";
import type postgres from "postgres";

export const CONNECTIONS_CSV_ADAPTER_ID = "linkedin_csv";
export const CONNECTIONS_CSV_URL_IDENTITY_KIND = "csv_connection_url_sha256_v1";
export const CONNECTIONS_CSV_NAME_IDENTITY_KIND = "csv_connection_name_sha256_v1";
export const DEFAULT_IMPORT_CHUNK_SIZE = 40;
export const MAX_IMPORT_CHUNK_SIZE = 50;

export interface ParsedConnectionRow {
  rowNumber: number;
  firstName: string;
  lastName: string;
  fullName: string;
  profileUrl: string | null;
  company: string | null;
  position: string | null;
  headline: string | null;
  connectedOn: Date | null;
  identityKind: string;
  externalKey: string;
}

export interface ConnectionCsvParseError {
  row: number;
  reason: string;
}

export interface ParsedConnectionsCsv {
  sourceHash: string;
  rows: ParsedConnectionRow[];
  duplicatesInFile: number;
  errors: ConnectionCsvParseError[];
}

export interface ImportBatchSummary {
  batchId: string | null;
  sourceKind: "linkedin_connections_csv";
  sourceHash: string;
  status: "completed" | "partial" | "dry_run";
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  duplicatesInFile: number;
  chunksProcessed: number;
  errors: ConnectionCsvParseError[];
}

export interface ImportConnectionsProgress {
  chunkIndex: number;
  totalChunks: number;
  processed: number;
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
}

export interface ImportConnectionsOptions {
  fileName?: string | null;
  chunkSize?: number;
  dryRun?: boolean;
  now?: Date;
  onProgress?: (progress: ImportConnectionsProgress) => void;
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Zero-dependency RFC-4180 CSV parser supporting UTF-8 BOM, quoted fields, embedded newlines, and "" escapes. */
export function parseCsvRecords(rawInput: string): string[][] {
  const input = rawInput.charCodeAt(0) === 0xfeff ? rawInput.slice(1) : rawInput;
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i++;
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }
  return records;
}

/** Canonicalizes a LinkedIn profile URL to https://www.linkedin.com/in/<lowercase-slug>/. */
export function normalizeLinkedinProfileUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    const match = /^\/in\/([^/?#]+)/i.exec(parsed.pathname);
    if (!match?.[1]) return null;
    const slug = decodeURIComponent(match[1]).trim().toLowerCase();
    if (!slug || slug.includes("/")) return null;
    return `https://www.linkedin.com/in/${encodeURIComponent(slug)}/`;
  } catch {
    return null;
  }
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/** Parses LinkedIn's "DD Mon YYYY" (e.g. "14 Aug 2024") or ISO date strings into UTC Date. */
export function parseLinkedinConnectedDate(raw: string | null | undefined): Date | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const dmY = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(trimmed);
  if (dmY) {
    const day = Number(dmY[1]);
    const monthKey = dmY[2]!.slice(0, 3).toLowerCase();
    const year = Number(dmY[3]);
    const month = MONTH_INDEX[monthKey];
    if (month !== undefined && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      const date = new Date(Date.UTC(year, month, day));
      if (!Number.isNaN(date.getTime())) return date;
    }
  }
  const iso = Date.parse(trimmed);
  if (!Number.isNaN(iso)) {
    return new Date(iso);
  }
  return null;
}

export function slugifyOrganisation(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || `org-${sha256(name.trim().toLowerCase()).slice(0, 12)}`;
}

function normalizeHeader(cell: string): string {
  return cell.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Parses a LinkedIn Connections.csv export (automatically skipping LinkedIn's 3-line preamble).
 */
export function parseConnectionsCsv(csvText: string): ParsedConnectionsCsv {
  const sourceHash = sha256(csvText.replace(/\r\n/g, "\n"));
  const records = parseCsvRecords(csvText);
  const errors: ConnectionCsvParseError[] = [];

  let headerIdx = -1;
  for (let i = 0; i < Math.min(records.length, 25); i++) {
    const headers = records[i]!.map(normalizeHeader);
    if (headers.includes("first name") && headers.includes("last name")) {
      headerIdx = i;
      break;
    }
  }

  if (headerIdx === -1) {
    return {
      sourceHash,
      rows: [],
      duplicatesInFile: 0,
      errors: [{ row: 1, reason: "missing_connections_csv_header" }],
    };
  }

  const headers = records[headerIdx]!.map(normalizeHeader);
  const col = (name: string) => headers.indexOf(name);
  const idxFirst = col("first name");
  const idxLast = col("last name");
  const idxUrl = col("url");
  const idxCompany = col("company");
  const idxPosition = col("position");
  const idxConnectedOn = col("connected on");

  const rows: ParsedConnectionRow[] = [];
  const seenKeys = new Set<string>();
  let duplicatesInFile = 0;

  for (let r = headerIdx + 1; r < records.length; r++) {
    const record = records[r]!;
    if (record.every((cell) => cell.trim() === "")) continue;

    const firstName = (record[idxFirst] ?? "").trim();
    const lastName = (record[idxLast] ?? "").trim();
    const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();
    if (!fullName) {
      errors.push({ row: r + 1, reason: "missing_person_name" });
      continue;
    }

    const rawUrl = idxUrl >= 0 ? (record[idxUrl] ?? "").trim() : "";
    const profileUrl = normalizeLinkedinProfileUrl(rawUrl);
    if (rawUrl && !profileUrl) {
      errors.push({ row: r + 1, reason: "invalid_linkedin_profile_url" });
    }

    const company = idxCompany >= 0 ? (record[idxCompany] ?? "").trim() || null : null;
    const position = idxPosition >= 0 ? (record[idxPosition] ?? "").trim() || null : null;
    const connectedOn = idxConnectedOn >= 0 ? parseLinkedinConnectedDate(record[idxConnectedOn]) : null;
    const headline =
      position && company ? `${position} at ${company}` : position ?? (company ? `At ${company}` : null);

    const identityKind = profileUrl ? CONNECTIONS_CSV_URL_IDENTITY_KIND : CONNECTIONS_CSV_NAME_IDENTITY_KIND;
    const externalKey = profileUrl
      ? sha256(profileUrl)
      : sha256(
          JSON.stringify([
            fullName.toLowerCase(),
            (company ?? "").toLowerCase(),
            (position ?? "").toLowerCase(),
          ]),
        );

    const dedupeKey = `${identityKind}:${externalKey}`;
    if (seenKeys.has(dedupeKey)) {
      duplicatesInFile++;
      continue;
    }
    seenKeys.add(dedupeKey);

    rows.push({
      rowNumber: r + 1,
      firstName,
      lastName,
      fullName,
      profileUrl,
      company,
      position,
      headline,
      connectedOn,
      identityKind,
      externalKey,
    });
  }

  return { sourceHash, rows, duplicatesInFile, errors };
}

async function ensureDormantOrganisation(
  tx: postgres.TransactionSql,
  displayName: string,
): Promise<string> {
  const slug = slugifyOrganisation(displayName);
  const [existing] = await tx<{ id: string }[]>`
    select id from public.organisation where slug = ${slug} limit 1
  `;
  if (existing) return existing.id;

  const orgId = randomUUID();
  await tx`
    insert into public.object_ref (id, kind, attention_tier)
    values (${orgId}, 'organisation', 'dormant')
    on conflict (id) do nothing
  `;
  await tx`
    insert into public.organisation (id, slug, display_name)
    values (${orgId}, ${slug}, ${displayName})
  `;
  return orgId;
}

/**
 * Chunked, idempotent bulk importer for LinkedIn Connections.csv.
 * - Inserts new connections strictly into the 'dormant' tier with zero synthetic encounters.
 * - Processes 25–50 rows per transaction to avoid 0007 deferred FOR EACH ROW trigger amplification.
 * - Never downgrades an existing 'stamped' person or overwrites user notes.
 */
export async function importConnectionsCsv(
  connection: ReturnType<typeof postgres>,
  csvText: string,
  options: ImportConnectionsOptions = {},
): Promise<ImportBatchSummary> {
  const parsed = parseConnectionsCsv(csvText);
  const chunkSize = Math.max(1, Math.min(options.chunkSize ?? DEFAULT_IMPORT_CHUNK_SIZE, MAX_IMPORT_CHUNK_SIZE));
  const now = options.now ?? new Date();

  if (options.dryRun) {
    return {
      batchId: null,
      sourceKind: "linkedin_connections_csv",
      sourceHash: parsed.sourceHash,
      status: "dry_run",
      totalRows: parsed.rows.length,
      insertedCount: 0,
      skippedCount: 0,
      errorCount: parsed.errors.length,
      duplicatesInFile: parsed.duplicatesInFile,
      chunksProcessed: Math.ceil(parsed.rows.length / chunkSize),
      errors: parsed.errors.slice(0, 50),
    };
  }

  const batchId = randomUUID();
  await connection`
    insert into public.import_batch (
      id, source_kind, source_hash, file_name, status, total_rows, error_count, error_summary, started_at
    ) values (
      ${batchId}, 'linkedin_connections_csv', ${parsed.sourceHash}, ${options.fileName ?? null},
      'running', ${parsed.rows.length}, ${parsed.errors.length},
      ${parsed.errors.length ? JSON.stringify(parsed.errors.slice(0, 50)) : null}::jsonb,
      ${now}
    )
  `;

  let insertedCount = 0;
  let skippedCount = 0;
  let chunksProcessed = 0;
  const runtimeErrors: ConnectionCsvParseError[] = [...parsed.errors];

  try {
    for (let offset = 0; offset < parsed.rows.length; offset += chunkSize) {
      const chunk = parsed.rows.slice(offset, offset + chunkSize);
      const chunkResult = await connection.begin(async (tx) => {
        let chunkInserted = 0;
        let chunkSkipped = 0;

        for (const item of chunk) {
          const [existingIdentity] = await tx<{ objectId: string }[]>`
            select i.object_id as "objectId"
            from public.source_identity i
            where i.adapter_id = ${CONNECTIONS_CSV_ADAPTER_ID}
              and i.identity_kind = ${item.identityKind}
              and i.external_key = ${item.externalKey}
            limit 1
          `;

          let existingPersonId = existingIdentity?.objectId ?? null;
          if (!existingPersonId && item.profileUrl) {
            const trimmedNoSlash = item.profileUrl.replace(/\/+$/, "");
            const [existingByUrl] = await tx<{ id: string }[]>`
              select id from public.person
              where lower(profile_url) = ${item.profileUrl}
                 or lower(profile_url) = ${trimmedNoSlash}
              limit 1
            `;
            existingPersonId = existingByUrl?.id ?? null;
          }

          if (existingPersonId) {
            if (item.headline) {
              await tx`
                update public.person
                set headline = coalesce(headline, ${item.headline})
                where id = ${existingPersonId} and headline is null
              `;
            }
            chunkSkipped++;
            continue;
          }

          const personId = randomUUID();
          await tx`
            insert into public.object_ref (id, kind, attention_tier)
            values (${personId}, 'person', 'dormant')
          `;
          await tx`
            insert into public.person (id, profile_url, name, headline, first_captured_at)
            values (
              ${personId},
              ${item.profileUrl},
              ${item.fullName},
              ${item.headline},
              ${item.connectedOn ?? now}
            )
          `;
          await tx`
            insert into public.source_identity (
              object_id, adapter_id, identity_kind, external_key, canonical_url, resolution_layer
            ) values (
              ${personId},
              ${CONNECTIONS_CSV_ADAPTER_ID},
              ${item.identityKind},
              ${item.externalKey},
              ${item.profileUrl},
              'extracted'
            )
          `;

          if (item.company || item.position) {
            const orgId = item.company ? await ensureDormantOrganisation(tx, item.company) : null;
            await tx`
              insert into public.role (
                id, person_id, organisation_id, title, is_current, is_primary, sort_index
              ) values (
                ${randomUUID()},
                ${personId},
                ${orgId},
                ${item.position ?? "Member"},
                true,
                true,
                0
              )
            `;
          }

          chunkInserted++;
        }

        return { chunkInserted, chunkSkipped };
      });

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
        totalChunks: Math.ceil(parsed.rows.length / chunkSize),
        processed: offset + chunk.length,
        totalRows: parsed.rows.length,
        insertedCount,
        skippedCount,
      });
    }

    const finalStatus = runtimeErrors.length > 0 ? "partial" : "completed";
    await connection`
      update public.import_batch
      set status = ${finalStatus},
          inserted_count = ${insertedCount},
          skipped_count = ${skippedCount},
          error_count = ${runtimeErrors.length},
          error_summary = ${runtimeErrors.length ? JSON.stringify(runtimeErrors.slice(0, 50)) : null}::jsonb,
          finished_at = now()
      where id = ${batchId}
    `;

    return {
      batchId,
      sourceKind: "linkedin_connections_csv",
      sourceHash: parsed.sourceHash,
      status: finalStatus,
      totalRows: parsed.rows.length,
      insertedCount,
      skippedCount,
      errorCount: runtimeErrors.length,
      duplicatesInFile: parsed.duplicatesInFile,
      chunksProcessed,
      errors: runtimeErrors.slice(0, 50),
    };
  } catch (error) {
    await connection`
      update public.import_batch
      set status = 'failed',
          inserted_count = ${insertedCount},
          skipped_count = ${skippedCount},
          error_count = ${runtimeErrors.length + 1},
          error_summary = ${JSON.stringify([
            ...runtimeErrors.slice(0, 49),
            { row: 0, reason: error instanceof Error ? error.message.slice(0, 200) : "import_failed" },
          ])}::jsonb,
          finished_at = now()
      where id = ${batchId}
    `;
    throw error;
  }
}
