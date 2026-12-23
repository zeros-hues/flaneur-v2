import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { Settings } from "@/components/settings/Settings";
import type { ImportHistoryRow } from "@/components/settings/ConnectionsImportPanel";
import { importBatch, savedQuery } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { db, sql as directSql } from "@/lib/db";

export const metadata: Metadata = { title: "settings — flaneur" };
export const dynamic = "force-dynamic";

const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

function formatBatchDate(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return "ARCHIVED";
  return `${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export default async function SettingsPage() {
  await requireSession();
  const [saved, batchRows, tierCounts] = await Promise.all([
    db
      .select({ id: savedQuery.id, text: savedQuery.text, lastRunAt: savedQuery.lastRunAt })
      .from(savedQuery)
      .orderBy(desc(savedQuery.lastRunAt)),
    db
      .select({
        id: importBatch.id,
        sourceKind: importBatch.sourceKind,
        fileName: importBatch.fileName,
        status: importBatch.status,
        totalRows: importBatch.totalRows,
        insertedCount: importBatch.insertedCount,
        skippedCount: importBatch.skippedCount,
        errorCount: importBatch.errorCount,
        startedAt: importBatch.startedAt,
      })
      .from(importBatch)
      .orderBy(desc(importBatch.startedAt))
      .limit(5)
      .catch(() => []),
    directSql<{ tier: string; count: number }[]>`
      select r.attention_tier as tier, count(*)::int as count
      from public.object_ref r
      where r.archived_at is null
        and r.kind in ('person', 'artifact')
        and not exists (select 1 from public.object_alias a where a.former_object_id = r.id)
      group by r.attention_tier
    `.catch(() => []),
  ]);

  const history: ImportHistoryRow[] = batchRows.map((row) => ({
    id: row.id,
    sourceKind: row.sourceKind,
    fileName: row.fileName,
    status: row.status,
    totalRows: row.totalRows,
    insertedCount: row.insertedCount,
    skippedCount: row.skippedCount,
    errorCount: row.errorCount,
    startedLabel: formatBatchDate(row.startedAt),
  }));

  const stampedCount = tierCounts.find((r) => r.tier === "stamped")?.count ?? 0;
  const dormantCount = tierCounts.find((r) => r.tier === "dormant")?.count ?? 0;

  return (
    <Settings
      saved={saved.map((q) => ({ ...q, lastRunAt: q.lastRunAt?.toISOString() ?? null }))}
      importHistory={history}
      stampedCount={stampedCount}
      dormantCount={dormantCount}
    />
  );
}
