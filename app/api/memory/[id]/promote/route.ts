import { z } from "zod";
import { sql } from "@/lib/db";
import { promoteMemoryWithOptionalNote } from "@/lib/memory/attention-tier";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization",
  "x-content-type-options": "nosniff",
} as const;

const promoteBodySchema = z
  .object({
    reasonForNoticing: z.string().trim().min(1).max(4000).optional(),
  })
  .strict();

/** Owner-authenticated endpoint to explicitly promote a dormant person or artifact into the Stamped Trail. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
    const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
    if (denied) return denied;

    const { id: rawId } = await context.params;
    const parsedId = z.uuid().safeParse(rawId);
    if (!parsedId.success) {
      return Response.json({ error: "invalid_memory_id" }, { status: 400, headers: BASE_HEADERS });
    }

    let reasonForNoticing: string | undefined;
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > 0 || request.headers.get("content-type")?.includes("application/json")) {
      const rawText = await request.text();
      if (rawText.trim().length > 0) {
        let json: unknown;
        try {
          json = JSON.parse(rawText);
        } catch {
          return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
        }
        const parsedBody = promoteBodySchema.safeParse(json);
        if (!parsedBody.success) {
          return Response.json({ error: "invalid_promote_body" }, { status: 400, headers: BASE_HEADERS });
        }
        reasonForNoticing = parsedBody.data.reasonForNoticing;
      }
    }

    const result = await sql.begin(async (tx) =>
      promoteMemoryWithOptionalNote(tx, {
        objectId: parsedId.data.toLowerCase(),
        reasonForNoticing,
      }),
    );

    if (!result.exists) {
      return Response.json({ error: "memory_not_found" }, { status: 404, headers: BASE_HEADERS });
    }

    return Response.json(
      {
        objectId: result.objectId,
        kind: result.kind,
        promoted: result.promoted,
        promotedAt: result.promotedAt,
        observationId: result.observationId,
      },
      { status: 200, headers: BASE_HEADERS },
    );
  } catch {
    return Response.json({ error: "promotion_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
