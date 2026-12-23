import { z } from "zod";
import { sql } from "@/lib/db";
import { importSavedPosts } from "@/lib/import/saved-posts";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_JSON_BYTES = 10 * 1024 * 1024; // 10MB cap

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const payloadSchema = z
  .object({
    items: z.array(z.unknown()).max(10_000),
    fileName: z.string().trim().max(255).optional(),
    dryRun: z.boolean().optional(),
    chunkSize: z.number().int().min(1).max(50).optional(),
  })
  .strict();

/** Owner-authenticated endpoint to bulk-import Saved Posts JSON into the Dormant Substratum. */
export async function POST(request: Request): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_JSON_BYTES) {
      return Response.json({ error: "json_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_JSON_BYTES) {
      return Response.json({ error: "json_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
    }

    let items: unknown[];
    let fileName: string | undefined;
    let dryRun = false;
    let chunkSize: number | undefined;

    if (Array.isArray(parsedJson)) {
      items = parsedJson;
      fileName = request.headers.get("x-file-name")?.slice(0, 255) || "saved-posts.json";
      dryRun = new URL(request.url).searchParams.get("dryRun") === "true";
    } else {
      const parsed = payloadSchema.safeParse(parsedJson);
      if (!parsed.success) {
        return Response.json({ error: "invalid_saved_posts_payload" }, { status: 400, headers: BASE_HEADERS });
      }
      items = parsed.data.items;
      fileName = parsed.data.fileName;
      dryRun = parsed.data.dryRun ?? false;
      chunkSize = parsed.data.chunkSize;
    }

    const summary = await importSavedPosts(sql, items, { fileName, dryRun, chunkSize });
    return Response.json(summary, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "import_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
