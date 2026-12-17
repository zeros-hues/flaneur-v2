// Pure presentation and storytelling helpers for owner Snapshot media inspection.
// Zero DOM, network, or secret dependencies; 100% unit-testable in Node.
import type { MediaState } from "./contracts";
import type { SnapshotMediaSummary } from "./inspection";

export interface MediaStateStory {
  label: string;
  headline: string;
  narrative: string;
  visualTone: "print" | "veiled" | "awaiting" | "tombstone";
}

export interface MediaActionFlags {
  canViewPrint: boolean;
  canDownloadOriginal: boolean;
  canWithdraw: boolean;
  canCancel: boolean;
  canErase: boolean;
}

export interface MediaColophon {
  mimeLabel: string | null;
  dimensionsLabel: string | null;
  sizeLabel: string | null;
  shortHash: string | null;
  aspectRatio: string | null;
  summaryLine: string;
}

export function describeMediaState(state: MediaState): MediaStateStory {
  switch (state) {
    case "stored":
      return {
        label: "preserved",
        headline: "Preserved visual print",
        narrative:
          "Original image bytes preserved alongside this capture. Visual context only — does not establish person identity or authorship.",
        visualTone: "print",
      };
    case "withdrawn":
      return {
        label: "withdrawn",
        headline: "Withdrawn from active memory",
        narrative:
          "Retired from active recall. Original bytes remain preserved for owner inspection until explicitly erased.",
        visualTone: "veiled",
      };
    case "registered":
      return {
        label: "awaiting bytes",
        headline: "Selected frame reserved",
        narrative:
          "Selection was registered for this capture, awaiting verified original image bytes within its upload window.",
        visualTone: "awaiting",
      };
    case "cancelled":
      return {
        label: "cancelled",
        headline: "Selection cancelled",
        narrative:
          "Media preservation was cancelled before bytes were stored. Private selection details were cleared; this minimal ledger entry remains.",
        visualTone: "tombstone",
      };
    case "erased":
      return {
        label: "erased",
        headline: "Original bytes erased",
        narrative:
          "Original image bytes and private selection details were permanently erased. Only this minimal integrity tombstone remains.",
        visualTone: "tombstone",
      };
  }
}

export function mediaActionFlags(item: SnapshotMediaSummary): MediaActionFlags {
  const hasOriginal = item.originalPath !== null && (item.state === "stored" || item.state === "withdrawn");
  return {
    canViewPrint: hasOriginal,
    canDownloadOriginal: hasOriginal,
    canWithdraw: item.state === "stored" || item.state === "registered",
    canCancel: item.state === "registered",
    canErase: item.state === "registered" || item.state === "stored" || item.state === "withdrawn",
  };
}

export function formatByteLength(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDigest(digest: string | null | undefined): string | null {
  if (!digest || !/^[a-f0-9]{64}$/i.test(digest)) return null;
  return `${digest.slice(0, 8)}…${digest.slice(-4)}`;
}

export function formatIsoTimestamp(iso: string | null | undefined): string {
  if (!iso) return "not recorded";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "not recorded";
  const d = new Date(ms);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[d.getUTCMonth()] ?? "";
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hh}:${mm}:${ss} UTC`;
}

export function buildMediaColophon(item: SnapshotMediaSummary): MediaColophon {
  const r = item.receipt;
  const mimeLabel = r ? (r.mime === "image/png" ? "PNG" : "JPEG") : null;
  const dimensionsLabel = r ? `${r.width} × ${r.height}` : null;
  const sizeLabel = r ? formatByteLength(r.byteLength) : null;
  const shortHash = r ? formatShortDigest(r.byteHash) : null;
  const aspectRatio = r && r.width > 0 && r.height > 0 ? `${r.width} / ${r.height}` : null;

  const parts: string[] = [];
  if (dimensionsLabel) parts.push(dimensionsLabel);
  if (mimeLabel) parts.push(mimeLabel);
  if (sizeLabel) parts.push(sizeLabel);
  if (item.sourceOrigin) parts.push(item.sourceOrigin);
  if (shortHash) parts.push(`sha256 ${shortHash}`);

  return {
    mimeLabel,
    dimensionsLabel,
    sizeLabel,
    shortHash,
    aspectRatio,
    summaryLine: parts.join(" · "),
  };
}

export function mediaActionErrorCopy(status: number, action: "withdraw" | "cancel" | "erase"): string {
  if (status === 401) return "Your owner session needs write access. Sign in again and retry.";
  if (status === 403) return "This action requires a same-origin owner request.";
  if (status === 409) return "This image state changed in another tab. Refreshing the latest record.";
  if (status === 410) return "This media record is already retired.";
  if (status === 503) return "Media controls are currently unavailable.";
  const verb = action === "erase" ? "erased" : action === "cancel" ? "cancelled" : "withdrawn";
  return `This image could not be ${verb}. Please try again.`;
}
