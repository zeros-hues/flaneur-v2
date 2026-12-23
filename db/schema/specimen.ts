import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { artifact, snapshot } from "./artifacts";
import { bytea, timestamptz } from "./columns";
import { person } from "./people";

export const captureSpecimen = pgTable(
  "capture_specimen",
  {
    snapshotId: uuid("snapshot_id")
      .primaryKey()
      .references(() => snapshot.id, { onDelete: "cascade" }),
    artifactId: uuid("artifact_id").references(() => artifact.id, { onDelete: "set null" }),
    personId: uuid("person_id").references(() => person.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    mime: text("mime").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    byteLength: integer("byte_length").notNull(),
    byteHash: text("byte_hash").notNull(),
    bytes: bytea("bytes").notNull(),
    extractedAt: timestamptz("extracted_at").notNull().defaultNow(),
  },
  (t) => [
    index("capture_specimen_artifact_idx").on(t.artifactId),
    index("capture_specimen_person_idx").on(t.personId),
    check("capture_specimen_kind", sql`${t.kind} in ('artifact','person')`),
    check("capture_specimen_mime", sql`${t.mime} in ('image/webp','image/jpeg','image/png')`),
    check(
      "capture_specimen_dimensions",
      sql`${t.width} > 0 and ${t.width} <= 4096 and ${t.height} > 0 and ${t.height} <= 4096`,
    ),
    check("capture_specimen_byte_length", sql`${t.byteLength} > 0 and ${t.byteLength} <= 250000`),
    check("capture_specimen_byte_hash", sql`${t.byteHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "capture_specimen_bytes_integrity",
      sql`octet_length(${t.bytes}) = ${t.byteLength} and encode(sha256(${t.bytes}), 'hex') = ${t.byteHash}`,
    ),
  ],
);
