import { webPage } from "../lib/capture-v2";
import { acquireAndCompressMedia, embedSpecimenInHtml, extractWebOgImageSrc } from "../lib/media-extract";
import type { CapturePayload } from "../lib/messages";
import { serialise } from "../lib/serialise";
import { sanitizeBilletLabel } from "../lib/ui/identity";
import { isOverlayOpen, openCaptureOverlay } from "../lib/ui/overlay";
import { captureIdentity, deliver, extensionVersion } from "./deliver";

// Injected only by an explicit toolbar gesture (activeTab), never on all visited pages.
if (
  webPage(location.href) &&
  !isOverlayOpen() &&
  !document.querySelector("flaneur-ui")?.shadowRoot?.querySelector(".billet")
) {
  const sourceUrl = location.href;
  const host = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const cleanTitle = sanitizeBilletLabel(document.title || "This page", 36);
  const articles = document.querySelectorAll("article");
  const root = articles.length === 1 ? articles[0]! : document.querySelector("main") ?? document.body;
  const wrapper = document.createElement("article");
  wrapper.setAttribute("data-flaneur-source", "web");
  const title = document.createElement("h1");
  title.textContent = document.title;
  wrapper.append(title);
  const clone = root.cloneNode(true) as Element;
  // Never retain editable form values or password fields in generic page captures.
  clone.querySelectorAll("input,textarea,select,[contenteditable],form").forEach((element) => element.remove());
  wrapper.append(clone);
  const baseHtml = serialise(wrapper);

  const mediaSrc = extractWebOgImageSrc(document);
  const mediaPromise = mediaSrc ? acquireAndCompressMedia(mediaSrc, "artifact") : Promise.resolve(null);
  let pending: CapturePayload | null = null;

  openCaptureOverlay({
    kind: "artifact",
    platform: host.toUpperCase(),
    subject: {
      name: host,
      headline: cleanTitle,
      shortTitle: cleanTitle,
    },
    mediaSrc,
    mediaPromise,
    allowKindToggle: false,
    onCancel() {},
    async onSubmit(note, ctx) {
      if (pending) return deliver(pending);
      if (location.href !== sourceUrl) throw new Error("The page changed. Open Save on the current page.");
      const html = embedSpecimenInHtml(baseHtml, ctx.media, cleanTitle);
      pending = {
        ...captureIdentity(),
        type: "article",
        sourceUrl,
        html,
        note,
        urn: null,
        extensionVersion: extensionVersion(),
      };
      return deliver(pending);
    },
  });
}
