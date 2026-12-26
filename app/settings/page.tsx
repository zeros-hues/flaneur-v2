import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { Settings } from "@/components/settings/Settings";
import { savedQuery } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { db, sql as directSql } from "@/lib/db";
import { listImportDashboardState } from "@/lib/import/job-runner";

export const metadata: Metadata = { title: "settings · flaneur" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireSession();
  const [resolvedParams, saved, dashboard] = await Promise.all([
    searchParams,
    db
      .select({ id: savedQuery.id, text: savedQuery.text, lastRunAt: savedQuery.lastRunAt })
      .from(savedQuery)
      .orderBy(desc(savedQuery.lastRunAt)),
    listImportDashboardState(directSql),
  ]);

  const requestedTab = resolvedParams?.tab;
  const hasActiveOrAttentionJob = dashboard.activeJobs.length > 0;
  const initialTab =
    requestedTab === "archive" || (requestedTab !== "general" && hasActiveOrAttentionJob)
      ? "archive"
      : "general";

  return (
    <Settings
      saved={saved.map((q) => ({ ...q, lastRunAt: q.lastRunAt?.toISOString() ?? null }))}
      initialTab={initialTab}
      initialActiveJobs={dashboard.activeJobs}
      initialImportHistory={dashboard.history}
      initialArchiveCounts={dashboard.counts}
    />
  );
}
