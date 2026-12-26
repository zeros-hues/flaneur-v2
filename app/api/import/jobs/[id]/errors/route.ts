import { sql } from "@/lib/db";
import {
  buildImportBatchSnapshot,
  type ImportBatchRowInput,
} from "@/lib/import/job-metadata";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Downloads a clean plain-English CSV breakdown of skipped/failed rows for an import batch. */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
  const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
  if (denied) return denied;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "invalid_batch_id" }, { status: 400 });
  }

  const [row] = await sql<ImportBatchRowInput[]>`
    select id, source_kind as "sourceKind", file_name as "fileName", status,
           total_rows as "totalRows", inserted_count as "insertedCount",
           skipped_count as "skippedCount", error_count as "errorCount",
           last_cursor as "lastCursor", error_summary as "errorSummary",
           started_at as "startedAt", finished_at as "finishedAt"
    from public.import_batch where id = ${id} limit 1
  `;
  if (!row) {
    return Response.json({ error: "batch_not_found" }, { status: 404 });
  }

  const snap = buildImportBatchSnapshot(row);
  const lines = [
    "row,reason,explanation,detail",
    ...snap.errors.map((e) =>
      [
        String(e.row),
        escapeCsvCell(e.reason),
        escapeCsvCell(e.label),
        escapeCsvCell(e.detail ?? ""),
      ].join(","),
    ),
  ];

  const safeSlug = (snap.fileName || "import").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 60);
  return new Response(lines.join("\r\n"), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${safeSlug}-skipped-rows.csv"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
