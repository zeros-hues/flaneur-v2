import "server-only";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { sql } from "@/lib/db";
import { isAuthorisedCapture } from "@/lib/capture/auth";
import { dashboardRequestGuard } from "@/lib/session/dashboard-guard";
import { getOwnerSessionRuntime } from "@/lib/session/runtime";
import { z } from "zod";
import { listSnapshotMediaSummaries } from "./inspection";
import { createOwnerProtectedMedia } from "./owner-composition";
import { postgresMediaStore } from "./postgres";
import { parseDecoderBinding, parseMediaRuntimeConfig } from "./runtime-config";
import type { MediaStore } from "./service";

type MediaHandlersBundle = ReturnType<typeof createOwnerProtectedMedia>;

const DISABLED_STORE: MediaStore = {
  transaction() {
    throw new Error("MEDIA_DISABLED");
  },
};

const SAFE_ERROR_HEADERS = {
  "cache-control": "no-store",
  vary: "Cookie, Authorization, x-capture-secret",
  "x-content-type-options": "nosniff",
} as const;

export function mediaUnavailableResponse(): Response {
  return Response.json({ error: "media_unavailable" }, { status: 503, headers: SAFE_ERROR_HEADERS });
}

function loadStagedDecoderPackage(cwd = process.cwd()): { root: URL; manifestHash: string } | undefined {
  try {
    const bindingPath = join(cwd, "decoder-runtime", "binding.json");
    const binding = parseDecoderBinding(JSON.parse(readFileSync(bindingPath, "utf8")));
    if (!binding) return undefined;
    return {
      root: pathToFileURL(resolve(cwd, "decoder-runtime", "package")),
      manifestHash: binding.manifestHash,
    };
  } catch {
    return undefined;
  }
}

let cachedPlain: { key: string; bundle: MediaHandlersBundle } | undefined;
let cachedDecoder: { key: string; bundle: MediaHandlersBundle } | undefined;

/** Lazy default-off server composition using the shared app pool.
 * When disabled, touches neither PostgreSQL nor decoder-runtime files.
 * Live capture enrollment remains unconnected in /api/capture/v2.
 */
export function getMediaHandlers(options: { withDecoder?: boolean } = {}): MediaHandlersBundle {
  const withDecoder = options.withDecoder === true;
  const config = parseMediaRuntimeConfig(process.env);
  const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
  const active = config.captureEnabled || config.ownerEnabled;
  const key = active
    ? `${config.enrollmentId}|${config.origins.join(",")}|${ownerOrigin}|${withDecoder ? "decoder" : "plain"}`
    : `disabled|${ownerOrigin}`;

  const cache = withDecoder ? cachedDecoder : cachedPlain;
  if (cache && cache.key === key) return cache.bundle;

  const owner = getOwnerSessionRuntime();
  const bundle = createOwnerProtectedMedia({
    store: active && config.enrollmentId ? postgresMediaStore(sql, config.enrollmentId) : DISABLED_STORE,
    origins: active ? config.origins : [],
    owner,
    ownerOrigin,
    captureSecretAuthorized: isAuthorisedCapture,
    enabled: () => parseMediaRuntimeConfig(process.env).captureEnabled,
    ownerEnabled: () => parseMediaRuntimeConfig(process.env).ownerEnabled,
    decoderPackage: withDecoder && config.captureEnabled ? loadStagedDecoderPackage() : undefined,
  });

  if (withDecoder) cachedDecoder = { key, bundle };
  else cachedPlain = { key, bundle };
  return bundle;
}

/** Owner read-session authenticated, default-off inspection endpoint for Snapshot media metadata. */
export async function handleSnapshotMediaInspection(request: Request, rawSnapshotId: string): Promise<Response> {
  if (request.method !== "GET") {
    return Response.json({ error: "method_not_allowed" }, { status: 405, headers: SAFE_ERROR_HEADERS });
  }
  const ownerOrigin = process.env.OWNER_SESSION_ORIGIN ?? "";
  const denied = await dashboardRequestGuard(request, getOwnerSessionRuntime(), ownerOrigin);
  if (denied) return denied;
  const config = parseMediaRuntimeConfig(process.env);
  if (!config.ownerEnabled) {
    return Response.json({ error: "media_disabled" }, { status: 503, headers: SAFE_ERROR_HEADERS });
  }
  const parsed = z.uuid().safeParse(rawSnapshotId);
  if (!parsed.success) {
    return Response.json({ error: "invalid_media" }, { status: 400, headers: SAFE_ERROR_HEADERS });
  }
  const snapshotId = parsed.data.toLowerCase();
  const items = await listSnapshotMediaSummaries(sql, snapshotId);
  return Response.json({ snapshotId, items }, { status: 200, headers: SAFE_ERROR_HEADERS });
}
