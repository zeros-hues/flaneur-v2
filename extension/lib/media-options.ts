// Pure status storytelling helpers for the extension options media queue.
// Never claims remote erasure on local cancellation; zero Chrome API side effects.
import type { MediaJournalSummary } from "./media-journal";

export interface MediaOptionPresentation {
  label: string;
  detail: string;
  canCancel: boolean;
}

export function describeMediaQueueItem(item: MediaJournalSummary): MediaOptionPresentation {
  switch (item.state) {
    case "pending":
      return {
        label: "Image queued",
        detail: item.hasBlob
          ? "Kept locally on this device while waiting for Flaneur to confirm the verified receipt."
          : "Waiting on local media record.",
        canCancel: true,
      };
    case "saved":
      return {
        label: "Image preserved",
        detail: item.receiptVerified
          ? "Verified by Flaneur; temporary local bytes have been cleared."
          : "Saved on Flaneur.",
        canCancel: false,
      };
    case "cancelled-local":
      return {
        label: "Cancelled on this device",
        detail: "Stopped locally. Cancelling here does not claim remote erasure in Flaneur.",
        canCancel: false,
      };
    case "unavailable":
      return {
        label: "Image unavailable",
        detail: "Your text capture stays intact; the selected image could not be preserved.",
        canCancel: false,
      };
    case "local-error":
      return {
        label: "Image needs a fresh save",
        detail: "Your text capture stays intact; this local image record could not be verified.",
        canCancel: false,
      };
  }
}
