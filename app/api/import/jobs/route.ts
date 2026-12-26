import { after } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import {
  createImportJob,
  listImportDashboardState,
  runImportJob,
} from "@/lib/import/job-runner";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB cap

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const createFileJobSchema = z
  .object({
    subKind: z.enum(["connections_csv", "saved_posts_json", "saved_items_csv"]),
    fileName: z.string().trim().min(1).max(255),
    rawText: z.string().min(1),
    sittingCap: z.number().int().min(10).max(1000).optional(),
    enableVision: z.boolean().optional(),
  })
  .strict();

const createEmbedJobSchema = z
  .object({
    subKind: z.literal("embed_remaining"),
    target: z.enum(["both", "person", "artifact"]).optional(),
  })
  .strict();

const createJobSchema = z.union([createFileJobSchema, createEmbedJobSchema]);

/** Returns active/stalled jobs, recent batch ledger, and live archive tier & index counts. */
export async function GET(request: Request): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const state = await listImportDashboardState(sql);
    return Response.json(state, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "import_status_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}

/**
 * Stages a durable import/hydration job in Postgres + server disk, launches background execution
 * inside Next.js 16 `after()`, and returns `202 Accepted` immediately so page refreshes never
 * interrupt processing.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_UPLOAD_BYTES) {
      return Response.json({ error: "file_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_UPLOAD_BYTES) {
      return Response.json({ error: "file_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
    }

    const parsed = createJobSchema.safeParse(json);
    if (!parsed.success) {
      return Response.json({ error: "invalid_job_payload" }, { status: 400, headers: BASE_HEADERS });
    }

    let created: Awaited<ReturnType<typeof createImportJob>>;
    try {
      created = await createImportJob(sql, parsed.data);
    } catch (err) {
      const code = err instanceof Error && err.message === "INVALID_SAVED_POSTS_FORMAT"
        ? "invalid_saved_posts_format"
        : "job_create_failed";
      return Response.json({ error: code }, { status: 400, headers: BASE_HEADERS });
    }

    after(async () => {
      await runImportJob(sql, created.batchId);
    });

    return Response.json(
      { batchId: created.batchId, job: created.snapshot },
      { status: 202, headers: BASE_HEADERS },
    );
  } catch {
    return Response.json({ error: "import_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
