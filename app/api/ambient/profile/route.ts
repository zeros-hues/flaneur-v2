import { z } from "zod";
import { applyAmbientProfileEnrichment } from "@/lib/ambient/postgres-enrich";
import { isAuthorisedCapture } from "@/lib/capture/auth";
import { CAPTURE_V2_HTML_BYTES } from "@/lib/capture/v2-limits";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE_HEADERS = {
  "cache-control": "no-store",
  vary: "x-capture-secret",
  "x-content-type-options": "nosniff",
} as const;

const enrichSchema = z
  .object({
    profileUrl: z.string().trim().url().max(2000),
    html: z
      .string()
      .min(1)
      .max(CAPTURE_V2_HTML_BYTES)
      .refine((html) => Buffer.byteLength(html, "utf8") <= CAPTURE_V2_HTML_BYTES, "html_too_large"),
    extensionVersion: z.string().trim().min(1).max(32),
    clientCapturedAt: z.iso.datetime({ offset: true }),
    isScrollFollowUp: z.boolean().optional(),
  })
  .strict();

/** Capture-secret-authenticated additive enrichment endpoint for known Flaneur people. */
export async function POST(request: Request): Promise<Response> {
  try {
    if (!isAuthorisedCapture(request.headers.get("x-capture-secret"))) {
      return Response.json({ error: "unauthorised" }, { status: 401, headers: BASE_HEADERS });
    }
  } catch {
    return Response.json({ error: "ambient_enrichment_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > CAPTURE_V2_HTML_BYTES + 65_536) {
    return Response.json({ error: "payload_too_large" }, { status: 413, headers: BASE_HEADERS });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400, headers: BASE_HEADERS });
  }

  const parsed = enrichSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "invalid_ambient_payload" }, { status: 400, headers: BASE_HEADERS });
  }

  try {
    const outcome = await applyAmbientProfileEnrichment(sql, parsed.data);
    return Response.json(outcome, { status: 200, headers: BASE_HEADERS });
  } catch {
    return Response.json({ error: "ambient_enrichment_unavailable" }, { status: 503, headers: BASE_HEADERS });
  }
}
