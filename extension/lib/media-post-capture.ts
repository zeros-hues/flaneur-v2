// Default-off content-script bridge for optional selected-image preservation.
// Deliberately unconnected to shipping post.ts until explicit Gate 4 trial authorization.
import type { CaptureEnvelope } from "./capture-v2";
import type { MediaJournalSummary } from "./media-journal";
import { freezeSelectedPost } from "./media-selection";
import { prepareMediaWire, type PreparedMedia } from "./media-wire";
import type { MediaMessage, MediaMessageResult } from "./messages";

export interface MediaSelectionState {
  selected: true;
  intentId: string;
  sourceOrigin: string;
}

export interface MediaSelectionDeclined {
  selected: false;
  reason: string;
}

export type MediaSelectionOutcome = MediaSelectionState | MediaSelectionDeclined;

export interface MediaPostCaptureDeps {
  enabled?: () => boolean;
  reviewedOrigins: readonly string[];
  baseEnvelope: CaptureEnvelope;
  sendMessage: (message: MediaMessage) => Promise<MediaMessageResult>;
  deliverText: (envelope: CaptureEnvelope) => Promise<string>;
  freeze?: typeof freezeSelectedPost;
}

export function mediaCaptureFeedback(summary: MediaJournalSummary): string {
  if (summary.state === "saved" && summary.receiptVerified) {
    return "Saved to Flaneur. Image preserved.";
  }
  if (summary.state === "pending") {
    return "Saved to Flaneur. Image queued.";
  }
  if (summary.state === "cancelled-local") {
    return "Saved to Flaneur. Image cancelled.";
  }
  return "Saved to Flaneur. Image unavailable.";
}

/** Coordinates one frozen post capture with optional single-image selection.
 * While disabled, performs zero DOM selection work and leaves text Save unchanged.
 */
export function createMediaPostCaptureSession(deps: MediaPostCaptureDeps) {
  const freeze = deps.freeze ?? freezeSelectedPost;
  const origins = Object.freeze([...deps.reviewedOrigins]);
  let frozen: { token: string; id: string; prepared: PreparedMedia } | null = null;

  function isEnabled(): boolean {
    if (!origins.length) return false;
    try {
      return deps.enabled?.() === true;
    } catch {
      return false;
    }
  }

  return {
    isEnabled,

    hasSelection(): boolean {
      return frozen !== null;
    },

    clearSelection(): void {
      frozen = null;
    },

    async selectFromClick(
      root: Element,
      image: HTMLImageElement,
      event: MouseEvent,
    ): Promise<MediaSelectionOutcome> {
      if (!isEnabled()) return { selected: false, reason: "MEDIA_DISABLED" };
      let prepared: PreparedMedia;
      try {
        prepared = await freeze(root, image, deps.baseEnvelope, event, origins);
      } catch (error) {
        return {
          selected: false,
          reason: error instanceof Error ? error.message : "MEDIA_SELECTION_UNSUPPORTED",
        };
      }
      const issued = await deps.sendMessage({ kind: "media-issue", prepared }).catch(() => null);
      if (!issued || !issued.ok || !("token" in issued)) {
        return {
          selected: false,
          reason: issued && !issued.ok ? issued.error : "MEDIA_ISSUE_FAILED",
        };
      }
      frozen = { token: issued.token, id: issued.id, prepared };
      return {
        selected: true,
        intentId: issued.id,
        sourceOrigin: new URL(prepared.registration.selection.src).origin,
      };
    },

    async submit(note: string | null): Promise<string> {
      const textEnvelope: CaptureEnvelope = {
        ...deps.baseEnvelope,
        reasonForNoticing: note,
      };
      if (!isEnabled() || !frozen) {
        return deps.deliverText(textEnvelope);
      }

      const active = frozen;
      frozen = null;
      let commitToken = active.token;

      // If the owner typed a note after selecting the image, re-hash using ONLY the already-frozen
      // cleaned HTML and selection descriptor (never re-reading the live DOM).
      if (note !== active.prepared.envelope.reasonForNoticing) {
        try {
          const updated = await prepareMediaWire(
            { ...active.prepared.envelope, reasonForNoticing: note },
            active.prepared.registration.selection,
            crypto.randomUUID(),
            active.prepared.registration.selectedAt,
            origins,
          );
          const reissued = await deps.sendMessage({ kind: "media-issue", prepared: updated });
          if (!reissued.ok || !("token" in reissued)) {
            return deps.deliverText({ ...active.prepared.envelope, reasonForNoticing: note });
          }
          commitToken = reissued.token;
        } catch {
          return deps.deliverText({ ...active.prepared.envelope, reasonForNoticing: note });
        }
      }

      try {
        const committed = await deps.sendMessage({ kind: "media-commit", token: commitToken });
        if (committed.ok && "summary" in committed && committed.summary) {
          return mediaCaptureFeedback(committed.summary);
        }
      } catch {
        // Never allow a media delivery failure to lose or block durable text Save.
      }
      return deps.deliverText({ ...active.prepared.envelope, reasonForNoticing: note });
    },
  };
}
