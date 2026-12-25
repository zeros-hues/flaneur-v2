import { z } from "zod";
import { checkAmbientEligibility } from "@/lib/ambient/postgres-enrich";
import { isAuthorisedCapture } from "@/lib/capture/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "x-capture-secret",
  "x-content-type-options": "nosniff",
} as const;

const checkSchema = z
  .object({
    profileUrl: z.string().trim().url().max(2000),
    allowScrollFollowUp: z.boolean().optional(),
  })
  .strict();

/** Capture-secret-authenticated eligibility check for Opt-In Ambient Enrichment. */
export async function POST(request: Request): Promise<Response> {
  try {
    if (!isAuthorisedCapture(request.headers.get("x-capture-secret"))) {
      return Response.json({ error: "unauthorised" }, { status: 401, headers: BASE_HEADERS });
    }
  } catch {
    return Response.json({ error: "ambient_check_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
  }

  const parsed = checkSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_check_payload" }, { status: 400, headers: BASE_HEADERS });
  }

  try {
    const result = await checkAmbientEligibility(sql, parsed.data.profileUrl, {
      allowScrollFollowUp: parsed.data.allowScrollFollowUp,
    });
    return Response.json(result, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "ambient_check_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
