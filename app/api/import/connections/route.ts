import { z } from "zod";
import { sql } from "@/lib/db";
import { importConnectionsCsv } from "@/lib/import/connections-csv";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5MB cap

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const jsonBodySchema = z
  .object({
    csv: z.string().min(1),
    fileName: z.string().trim().max(255).optional(),
    dryRun: z.boolean().optional(),
    chunkSize: z.number().int().min(1).max(50).optional(),
  })
  .strict();

/** Owner-authenticated endpoint to bulk-import a LinkedIn Connections.csv file into the Dormant Substratum. */
export async function POST(request: Request): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_CSV_BYTES) {
      return Response.json({ error: "csv_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_CSV_BYTES) {
      return Response.json({ error: "csv_too_large" }, { status: 413, headers: BASE_HEADERS });
    }

    const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
    let csvText: string;
    let fileName: string | undefined;
    let dryRun = false;
    let chunkSize: number | undefined;

    if (contentType.includes("application/json")) {
      let json: unknown;
      try {
        json = JSON.parse(rawBody);
      } catch {
        return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
      }
      const parsed = jsonBodySchema.safeParse(json);
      if (!parsed.success) {
        return Response.json({ error: "invalid_import_payload" }, { status: 400, headers: BASE_HEADERS });
      }
      csvText = parsed.data.csv;
      fileName = parsed.data.fileName;
      dryRun = parsed.data.dryRun ?? false;
      chunkSize = parsed.data.chunkSize;
    } else {
      csvText = rawBody;
      fileName = request.headers.get("x-file-name")?.slice(0, 255) || "Connections.csv";
      dryRun = new URL(request.url).searchParams.get("dryRun") === "true";
    }

    if (!csvText.trim()) {
      return Response.json({ error: "empty_csv" }, { status: 400, headers: BASE_HEADERS });
    }

    const summary = await importConnectionsCsv(sql, csvText, { fileName, dryRun, chunkSize });
    return Response.json(summary, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "import_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
