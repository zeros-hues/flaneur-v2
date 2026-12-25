// LinkedIn DOM media extraction + client-side anti-link-rot image fetch & compression.
// Supports both LinkedIn Posts (feed images, active carousel slides, video posters, og:image)
// and LinkedIn Person Profiles (highest-resolution headshot, rejecting blank ghost silhouettes).

import { findActiveProfileTopcard, isElementVisible } from "./dom-visibility";

export interface ExtractedMedia {
  kind: "artifact" | "person";
  /** Original CDN URL extracted from the DOM (used as immediate preview fallback). */
  src: string;
  /** Compressed non-expiring data URI (WebP/JPEG <= 1200px, q=0.82) once acquired. */
  dataUrl: string | null;
  mime: "image/webp" | "image/jpeg" | null;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1200;
const QUALITY_PRIMARY = 0.82;
const QUALITY_FALLBACK = 0.72;
const MAX_DATA_URL_BYTES = 185_000;

const GHOST_PATTERNS = [
  /ghost-person/i,
  /entity-photo-ghost/i,
  /static\.licdn\.com\/aero-v1\/sc\/h\//i,
  /static\.licdn\.com\/sc\/h\/.*ghost/i,
  /^data:image\/gif/i,
  /blank-avatar/i,
  /default-avatar/i,
];

function isValidHttpOrDataImage(src: string | null | undefined): src is string {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith("data:image/svg+xml")) return false;
  if (trimmed.startsWith("data:image/")) return !GHOST_PATTERNS.some((re) => re.test(trimmed));
  try {
    const base = typeof location !== "undefined" ? location.href : "https://www.linkedin.com/";
    const u = new URL(trimmed, base);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function isGhostAvatar(img: HTMLImageElement): boolean {
  const src = img.currentSrc || img.src || "";
  if (GHOST_PATTERNS.some((re) => re.test(src))) return true;
  const cls = img.className || "";
  if (/ghost-person|entity-photo-ghost|blank/i.test(cls)) return true;
  const alt = (img.alt || "").toLowerCase();
  if (alt.includes("no photo") || alt.includes("ghost")) return true;
  return false;
}

function extractBgUrl(el: Element | null): string | null {
  if (!el) return null;
  const style = el.getAttribute("style") || "";
  const match = style.match(/background-image\s*:\s*url\((['"]?)(.*?)\1\)/i);
  const url = match?.[2]?.trim();
  return isValidHttpOrDataImage(url) ? url : null;
}

function isAvatarImage(img: HTMLImageElement): boolean {
  if (
    img.closest(
      ".update-components-actor__avatar, .feed-shared-actor__avatar, .comments-post-meta__profile-link, .social-details-social-counts",
    )
  ) {
    return true;
  }
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  // Tiny square actor avatars (<= 72px) are not primary post media
  if (w > 0 && h > 0 && w <= 72 && h <= 72) return true;
  return false;
}

function scoreImageArea(img: HTMLImageElement): number {
  const w = img.naturalWidth || img.getBoundingClientRect().width || 0;
  const h = img.naturalHeight || img.getBoundingClientRect().height || 0;
  return w * h;
}

/**
 * Extracts the primary visual asset from a LinkedIn Post container:
 * 1. Active carousel slide
 * 2. Feed post / multi-image primary image
 * 3. Video poster thumbnail
 * 4. Embedded article / link preview card image
 */
export function extractPostMediaSrc(container: Element): string | null {
  // 1. Active carousel slide (native LinkedIn carousel or document viewer)
  const carouselSelectors = [
    ".carousel-slide-active img[src]",
    '.ssplayer-carousel-panel-active img[src]',
    '[aria-hidden="false"] .update-components-carousel img[src]',
    '.update-components-carousel li[aria-hidden="false"] img[src]',
    '[class*="carousel"] [aria-current="true"] img[src]',
  ];
  for (const sel of carouselSelectors) {
    const img = container.querySelector<HTMLImageElement>(sel);
    const src = img?.currentSrc || img?.src;
    if (img && isValidHttpOrDataImage(src) && !isAvatarImage(img)) {
      return src;
    }
  }

  // 2. Primary feed post image
  const postImageSelectors = [
    ".update-components-image__image",
    ".feed-shared-image__image",
    "img.ivm-view-attr__img--centered",
    'button[aria-label*="image" i] img[src]',
    ".update-components-article__image img[src]",
    ".feed-shared-article__image img[src]",
  ];
  let bestImg: HTMLImageElement | null = null;
  let bestArea = 0;

  for (const sel of postImageSelectors) {
    for (const img of Array.from(container.querySelectorAll<HTMLImageElement>(sel))) {
      const src = img.currentSrc || img.src;
      if (!isValidHttpOrDataImage(src) || isAvatarImage(img)) continue;
      const area = scoreImageArea(img);
      if (area >= bestArea) {
        bestArea = area;
        bestImg = img;
      }
    }
  }
  if (bestImg) {
    return bestImg.currentSrc || bestImg.src;
  }

  // 3. Video poster thumbnail
  const video = container.querySelector<HTMLVideoElement>("video[poster]");
  if (video && isValidHttpOrDataImage(video.poster)) {
    return video.poster;
  }
  const vjsPoster = extractBgUrl(container.querySelector(".vjs-poster, .video-js .vjs-poster"));
  if (vjsPoster) return vjsPoster;

  const videoThumb = container.querySelector<HTMLImageElement>(
    ".update-components-linkedin-video img[src], .feed-shared-linkedin-video img[src]",
  );
  if (videoThumb && isValidHttpOrDataImage(videoThumb.currentSrc || videoThumb.src)) {
    return videoThumb.currentSrc || videoThumb.src;
  }

  // 4. Broad non-avatar LinkedIn CDN media fallback inside the post card
  let largestFallback: HTMLImageElement | null = null;
  let largestFallbackArea = 180 * 120; // minimum threshold to avoid UI icons
  for (const img of Array.from(container.querySelectorAll<HTMLImageElement>("img[src]"))) {
    const src = img.currentSrc || img.src;
    if (!isValidHttpOrDataImage(src) || isAvatarImage(img) || isGhostAvatar(img)) continue;
    const area = scoreImageArea(img);
    if (area > largestFallbackArea) {
      largestFallbackArea = area;
      largestFallback = img;
    }
  }
  if (largestFallback) {
    return largestFallback.currentSrc || largestFallback.src;
  }

  return null;
}

function isTinyOrNonHeadshot(img: HTMLImageElement, src: string): boolean {
  if (/profile-displaybackgroundimage|company-logo|school-logo|entity-background/i.test(src)) {
    return true;
  }
  if (
    img.closest(
      'aside, .pv-browsemap-section, [aria-label*="More profiles" i], [aria-label*="People also viewed" i], .member-insights, .pv-top-card--list, .global-nav',
    )
  ) {
    return true;
  }
  const rect = typeof img.getBoundingClientRect === "function" ? img.getBoundingClientRect() : null;
  const w = rect && rect.width > 0 ? rect.width : img.naturalWidth || img.width || 0;
  const h = rect && rect.height > 0 ? rect.height : img.naturalHeight || img.height || 0;
  // Reject tiny mutual-connection bubbles / navbar avatars (<= 72px) and wide cover banners
  if (w > 0 && h > 0) {
    if (w <= 72 || h <= 72) return true;
    const ratio = w / h;
    if (ratio < 0.72 || ratio > 1.38) return true;
  }
  return false;
}

/**
 * Extracts the highest-resolution profile headshot from the CURRENTLY VISIBLE LinkedIn Profile header.
 * Ignores hidden SPA-cached Topcards from previous profiles, right-rail suggestions, mutual
 * connection bubbles, cover banners, and LinkedIn's blank ghost silhouette placeholders.
 */
export function extractProfilePhotoSrc(
  root: Document | Element = document,
  expectedName?: string | null,
): string | null {
  const scope = findActiveProfileTopcard(root) ?? root;
  const normalizedName = expectedName?.trim().toLowerCase() || "";

  const selectors = [
    "img.pv-top-card-profile-picture__image--show",
    "img.pv-top-card-profile-picture__image",
    ".pv-top-card__photo img[src]",
    'button[aria-label*="profile photo" i] img[src]',
    'button[aria-label*="profile picture" i] img[src]',
    'img[src*="profile-displayphoto-shrink"]',
    'img[src*="profile-displayphoto-scale"]',
    'img[src*="media.licdn.com/dms/image"]',
  ];

  const seen = new Set<HTMLImageElement>();
  let bestImg: HTMLImageElement | null = null;
  let bestScore = -Infinity;

  for (let tier = 0; tier < selectors.length; tier++) {
    const sel = selectors[tier]!;
    for (const img of Array.from(scope.querySelectorAll<HTMLImageElement>(sel))) {
      if (seen.has(img)) continue;
      seen.add(img);
      if (!isElementVisible(img)) continue;

      const src = img.currentSrc || img.src || img.getAttribute("src") || "";
      if (isGhostAvatar(img)) {
        // Explicit ghost headshot in primary top-card slot means this profile has no real photo
        if (tier <= 4) return null;
        continue;
      }
      if (!isValidHttpOrDataImage(src)) continue;
      if (isTinyOrNonHeadshot(img, src)) continue;

      const alt = (img.alt || img.getAttribute("alt") || "").trim().toLowerCase();
      let score = (selectors.length - tier) * 15;
      if (normalizedName && alt && (alt === normalizedName || alt.includes(normalizedName))) {
        score += 120;
      }
      if (/profile-displayphoto/i.test(src)) score += 40;
      score += Math.min(40, Math.round(scoreImageArea(img) / 2500));

      if (score > bestScore) {
        bestScore = score;
        bestImg = img;
      }
    }
  }

  return bestImg ? bestImg.currentSrc || bestImg.src || bestImg.getAttribute("src") || null : null;
}

/** Extracts og:image / twitter:image for generic web page captures (`web.ts`). */
export function extractWebOgImageSrc(doc: Document = document): string | null {
  const meta =
    doc.querySelector<HTMLMetaElement>('meta[property="og:image"]') ??
    doc.querySelector<HTMLMetaElement>('meta[name="twitter:image"]') ??
    doc.querySelector<HTMLMetaElement>('meta[property="og:image:secure_url"]');
  const raw = meta?.content?.trim();
  if (!raw) return null;
  try {
    const resolved = new URL(raw, doc.location.href).href;
    return isValidHttpOrDataImage(resolved) ? resolved : null;
  } catch {
    return null;
  }
}

function canvasEncode(
  canvas: HTMLCanvasElement,
  quality: number,
): { dataUrl: string; mime: "image/webp" | "image/jpeg" } | null {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.startsWith("data:image/webp;base64,")) {
      return { dataUrl: webp, mime: "image/webp" };
    }
  } catch {
    // Fall back to JPEG
  }
  try {
    const jpeg = canvas.toDataURL("image/jpeg", quality);
    if (jpeg.startsWith("data:image/jpeg;base64,")) {
      return { dataUrl: jpeg, mime: "image/jpeg" };
    }
  } catch {
    // Canvas tainted
  }
  return null;
}

async function decodeDrawable(src: string): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  // 1. Prefer fetch() + createImageBitmap so we never inherit a CORS-tainted DOM image element
  try {
    const response = await fetch(src, { credentials: "omit", mode: "cors", cache: "force-cache" });
    if (response.ok) {
      const blob = await response.blob();
      if (blob.size > 0 && blob.type.startsWith("image/")) {
        if (typeof createImageBitmap === "function") {
          const bmp = await createImageBitmap(blob);
          return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() };
        }
        const objUrl = URL.createObjectURL(blob);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("BLOB_IMG_DECODE_FAILED"));
          el.src = objUrl;
        });
        return {
          source: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          cleanup: () => URL.revokeObjectURL(objUrl),
        };
      }
    }
  } catch {
    // Fall through to anonymous Image load
  }

  // 2. Fallback: crossOrigin="anonymous" Image load
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("ANON_IMG_DECODE_FAILED"));
    el.src = src;
  });
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, cleanup: () => {} };
}

