import { acquireAndCompressMedia, embedSpecimenInHtml, extractPostMediaSrc } from "../lib/media-extract";
import { isPostMenuClicked, type CapturePayload } from "../lib/messages";
import { serialise } from "../lib/serialise";
import { postSubject } from "../lib/ui/identity";
import { isOverlayOpen, openCaptureOverlay } from "../lib/ui/overlay";
import { showToast } from "../lib/ui/toast";
import { findPostUrn } from "../lib/urn";
import { captureIdentity, deliver, extensionVersion } from "./deliver";

// Feed cards and profile activity cards render with update-card-focus or activity/ugcPost URNs.
const POST_SELECTOR =
  '[role="listitem"][componentkey^="update-card-focus"], [data-urn^="urn:li:activity:"], [data-urn^="urn:li:ugcPost:"]';

let lastTarget: Element | null = null;

function captureContainer(container: Element): void {
  if (isOverlayOpen()) return;

  const urn = findPostUrn(container);
  const subject = postSubject(container);
  const mediaSrc = extractPostMediaSrc(container);
  const mediaPromise = mediaSrc ? acquireAndCompressMedia(mediaSrc, "artifact") : Promise.resolve(null);

  // Serialise now: the card may be unmounted while the note is typed.
  const baseHtml = serialise(container);
  const sourceUrl = location.href;
  const identity = captureIdentity();
  let pending: CapturePayload | null = null;

  openCaptureOverlay({
    kind: "artifact",
    platform: "LINKEDIN",
    subject,
    mediaSrc,
    mediaPromise,
    allowKindToggle: true,
    onCancel: () => {},
    onSubmit: async (note, ctx) => {
      if (!pending) {
        const caption = subject?.shortTitle || subject?.name || "Captured post";
        const specimen = ctx.media ? { ...ctx.media, kind: ctx.kind } : null;
        const html = embedSpecimenInHtml(baseHtml, specimen, caption);
        pending = {
          ...identity,
          type: "post",
          sourceUrl,
          html,
          note,
          urn,
          extensionVersion: extensionVersion(),
        };
      }
      return deliver(pending);
    },
  });
}

function captureAt(target: Element | null): void {
  if (isOverlayOpen()) return;
  const container = target?.closest(POST_SELECTOR) ?? null;
  if (!container) {
    showToast("Right-click inside a post to capture it");
    return;
  }
  captureContainer(container);
}

/** Captures the post currently centered in the viewport when invoked from the browser toolbar. */
export function captureVisiblePost(): void {
  if (isOverlayOpen()) return;
  const cards = Array.from(document.querySelectorAll(POST_SELECTOR));
  const targetY = Math.round(window.innerHeight * 0.28);
  let best: Element | null = null;
  let bestDist = Infinity;

  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    if (rect.height < 80 || rect.bottom < 40 || rect.top > window.innerHeight - 40) continue;
    const dist = Math.abs(rect.top - targetY);
    if (dist < bestDist) {
      bestDist = dist;
      best = card;
    }
  }

  if (!best) {
    showToast("Scroll to a post or right-click inside one to capture");
    return;
  }
  captureContainer(best);
}

export function initPostCapture(): void {
  // The one delegated listener: remembers what was right-clicked for the menu click.
  document.addEventListener(
    "contextmenu",
    (event) => {
      const origin = event.composedPath()[0];
      lastTarget = origin instanceof Element ? origin : null;
    },
    { capture: true },
  );

  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (isPostMenuClicked(message)) captureAt(lastTarget);
    return false;
  });
}
