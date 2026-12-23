import { createHash } from "node:crypto";
import type postgres from "postgres";
import { parseDocument } from "../parsers/dom";

export const SPECIMEN_MAX_BYTES = 250_000;
export const SPECIMEN_MAX_DIMENSION = 4096;

export type SpecimenKind = "artifact" | "person";
export type SpecimenMime = "image/webp" | "image/jpeg" | "image/png";

export interface ExtractedSpecimen {
  kind: SpecimenKind;
  mime: SpecimenMime;
  width: number;
  height: number;
  byteLength: number;
  byteHash: string;
  bytes: Buffer;
}

const DATA_URL_RE = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\s]+)$/i;

function hasValidMagicBytes(mime: SpecimenMime, bytes: Buffer): boolean {
  if (mime === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  return false;
}

function parseDimension(raw: string | null, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(SPECIMEN_MAX_DIMENSION, Math.max(1, Math.round(n)));
}

/**
 * Inertly extracts and strictly validates an embedded Le Billet `<figure data-flaneur-specimen>`
 * image from raw captured HTML *before* normalization strips `[hidden]` and `<img>` nodes.
 * Rejects SVG, non-base64 URLs, oversized payloads (>250KB), and invalid binary headers.
 */
export function extractBilletSpecimen(html: string): ExtractedSpecimen | null {
  if (!html || !html.includes("data-flaneur-specimen")) return null;
  const document = parseDocument(html);
  const figure = document.querySelector("figure[data-flaneur-specimen]");
  if (!figure) return null;

  const rawKind = figure.getAttribute("data-flaneur-specimen")?.trim().toLowerCase();
  if (rawKind !== "artifact" && rawKind !== "person") return null;

  const img = figure.querySelector("img[src]");
  const src = img?.getAttribute("src")?.trim();
  if (!src) return null;

  const match = DATA_URL_RE.exec(src);
  if (!match) return null;

  const mime = match[1]!.toLowerCase() as SpecimenMime;
  const declaredMime = figure.getAttribute("data-flaneur-mime")?.trim().toLowerCase();
  if (declaredMime && declaredMime !== mime) return null;

  const b64 = match[2]!.replace(/\s+/g, "");
  if (!b64.length) return null;

  const bytes = Buffer.from(b64, "base64");
  if (bytes.length === 0 || bytes.length > SPECIMEN_MAX_BYTES) return null;
  if (!hasValidMagicBytes(mime, bytes)) return null;

  const width = parseDimension(img!.getAttribute("width"), 280);
  const height = parseDimension(img!.getAttribute("height"), 175);
  const byteHash = createHash("sha256").update(bytes).digest("hex");

  return {
    kind: rawKind,
    mime,
    width,
    height,
    byteLength: bytes.length,
    byteHash,
    bytes,
  };
}

/**
 * Persists an extracted Le Billet specimen linked to its snapshot (and artifact/person when known).
 * Idempotent on `snapshot_id`; never mutates snapshot raw HTML or `snapshot_representation`.
 */
export async function persistCaptureSpecimen(
  sql: postgres.TransactionSql,
  input: {
    snapshotId: string;
    artifactId?: string | null;
    personId?: string | null;
    specimen: ExtractedSpecimen;
  },
): Promise<void> {
  const [snap] = await sql<{ artifactId: string | null; personId: string | null }[]>`
    select artifact_id as "artifactId", person_id as "personId"
    from public.snapshot where id = ${input.snapshotId}
  `;
  const artifactId = input.artifactId ?? snap?.artifactId ?? null;
  const personId = input.personId ?? snap?.personId ?? null;
  const s = input.specimen;

  await sql`
    insert into public.capture_specimen
      (snapshot_id, artifact_id, person_id, kind, mime, width, height, byte_length, byte_hash, bytes)
    values
      (${input.snapshotId}, ${artifactId}, ${personId}, ${s.kind}, ${s.mime},
       ${s.width}, ${s.height}, ${s.byteLength}, ${s.byteHash}, ${s.bytes})
    on conflict (snapshot_id) do update set
      artifact_id = coalesce(excluded.artifact_id, public.capture_specimen.artifact_id),
      person_id = coalesce(excluded.person_id, public.capture_specimen.person_id)
  `;
}

export interface StoredSpecimenRecord {
  snapshotId: string;
  artifactId: string | null;
  personId: string | null;
  kind: SpecimenKind;
  mime: SpecimenMime;
  width: number;
  height: number;
  byteLength: number;
  byteHash: string;
  bytes: Buffer;
}

export async function readCaptureSpecimen(
  connection: ReturnType<typeof postgres>,
  snapshotId: string,
): Promise<StoredSpecimenRecord | null> {
  const [row] = await connection<StoredSpecimenRecord[]>`
    select snapshot_id as "snapshotId", artifact_id as "artifactId", person_id as "personId",
      kind, mime, width, height, byte_length as "byteLength", byte_hash as "byteHash", bytes
    from public.capture_specimen
    where snapshot_id = ${snapshotId}
    limit 1
  `;
  if (!row) return null;
  return { ...row, bytes: Buffer.from(row.bytes) };
}
