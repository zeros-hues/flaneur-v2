import { after } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import {
  buildImportBatchSnapshot,
  parseImportBatchMeta,
  serializeImportBatchMeta,
  type ImportBatchRowInput,
} from "@/lib/import/job-metadata";
import {
  hasStagedJobPayload,
  isJobRunningInMemory,
  markBatchDismissedStale,
  requestJobPause,
  runImportJob,
} from "@/lib/import/job-runner";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const actionSchema = z
  .object({
    action: z.enum(["resume", "retry_failed", "pause", "dismiss_stale"]),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return Response.json({ error: "invalid_batch_id" }, { status: 400, headers: BASE_HEADERS });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
    }

    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "invalid_action" }, { status: 400, headers: BASE_HEADERS });
    }

    const { action } = parsed.data;

    if (action === "pause") {
      const signaled = requestJobPause(id);
      if (!signaled) {
        // Not actively running in memory — still mark paused cleanly if running in DB
        const [row] = await sql<ImportBatchRowInput[]>`
          select id, source_kind as "sourceKind", file_name as "fileName", status,
                 total_rows as "totalRows", inserted_count as "insertedCount",
                 skipped_count as "skippedCount", error_count as "errorCount",
                 last_cursor as "lastCursor", error_summary as "errorSummary",
                 started_at as "startedAt", finished_at as "finishedAt"
          from public.import_batch where id = ${id} limit 1
        `;
        if (!row) return Response.json({ error: "batch_not_found" }, { status: 404, headers: BASE_HEADERS });
        const { meta } = parseImportBatchMeta(row);
        const nextMeta = serializeImportBatchMeta({
          ...meta,
          stage: "paused_user",
          currentTask: "Paused by user. Resume anytime.",
          heartbeatAt: new Date().toISOString(),
          canResume: hasStagedJobPayload(id) || meta.subKind === "embed_remaining",
        });
        await sql`
          update public.import_batch
          set error_summary = ${JSON.stringify(nextMeta)}::jsonb
          where id = ${id} and status = 'running'
        `;
      }
      return Response.json({ ok: true, action: "pause" }, { status: 200, headers: BASE_HEADERS });
    }

    if (action === "dismiss_stale") {
      const updated = await markBatchDismissedStale(sql, id);
      if (!updated) return Response.json({ error: "batch_not_found" }, { status: 404, headers: BASE_HEADERS });
      return Response.json({ ok: true, job: updated }, { status: 200, headers: BASE_HEADERS });
    }

    // Resume or retry_failed
    const [row] = await sql<ImportBatchRowInput[]>`
      select id, source_kind as "sourceKind", file_name as "fileName", status,
             total_rows as "totalRows", inserted_count as "insertedCount",
             skipped_count as "skippedCount", error_count as "errorCount",
             last_cursor as "lastCursor", error_summary as "errorSummary",
             started_at as "startedAt", finished_at as "finishedAt"
      from public.import_batch where id = ${id} limit 1
    `;
    if (!row) {
      return Response.json({ error: "batch_not_found" }, { status: 404, headers: BASE_HEADERS });
    }

    const { meta } = parseImportBatchMeta(row);
    const hasStage = hasStagedJobPayload(id) || meta.subKind === "embed_remaining";
    if (!hasStage) {
      return Response.json({ error: "staged_payload_unavailable" }, { status: 409, headers: BASE_HEADERS });
    }

    if (!isJobRunningInMemory(id)) {
      const nextMeta = serializeImportBatchMeta({
        ...meta,
        stage: meta.subKind === "embed_remaining" ? "hydrating_and_embedding" : "writing_dormant",
        currentTask:
          action === "retry_failed"
            ? "Retrying previously skipped or failed items"
            : `Resuming from item ${row.lastCursor} of ${row.totalRows}`,
        heartbeatAt: new Date().toISOString(),
        rateLimitUntil: null,
        failureReason: null,
        canResume: true,
      });

      await sql`
        update public.import_batch
        set status = 'running',
            finished_at = null,
            error_summary = ${JSON.stringify(nextMeta)}::jsonb
        where id = ${id}
      `;

      after(async () => {
        await runImportJob(sql, id, { retryFailedOnly: action === "retry_failed" });
      });

      const snapshot = buildImportBatchSnapshot(
        { ...row, status: "running", errorSummary: nextMeta, finishedAt: null },
        { stagedFileExists: true, runningInMemory: true },
      );
      return Response.json({ ok: true, job: snapshot }, { status: 202, headers: BASE_HEADERS });
    }

    const snapshot = buildImportBatchSnapshot(row, { stagedFileExists: true, runningInMemory: true });
    return Response.json({ ok: true, job: snapshot }, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "action_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
