import { z } from "zod";
import { sql } from "@/lib/db";
import { readCaptureSpecimen } from "@/lib/processing/specimen";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

/** Owner-authenticated route serving validated Le Billet specimen images extracted from snapshots. */
export async function GET(
  request: Request,
  context: { params: Promise<{ snapshotId: string }> },
): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const { snapshotId: rawId } = await context.params;
    const parsed = z.uuid().safeParse(rawId);
    if (!parsed.success) {
      return Response.json({ error: "invalid_specimen_id" }, { status: 400, headers: BASE_HEADERS });
    }

    const specimen = await readCaptureSpecimen(sql, parsed.data.toLowerCase());
    if (!specimen) {
      return Response.json({ error: "specimen_not_found" }, { status: 404, headers: BASE_HEADERS });
    }

    return new Response(new Uint8Array(specimen.bytes), {
      status: 200,
      headers: {
        "content-type": specimen.mime,
        "content-length": String(specimen.byteLength),
        etag: `"${specimen.byteHash}"`,
        "cache-control": "private, max-age=3600",
        vary: "Cookie, Authorization",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "specimen_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