/**
 * Fetches & compresses a captured image (max width 1200px, WebP/JPEG quality 0.82)
 * into a durable non-expiring data URI to prevent LinkedIn CDN link rot.
 * Fails softly (returns `dataUrl: null`) if CORS blocks pixel extraction so text capture never fails.
 */
export async function acquireAndCompressMedia(
  src: string,
  kind: "artifact" | "person",
): Promise<ExtractedMedia> {
  try {
    const decoded = await decodeDrawable(src);
    try {
      const scale = decoded.width > MAX_DIMENSION ? MAX_DIMENSION / decoded.width : 1;
      let targetW = Math.max(1, Math.round(decoded.width * scale));
      let targetH = Math.max(1, Math.round(decoded.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return { kind, src, dataUrl: null, mime: null, width: decoded.width, height: decoded.height };
      }

      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);
      let encoded = canvasEncode(canvas, QUALITY_PRIMARY);

      // Re-compress gently if a large photograph exceeds the compact specimen budget
      if (encoded && encoded.dataUrl.length > MAX_DATA_URL_BYTES) {
        const down = Math.min(1, 960 / targetW);
        targetW = Math.max(1, Math.round(targetW * down));
        targetH = Math.max(1, Math.round(targetH * down));
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.drawImage(decoded.source, 0, 0, targetW, targetH);
        encoded = canvasEncode(canvas, QUALITY_FALLBACK) ?? encoded;
      }

      return {
        kind,
        src,
        dataUrl: encoded?.dataUrl ?? null,
        mime: encoded?.mime ?? null,
        width: targetW,
        height: targetH,
      };
    } finally {
      decoded.cleanup();
    }
  } catch {
    return { kind, src, dataUrl: null, mime: null, width: 0, height: 0 };
  }
}

/**
 * Appends the durable compressed specimen image cleanly into the serialized capture HTML
 * without altering POST /api/capture/v2's strict 10-key envelope contract.
 */
export function embedSpecimenInHtml(html: string, media: ExtractedMedia | null, caption: string): string {
  if (!media?.dataUrl || !media.mime) return html;
  const safeCaption = caption.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
  const specimenNode = `<figure data-flaneur-specimen="${media.kind}" data-flaneur-mime="${media.mime}" hidden><img src="${media.dataUrl}" width="${media.width}" height="${media.height}" alt="${safeCaption}"></figure>`;
  return `${html}${specimenNode}`;
}
