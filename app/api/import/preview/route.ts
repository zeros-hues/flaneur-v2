import { z } from "zod";
import { buildImportPreview } from "@/lib/import/job-runner";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB safety cap

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const previewPayloadSchema = z
  .object({
    subKind: z.enum(["connections_csv", "saved_posts_json", "saved_items_csv"]),
    fileName: z.string().trim().min(1).max(255),
    rawText: z.string().min(1),
  })
  .strict();

/** Stateless dry-run preview endpoint returning counts, sample rows, and skipped-row warnings. */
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

    const parsed = previewPayloadSchema.safeParse(json);
    if (!parsed.success) {
      return Response.json({ error: "invalid_preview_payload" }, { status: 400, headers: BASE_HEADERS });
    }

    try {
      const { preview } = buildImportPreview(parsed.data);
      return Response.json(preview, { status: 200, headers: BASE_HEADERS });
    } catch (err) {
      const code = err instanceof Error && err.message === "INVALID_SAVED_POSTS_FORMAT"
        ? "invalid_saved_posts_format"
        : "unreadable_file";
      return Response.json({ error: code }, { status: 400, headers: BASE_HEADERS });
    }
  } catch {
    return Response.json({ error: "preview_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
