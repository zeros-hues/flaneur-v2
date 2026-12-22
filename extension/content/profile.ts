import { acquireAndCompressMedia, embedSpecimenInHtml, extractProfilePhotoSrc } from "../lib/media-extract";
import type { CapturePayload } from "../lib/messages";
import { serialise } from "../lib/serialise";
import { profileSubject } from "../lib/ui/identity";
import { isOverlayOpen, openCaptureOverlay } from "../lib/ui/overlay";
import { mountTrigger } from "../lib/ui/trigger";
import { captureIdentity, deliver, extensionVersion } from "./deliver";

const PROFILE_PATH = /^\/in\/[^/]+/;
const ROUTE_POLL_MS = 1_000;

// Present on both the profile page and /details/* pages in captured HTML.
function findProfileRoot(): Element | null {
  return (
    document.querySelector('main#workspace section[aria-label="Primary content"]') ??
    document.querySelector("main#workspace") ??
    document.querySelector("main")
  );
}

export function isProfileRoute(): boolean {
  return PROFILE_PATH.test(location.pathname);
}

export function captureCurrentProfile(): void {
  if (isOverlayOpen()) return;

  let pending: CapturePayload | null = null;
  const sourceUrl = location.origin + location.pathname;
  const subject = profileSubject();
  const mediaSrc = extractProfilePhotoSrc(document);
  const mediaPromise = mediaSrc ? acquireAndCompressMedia(mediaSrc, "person") : Promise.resolve(null);

  openCaptureOverlay({
    kind: "person",
    platform: "LINKEDIN",
    subject,
    mediaSrc,
    mediaPromise,
    allowKindToggle: true,
    onCancel: () => {},
    onSubmit: async (note, ctx) => {
      if (pending) return deliver(pending);
      if (location.origin + location.pathname !== sourceUrl) {
        throw new Error("The page changed. Cancel this capture and open Save on the current page.");
      }
      const root = findProfileRoot();
      if (!root) throw new Error("Couldn't find the profile content");
      const caption = subject?.name || "LinkedIn Person";
      const specimen = ctx.media ? { ...ctx.media, kind: ctx.kind } : null;
      const html = embedSpecimenInHtml(serialise(root), specimen, caption);
      pending = {
        ...captureIdentity(),
        type: "profile",
        sourceUrl: location.origin + location.pathname,
        html,
        note,
        urn: null,
        extensionVersion: extensionVersion(),
      };
      return deliver(pending);
    },
  });
}

/** LinkedIn is a SPA, so the trigger follows the route rather than the page load. */
export function initProfileCapture(): void {
  let unmount: (() => void) | null = null;

  const sync = () => {
    const onProfile = isProfileRoute();
    if (onProfile && !unmount) unmount = mountTrigger("Save", captureCurrentProfile);
    if (!onProfile && unmount) {
      unmount();
      unmount = null;
    }
  };

  sync();
  setInterval(sync, ROUTE_POLL_MS);
}
