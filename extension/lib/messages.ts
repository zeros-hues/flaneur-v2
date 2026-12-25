import type { MediaJournalSummary } from "./media-journal";
import type { PreparedMedia } from "./media-wire";

export const POST_MENU_ID = "flaneur-capture-post";

/** Marks our injected UI so it is never serialised. */
export const UI_ATTR = "data-flaneur-ui";
/** Legacy marker stripped from serialised output; no longer suppresses repeat saves. */
export const CAPTURED_ATTR = "data-flaneur-captured";

export interface CapturePayload {
  requestId: string;
  clientCapturedAt: string;
  type: "profile" | "post" | "article";
  sourceUrl: string;
  html: string;
  note: string | null;
  urn: string | null;
  extensionVersion: string;
}

export interface CaptureRequest {
  kind: "capture";
  payload: CapturePayload;
}

export interface PostMenuClicked {
  kind: "post-menu-clicked";
}

export interface ToolbarCaptureClicked {
  kind: "toolbar-capture-clicked";
}

export type CaptureResult = { ok:true;requestId:string;state:"queued"|"blocked"|"failed"|"saved"|"unknown";processing?:string;code?:string|null }|{ok:false;error:string};

function hasKind(message: unknown, kind: string): boolean {
  return typeof message === "object" && message !== null && "kind" in message && message.kind === kind;
}

export const isPostMenuClicked = (message: unknown): message is PostMenuClicked =>
  hasKind(message, "post-menu-clicked");

export const isToolbarCaptureClicked = (message: unknown): message is ToolbarCaptureClicked =>
  hasKind(message, "toolbar-capture-clicked");

export interface MediaIssueRequest {
  kind: "media-issue";
  prepared: PreparedMedia;
}

export interface MediaCommitRequest {
  kind: "media-commit";
  token: string;
}

export interface MediaStatusRequest {
  kind: "media-status";
  intentId: string;
}

export interface MediaCancelRequest {
  kind: "media-cancel";
  intentId: string;
}

export interface MediaListRequest {
  kind: "media-list";
}

export type MediaMessage =
  | MediaIssueRequest
  | MediaCommitRequest
  | MediaStatusRequest
  | MediaCancelRequest
  | MediaListRequest;

export type MediaMessageResult =
  | { ok: true; token: string; id: string }
  | { ok: true; summary: MediaJournalSummary | null }
  | { ok: true; items: MediaJournalSummary[] }
  | { ok: false; error: string };

const MEDIA_MESSAGE_KINDS = new Set(["media-issue", "media-commit", "media-status", "media-cancel", "media-list"]);

export const isMediaMessage = (message: unknown): message is MediaMessage =>
  typeof message === "object" &&
  message !== null &&
  "kind" in message &&
  typeof message.kind === "string" &&
  MEDIA_MESSAGE_KINDS.has(message.kind);

export interface AmbientCheckRequest {
  kind: "ambient-check";
  profileUrl: string;
  allowScrollFollowUp?: boolean;
}

export interface AmbientEnrichRequest {
  kind: "ambient-enrich";
  profileUrl: string;
  html: string;
  extensionVersion: string;
  clientCapturedAt: string;
  isScrollFollowUp?: boolean;
}

export type AmbientMessage = AmbientCheckRequest | AmbientEnrichRequest;

export interface AmbientCheckResponse {
  ok: boolean;
  eligible?: boolean;
  reason?: string;
}

export interface AmbientEnrichResponse {
  ok: boolean;
  status?: "enriched" | "skipped";
  reason?: string;
  sectionsCovered?: string[];
}

export const isAmbientMessage = (message: unknown): message is AmbientMessage =>
  typeof message === "object" &&
  message !== null &&
  "kind" in message &&
  (message.kind === "ambient-check" || message.kind === "ambient-enrich");
