import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { timestamptz } from "./columns";

export const importBatch = pgTable(
  "import_batch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceKind: text("source_kind").notNull(),
    sourceHash: text("source_hash").notNull(),
    fileName: text("file_name"),
    status: text("status").notNull(),
    totalRows: integer("total_rows").notNull().default(0),
    insertedCount: integer("inserted_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    lastCursor: integer("last_cursor").notNull().default(0),
    errorSummary: jsonb("error_summary").$type<Array<{ row: number; reason: string }>>(),
    startedAt: timestamptz("started_at").notNull().defaultNow(),
    finishedAt: timestamptz("finished_at"),
  },
  (t) => [
    index("import_batch_source_hash_idx").on(t.sourceKind, t.sourceHash, t.startedAt),
    check("import_batch_source_kind", sql`${t.sourceKind} in ('linkedin_connections_csv','linkedin_saved_posts_json')`),
    check("import_batch_status", sql`${t.status} in ('running','completed','partial','failed')`),
    check("import_batch_source_hash", sql`${t.sourceHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "import_batch_counts",
      sql`${t.totalRows} >= 0 and ${t.insertedCount} >= 0 and ${t.skippedCount} >= 0 and ${t.errorCount} >= 0 and ${t.lastCursor} >= 0`,
    ),
  ],
);
