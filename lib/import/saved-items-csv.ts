import { postPermalinkUrn } from "../capture/linkedin-post-id";
import { savedPostImportItemSchema, type SavedPostImportItem } from "./saved-posts";

const POST_URN_RE = /urn:li:(activity|ugcPost|share):(\d+)/;
const HASHTAG_RE = /(?:^|[\s(])#([A-Za-z0-9_]{2,60})/g;

const MIN_VALID_EPOCH_MS = Date.UTC(2014, 0, 1);
const MAX_VALID_EPOCH_MS = Date.UTC(2040, 0, 1);

export interface ParsedSavedItemRow {
  rowNumber: number;
  urn: string;
  sourceUrl: string;
  savedAt: string | null;
  snowflakePublishedAt: string | null;
}

export interface ParsedSavedItemsCsv {
  rows: ParsedSavedItemRow[];
  duplicatesInFile: number;
  invalidRows: number;
  byYear: Record<string, number>;
}

export interface ExtractedPublicPostMedia {
  documentManifestUrl: string | null;
  documentTitle: string | null;
  documentPageCount: number | null;
  imageUrls: string[];
  imageAlts: string[];
  videoThumbnailUrl: string | null;
  videoDuration: string | null;
  resharedAuthor: string | null;
  resharedText: string | null;
  externalLinks: string[];
}

export type PublicPostExtractionResult =
  | {
      status: "hydrated";
      item: SavedPostImportItem;
      extractor: "json_ld" | "dom_meta";
      media: ExtractedPublicPostMedia;
    }
  | { status: "auth_required"; reason: string }
  | { status: "not_found"; reason: string }
  | { status: "empty_content"; reason: string };

/**
 * Decodes LinkedIn's 64-bit Snowflake activity/ugcPost URN into its exact UTC publish timestamp.
 * LinkedIn encodes millisecond epoch time in the upper bits (`BigInt(id) >> 22n`).
 */
export function decodeLinkedinSnowflakeDate(urn: string | null | undefined): string | null {
  if (!urn) return null;
  const match = POST_URN_RE.exec(urn);
  if (!match?.[2]) return null;
  try {
    const ms = Number(BigInt(match[2]) >> 22n);
    if (!Number.isFinite(ms) || ms < MIN_VALID_EPOCH_MS || ms > MAX_VALID_EPOCH_MS) {
      return null;
    }
    return new Date(ms).toISOString();
  } catch {
    return null;
  }
}

/** Parses LinkedIn CSV timestamps ("YYYY-MM-DD HH:MM:SS" UTC or ISO) into ISO-8601 UTC strings. */
export function normalizeLinkedinCsvTimestamp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(" ", "T")}Z`
    : trimmed;
  const ms = Date.parse(isoCandidate);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/**
 * Parses LinkedIn's `Saved_Items.csv` export (`savedItem,CreatedTime`), deduplicating by canonical URN
 * while preserving the newest `savedAt` timestamp and decoding each post's Snowflake publish date.
 */
export function parseSavedItemsCsv(csvText: string): ParsedSavedItemsCsv {
  const cleaned = csvText.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/);

  let urlCol = 0;
  let timeCol = 1;
  let startIndex = 0;

  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const cols = parseCsvRow(lines[i] ?? "").map((c) => c.trim().toLowerCase());
    const foundUrl = cols.findIndex((c) => c === "saveditem" || c === "url" || c === "link");
    if (foundUrl !== -1) {
      urlCol = foundUrl;
      const foundTime = cols.findIndex((c) => c === "createdtime" || c === "savedat" || c === "date");
      timeCol = foundTime !== -1 ? foundTime : foundUrl + 1;
      startIndex = i + 1;
      break;
    }
  }

  const byUrn = new Map<string, ParsedSavedItemRow>();
  let duplicatesInFile = 0;
  let invalidRows = 0;

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i]?.trim();
    if (!rawLine) continue;
    const cols = parseCsvRow(rawLine);
    const rawUrl = cols[urlCol]?.trim() ?? "";
    const rawTime = cols[timeCol]?.trim() ?? "";
    if (!rawUrl) {
      invalidRows++;
      continue;
    }

    const urnMatch = POST_URN_RE.exec(rawUrl);
    const urn = urnMatch?.[0] ?? postPermalinkUrn(rawUrl);
    if (!urn) {
      invalidRows++;
      continue;
    }

    const sourceUrl = `https://www.linkedin.com/feed/update/${urn}/`;
    const savedAt = normalizeLinkedinCsvTimestamp(rawTime);
    const snowflakePublishedAt = decodeLinkedinSnowflakeDate(urn);

    const existing = byUrn.get(urn);
    if (existing) {
      duplicatesInFile++;
      // Keep the newest savedAt if duplicate appears
      if (savedAt && (!existing.savedAt || savedAt > existing.savedAt)) {
        existing.savedAt = savedAt;
      }
      continue;
    }

    byUrn.set(urn, {
      rowNumber: i + 1,
      urn,
      sourceUrl,
      savedAt,
      snowflakePublishedAt,
    });
  }

  const rows = [...byUrn.values()];
  const byYear: Record<string, number> = {};
  for (const row of rows) {
    const year = (row.savedAt ?? row.snowflakePublishedAt)?.slice(0, 4) ?? "unknown";
    byYear[year] = (byYear[year] ?? 0) + 1;
  }

  return { rows, duplicatesInFile, invalidRows, byYear };
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/g, "'");
}

function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(?:p|div|li|h[1-6])>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function extractHashtags(text: string): string[] {
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  HASHTAG_RE.lastIndex = 0;
  while ((match = HASHTAG_RE.exec(text)) !== null) {
    const tag = match[1]?.toLowerCase();
    if (tag) seen.add(tag);
    if (seen.size >= 30) break;
  }
  return [...seen];
}

function extractMetaContent(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`, "i"),
  ];
  for (const re of patterns) {
    const match = re.exec(html);
    if (match?.[1]) {
      const decoded = decodeHtmlEntities(match[1]).trim();
      if (decoded) return decoded;
    }
  }
  return null;
}

function normalizeAuthorUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    // Canonicalize regional subdomains (in.linkedin.com, de.linkedin.com, jp.linkedin.com) to www.linkedin.com
    parsed.hostname = "www.linkedin.com";
    parsed.protocol = "https:";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

function isGenericLinkedinBoilerplate(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.includes("500 million+ members") ||
    lower.includes("manage your professional identity") ||
    lower.includes("linkedin login, sign in") ||
    lower.includes("sign in to view more content") ||
    lower.includes("join linkedin") ||
    lower === "linkedin"
  );
}

function collectJsonLdNodes(value: unknown, acc: Record<string, unknown>[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const entry of value) collectJsonLdNodes(entry, acc);
    return;
  }
  const obj = value as Record<string, unknown>;
  acc.push(obj);
  if (Array.isArray(obj["@graph"])) {
    collectJsonLdNodes(obj["@graph"], acc);
  }
}

function pickPrimaryPostingNode(nodes: Record<string, unknown>[]): Record<string, unknown> | null {
  const priorityOrder = [
    "SocialMediaPosting",
    "DiscussionForumPosting",
    "Article",
    "BlogPosting",
    "NewsArticle",
    "VideoObject",
  ];
  for (const preferredType of priorityOrder) {
    for (const node of nodes) {
      const rawType = node["@type"];
      const types = Array.isArray(rawType) ? rawType : typeof rawType === "string" ? [rawType] : [];
      if (types.includes(preferredType)) {
        return node;
      }
    }
  }
  return null;
}

function extractAuthorObjectFromNodes(
  posting: Record<string, unknown>,
  allNodes: Record<string, unknown>[],
): Record<string, unknown> | null {
  const candidates: unknown[] = [posting.author, posting.creator, posting.publisher];
  for (const node of allNodes) {
    if (node === posting) continue;
    if (node.author) candidates.push(node.author);
    if (node.creator) candidates.push(node.creator);
  }
  for (const raw of candidates) {
    const obj = Array.isArray(raw)
      ? (raw[0] as Record<string, unknown> | undefined)
      : raw && typeof raw === "object"
        ? (raw as Record<string, unknown>)
        : null;
    if (!obj) continue;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (name && name.toLowerCase() !== "linkedin") {
      return obj;
    }
  }
  return null;
}

function extractAuthorHeadlineFromHtml(html: string): string | null {
  const patterns = [
    /<p[^>]+class=["'][^"']*base-main-card__subtitle[^"']*["'][^>]*>([\s\S]*?)<\/p>/i,
    /<span[^>]+class=["'][^"']*feed-shared-actor__description[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
    /<div[^>]+class=["'][^"']*attributed-text-segment-list__subtitle[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  ];
  for (const re of patterns) {
    const match = re.exec(html);
    if (match?.[1]) {
      const cleaned = stripHtmlTags(match[1]).replace(/\s+/g, " ").trim();
      if (cleaned && cleaned.length <= 240 && !isGenericLinkedinBoilerplate(cleaned)) {
        return cleaned;
      }
    }
  }
  return null;
}

function extractAuthorFromHtml(html: string): { authorName: string | null; authorProfileUrl: string | null } {
  const actorAnchorRe =
    /<a[^>]+(?:data-tracking-control-name=["'][^"']*actor-name[^"']*["']|class=["'][^"']*feed-shared-actor__name[^"']*["'])[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i;
  const actorAnchorReverseRe =
    /<a[^>]+href=["']([^"']+)["'][^>]+(?:data-tracking-control-name=["'][^"']*actor-name[^"']*["']|class=["'][^"']*feed-shared-actor__name[^"']*["'])[^>]*>([\s\S]*?)<\/a>/i;
  const match = actorAnchorRe.exec(html) ?? actorAnchorReverseRe.exec(html);
  if (!match) return { authorName: null, authorProfileUrl: null };
  const authorProfileUrl = normalizeAuthorUrl(match[1]);
  const rawName = stripHtmlTags(match[2] ?? "").replace(/\s+/g, " ").trim();
  const authorName = rawName && rawName.length <= 120 && !isGenericLinkedinBoilerplate(rawName) ? rawName : null;
  return { authorName, authorProfileUrl };
}

function extractAuthorNameFromOgTitle(ogTitle: string | null): string | null {
  if (!ogTitle) return null;
  const trimmed = ogTitle.trim();
  const onLinkedin = /^(.+?)\s+(?:posted\s+)?on\s+LinkedIn(?:\s*[:|]|$)/i.exec(trimmed);
  if (onLinkedin?.[1]) {
    const candidate = onLinkedin[1].replace(/^\(\d+\)\s+/, "").trim();
    if (candidate && candidate.toLowerCase() !== "sign in" && candidate.toLowerCase() !== "linkedin") {
      return candidate;
    }
  }
  // Pattern: "<post snippet> | <Author Name> | LinkedIn" or "<post snippet> | <Author Name>"
  const segments = trimmed.split(/\s*\|\s*/).map((s) => s.trim()).filter(Boolean);
  if (segments.length >= 2) {
    const last = segments[segments.length - 1] ?? "";
    const candidate = last.toLowerCase() === "linkedin" ? segments[segments.length - 2] : last;
    if (
      candidate &&
      candidate.length <= 80 &&
      !/^(?:feed|post|posts|sign in|linkedin)$/i.test(candidate) &&
      !candidate.includes("http")
    ) {
      return candidate;
    }
  }
  return null;
}

const VISUAL_CUE_RE =
  /\b(?:infographic|chart|diagram|framework|roadmap|cheat\s*sheet|architecture|screenshot|slide|slides|carousel|visual|blueprint|comparison|table|matrix|pipeline|workflow|swipe|guide|playbook|summary|mindmap)\b/i;

function isLikelyContentImageUrl(raw: string): boolean {
  const lower = raw.toLowerCase();
  if (!lower.startsWith("http://") && !lower.startsWith("https://")) return false;
  if (lower.includes("static.licdn.com") || lower.includes("profile-displayphoto")) return false;
  if (lower.includes("company-logo") || lower.includes("ghost-person") || lower.includes("emoji")) return false;
  return (
    lower.includes("media.licdn.com/dms/image") ||
    lower.includes("media-exp") ||
    /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(lower)
  );
}

function extractDocumentCarouselMeta(html: string): {
  documentManifestUrl: string | null;
  documentTitle: string | null;
  documentPageCount: number | null;
} {
  // 1. LinkedIn public HTML embeds JSON inside data-native-document-config="..."
  const configMatch = /data-native-document-config=["']([^"']+)["']/i.exec(html);
  if (configMatch?.[1]) {
    try {
      const decoded = decodeHtmlEntities(configMatch[1]);
      const cfg = JSON.parse(decoded) as Record<string, unknown>;
      const doc = (cfg.doc && typeof cfg.doc === "object" ? cfg.doc : cfg) as Record<string, unknown>;
      const manifestUrl =
        (typeof doc.transcribedDocumentUrl === "string" && doc.transcribedDocumentUrl) ||
        (typeof doc.documentUrl === "string" && doc.documentUrl) ||
        (typeof doc.manifestUrl === "string" && doc.manifestUrl) ||
        (typeof cfg.transcribedDocumentUrl === "string" && cfg.transcribedDocumentUrl) ||
        (typeof cfg.manifestUrl === "string" && cfg.manifestUrl) ||
        null;
      const title =
        (typeof doc.title === "string" && doc.title.trim()) ||
        (typeof cfg.title === "string" && cfg.title.trim()) ||
        null;
      const totalPages =
        typeof doc.totalPageCount === "number"
          ? doc.totalPageCount
          : typeof cfg.totalPageCount === "number"
            ? cfg.totalPageCount
            : null;
      if (manifestUrl) {
        return {
          documentManifestUrl: manifestUrl,
          documentTitle: title,
          documentPageCount: totalPages,
        };
      }
    } catch {
      // Fall through to URL scan
    }
  }

  // 2. Fallback: direct public LinkedIn document/manifest URL in HTML
  const directDocRe = /https:\/\/media\.licdn\.com\/dms\/document\/[^"'\s<>\\]+/i;
  const directMatch = directDocRe.exec(html);
  if (directMatch?.[0]) {
    return {
      documentManifestUrl: decodeHtmlEntities(directMatch[0]),
      documentTitle: null,
      documentPageCount: null,
    };
  }

  const manifestRe = /https:\/\/[^"'\s<>\\]*licdn\.com\/[^"'\s<>\\]*(?:native-document|feedshare-document)[^"'\s<>\\]*/i;
  const manifestMatch = manifestRe.exec(html);
  if (manifestMatch?.[0]) {
    return {
      documentManifestUrl: decodeHtmlEntities(manifestMatch[0]),
      documentTitle: null,
      documentPageCount: null,
    };
  }

  return { documentManifestUrl: null, documentTitle: null, documentPageCount: null };
}

function extractPostMediaAndReshare(
  html: string,
  posting: Record<string, unknown> | null,
  allNodes: Record<string, unknown>[],
  primaryBodyText: string,
): ExtractedPublicPostMedia {
  const docMeta = extractDocumentCarouselMeta(html);
  const imageUrlSet = new Set<string>();
  const imageAltSet = new Set<string>();
  const externalLinkSet = new Set<string>();
  let videoThumbnailUrl: string | null = null;
  let videoDuration: string | null = null;
  let resharedAuthor: string | null = null;
  let resharedText: string | null = null;

  const inspectImageField = (img: unknown) => {
    if (!img) return;
    if (Array.isArray(img)) {
      for (const entry of img) inspectImageField(entry);
      return;
    }
    if (typeof img === "string") {
      if (isLikelyContentImageUrl(img)) imageUrlSet.add(decodeHtmlEntities(img));
      return;
    }
    if (typeof img === "object") {
      const obj = img as Record<string, unknown>;
      const url = typeof obj.url === "string" ? obj.url : typeof obj.contentUrl === "string" ? obj.contentUrl : null;
      if (url && isLikelyContentImageUrl(url)) imageUrlSet.add(decodeHtmlEntities(url));
      const alt =
        (typeof obj.caption === "string" && obj.caption.trim()) ||
        (typeof obj.description === "string" && obj.description.trim()) ||
        null;
      if (alt && alt.length > 6 && !isGenericLinkedinBoilerplate(alt)) {
        imageAltSet.add(decodeHtmlEntities(alt));
      }
    }
  };

  if (posting) {
    inspectImageField(posting.image);
    const shared =
      posting.sharedContent && typeof posting.sharedContent === "object"
        ? (posting.sharedContent as Record<string, unknown>)
        : null;
    if (shared) {
      if (typeof shared.url === "string" && shared.url.trim()) {
        externalLinkSet.add(shared.url.trim());
      }
      const sharedBody =
        (typeof shared.articleBody === "string" && shared.articleBody.trim()) ||
        (typeof shared.text === "string" && shared.text.trim()) ||
        (typeof shared.description === "string" && shared.description.trim()) ||
        null;
      if (sharedBody && !primaryBodyText.toLowerCase().includes(sharedBody.slice(0, 80).toLowerCase())) {
        resharedText = decodeHtmlEntities(sharedBody).trim();
      }
      const sharedAuthor =
        shared.author && typeof shared.author === "object"
          ? (shared.author as Record<string, unknown>).name
          : null;
      if (typeof sharedAuthor === "string" && sharedAuthor.trim()) {
        resharedAuthor = decodeHtmlEntities(sharedAuthor).trim();
      }
    }
  }

  for (const node of allNodes) {
    if (node["@type"] === "VideoObject") {
      const thumb = Array.isArray(node.thumbnailUrl) ? node.thumbnailUrl[0] : node.thumbnailUrl;
      if (typeof thumb === "string" && thumb.startsWith("http")) {
        videoThumbnailUrl = decodeHtmlEntities(thumb);
      }
      if (typeof node.duration === "string" && node.duration.trim()) {
        videoDuration = node.duration.trim();
      }
    }
  }

  // Scan public HTML for embedded feed images (data-delayed-url or src)
  const imgTagRe = /<img[^>]+(?:data-delayed-url|src)=["'](https:\/\/media\.licdn\.com\/dms\/image\/[^"']+)["'][^>]*>/gi;
  let imgMatch: RegExpExecArray | null;
  while ((imgMatch = imgTagRe.exec(html)) !== null) {
    const fullTag = imgMatch[0];
    const url = decodeHtmlEntities(imgMatch[1] ?? "");
    if (isLikelyContentImageUrl(url)) {
      imageUrlSet.add(url);
      const altMatch = /\balt=["']([^"']+)["']/i.exec(fullTag);
      const alt = altMatch?.[1] ? decodeHtmlEntities(altMatch[1]).trim() : "";
      if (
        alt &&
        alt.length > 10 &&
        !/^no alternative text/i.test(alt) &&
        !isGenericLinkedinBoilerplate(alt)
      ) {
        imageAltSet.add(alt);
      }
    }
    if (imageUrlSet.size >= 6) break;
  }

  // Detect nested reshared commentary in public HTML (strictly second main-feed commentary,
  // NOT generic attributed-text-segment-list__content which also matches public comments!)
  if (!resharedText) {
    const commentaryRe =
      /<p[^>]+data-test-id=["']main-feed-activity-card__commentary["'][^>]*>([\s\S]*?)<\/p>/gi;
    const blocks: string[] = [];
    let cMatch: RegExpExecArray | null;
    while ((cMatch = commentaryRe.exec(html)) !== null) {
      const text = stripHtmlTags(cMatch[1] ?? "");
      if (text && !isGenericLinkedinBoilerplate(text)) blocks.push(text);
      if (blocks.length >= 3) break;
    }
    if (blocks.length >= 2) {
      const secondary = blocks[1]!;
      if (
        secondary.length >= 20 &&
        !primaryBodyText.toLowerCase().includes(secondary.slice(0, 60).toLowerCase())
      ) {
        resharedText = secondary;
      }
    }
  }

  // Capture external URLs mentioned inside the post text (including lnkd.in shortlinks)
  const urlRe = /https?:\/\/[^\s"'<>)]+/gi;
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = urlRe.exec(primaryBodyText)) !== null) {
    const found = urlMatch[0].replace(/[.,;:!?]+$/, "");
    if (!found.includes("linkedin.com/feed/update/")) {
      externalLinkSet.add(found);
    }
    if (externalLinkSet.size >= 8) break;
  }

  return {
    documentManifestUrl: docMeta.documentManifestUrl,
    documentTitle: docMeta.documentTitle,
    documentPageCount: docMeta.documentPageCount,
    imageUrls: [...imageUrlSet].slice(0, 6),
    imageAlts: [...imageAltSet].slice(0, 4),
    videoThumbnailUrl,
    videoDuration,
    resharedAuthor,
    resharedText,
    externalLinks: [...externalLinkSet].slice(0, 8),
  };
}

/**
 * Decides whether a hydrated post should trigger smart multimodal vision inspection
 * (keeps ~80% of text-rich posts at $0 while capturing infographics, diagrams, and image-only posts).
 */
export function shouldRunVisionOnPost(
  item: Pick<SavedPostImportItem, "bodyText" | "postType">,
  media: ExtractedPublicPostMedia,
): boolean {
  if (media.imageUrls.length === 0) return false;
  if (media.documentManifestUrl) return false; // PDF carousels go through unpdf first, then PDF vision fallback if needed
  if (item.postType === "carousel_images") return true;
  if (item.bodyText.trim().length < 280) return true;
  return VISUAL_CUE_RE.test(item.bodyText);
}

/**
 * Pure extractor for an unauthenticated public LinkedIn post HTML page.
 * Prefers `<script type="application/ld+json">` (`SocialMediaPosting`) and falls back cleanly
 * to public DOM commentary / OpenGraph tags while strictly distinguishing auth walls & 404s.
 */
export function extractPublicLinkedinPostHtml(
  html: string,
  fallback: {
    urn: string;
    sourceUrl: string;
    savedAt: string | null;
    snowflakePublishedAt: string | null;
  },
): PublicPostExtractionResult {
  const lower = html.toLowerCase();

  // Check explicit unavailable/deleted markers first
  if (
    lower.includes("this post cannot be displayed") ||
    lower.includes("content is no longer available") ||
    lower.includes("this page doesn’t exist") ||
    lower.includes("this page doesn't exist") ||
    /<title>\s*page not found\s*\|\s*linkedin/i.test(html)
  ) {
    return { status: "not_found", reason: "post_unavailable_or_deleted" };
  }

  // 1. Parse all JSON-LD script blocks
  const jsonLdNodes: Record<string, unknown>[] = [];
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = scriptRe.exec(html)) !== null) {
    const rawJson = scriptMatch[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      collectJsonLdNodes(parsed, jsonLdNodes);
    } catch {
      // Ignore malformed script blocks cleanly
    }
  }

  const posting = pickPrimaryPostingNode(jsonLdNodes);
  const ogTitle = extractMetaContent(html, "og:title");
  const ogDesc = extractMetaContent(html, "og:description") ?? extractMetaContent(html, "description");
  const htmlHeadline = extractAuthorHeadlineFromHtml(html);

  if (posting) {
    const rawBody =
      (typeof posting.articleBody === "string" && posting.articleBody.trim()) ||
      (typeof posting.text === "string" && posting.text.trim()) ||
      (typeof posting.description === "string" && posting.description.trim()) ||
      (typeof posting.headline === "string" && posting.headline.trim()) ||
      "";

    const shared =
      posting.sharedContent && typeof posting.sharedContent === "object"
        ? (posting.sharedContent as Record<string, unknown>)
        : null;
    const sharedTitle =
      (typeof shared?.headline === "string" && shared.headline.trim()) ||
      (typeof shared?.name === "string" && shared.name.trim()) ||
      null;
    const sharedUrl = typeof shared?.url === "string" && shared.url.trim() ? shared.url.trim() : null;

    let bodyText = decodeHtmlEntities(rawBody).replace(/\r\n/g, "\n").trim();
    if (sharedTitle && !bodyText.toLowerCase().includes(sharedTitle.toLowerCase())) {
      bodyText = bodyText ? `${bodyText}\n\n${sharedTitle}` : sharedTitle;
    }
    if (sharedUrl && !bodyText.includes(sharedUrl)) {
      bodyText = bodyText ? `${bodyText}\n${sharedUrl}` : sharedUrl;
    }
    bodyText = bodyText.slice(0, 39_000).trim();

    if (bodyText && !isGenericLinkedinBoilerplate(bodyText)) {
      const media = extractPostMediaAndReshare(html, posting, jsonLdNodes, bodyText);
      const authorObj = extractAuthorObjectFromNodes(posting, jsonLdNodes);
      const htmlAuthor = extractAuthorFromHtml(html);

      const authorName =
        (typeof authorObj?.name === "string" && decodeHtmlEntities(authorObj.name).trim()) ||
        htmlAuthor.authorName ||
        extractAuthorNameFromOgTitle(ogTitle) ||
        null;
      const authorProfileUrl = normalizeAuthorUrl(authorObj?.url) ?? htmlAuthor.authorProfileUrl;
      const authorHeadline =
        (typeof authorObj?.jobTitle === "string" && decodeHtmlEntities(authorObj.jobTitle).trim()) ||
        (typeof authorObj?.description === "string" && decodeHtmlEntities(authorObj.description).trim()) ||
        htmlHeadline ||
        null;

      const publishedAt =
        (typeof posting.datePublished === "string" && normalizeLinkedinCsvTimestamp(posting.datePublished)) ||
        (typeof posting.uploadDate === "string" && normalizeLinkedinCsvTimestamp(posting.uploadDate)) ||
        fallback.snowflakePublishedAt ||
        null;

      let enrichedBody = bodyText;
      if (media.resharedText) {
        const prefix = media.resharedAuthor ? `[Reshared from ${media.resharedAuthor}]` : "[Reshared post]";
        enrichedBody = `${enrichedBody}\n\n${prefix}\n${media.resharedText}`;
      }
      if (media.documentTitle && !enrichedBody.toLowerCase().includes(media.documentTitle.toLowerCase())) {
        const pages = media.documentPageCount ? ` (${media.documentPageCount} slides)` : "";
        enrichedBody = `${enrichedBody}\n\n[Carousel Document: ${media.documentTitle}${pages}]`;
      }
      if (media.imageAlts.length) {
        const freshAlts = media.imageAlts.filter((alt) => !enrichedBody.toLowerCase().includes(alt.toLowerCase()));
        if (freshAlts.length) {
          enrichedBody = `${enrichedBody}\n\n[Image alt]: ${freshAlts.join(" · ")}`;
        }
      }
      enrichedBody = enrichedBody.slice(0, 39_000).trim();

      const rawType = Array.isArray(posting["@type"]) ? posting["@type"][0] : posting["@type"];
      const hasVideoNode =
        rawType === "VideoObject" ||
        Boolean(posting.video) ||
        jsonLdNodes.some((n) => n["@type"] === "VideoObject");
      const postType = media.documentManifestUrl
        ? "carousel_document"
        : hasVideoNode
          ? "video"
          : media.imageUrls.length >= 2
            ? "carousel_images"
            : media.imageUrls.length === 1
              ? "image"
              : sharedUrl
                ? "shared_link"
                : rawType === "Article" || rawType === "BlogPosting"
                  ? "article"
                  : "saved_post";

      const candidate = {
        urn: fallback.urn,
        sourceUrl: fallback.sourceUrl,
        authorName,
        authorProfileUrl,
        authorHeadline,
        bodyText: enrichedBody,
        publishedAt,
        savedAt: fallback.savedAt,
        postType,
        hashtags: extractHashtags(enrichedBody),
      };

      const validated = savedPostImportItemSchema.safeParse(candidate);
      if (validated.success) {
        return { status: "hydrated", item: validated.data, extractor: "json_ld", media };
      }
    }
  }

  // Explicit hard authwall/checkpoint pages (never contain real post commentary)
  const hasHardAuthwall =
    lower.includes("authwall-join-form") ||
    lower.includes("checkpoint/challenge") ||
    /<title>\s*(?:sign in|linkedin login)/i.test(html);

  if (hasHardAuthwall) {
    return { status: "auth_required", reason: "linkedin_authwall" };
  }

  // 2. Fallback: public commentary DOM element or OpenGraph description
  // Note: public LinkedIn pages always have a header "Sign in" link (/uas/login),
  // so extract genuine post commentary BEFORE treating generic login links as an authwall.
  const domCommentaryMatch =
    /<p[^>]+data-test-id=["']main-feed-activity-card__commentary["'][^>]*>([\s\S]*?)<\/p>/i.exec(html) ??
    /<p[^>]+class=["'][^"']*attributed-text-segment-list__content[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(html);

  const domBody = domCommentaryMatch?.[1] ? stripHtmlTags(domCommentaryMatch[1]) : "";
  const bodyText = (domBody || ogDesc || "").trim().slice(0, 39_000);

  if (!bodyText || isGenericLinkedinBoilerplate(bodyText)) {
    if (lower.includes("/authwall") || lower.includes("/uas/login")) {
      return { status: "auth_required", reason: "linkedin_authwall" };
    }
    return { status: "empty_content", reason: "no_public_post_body_found" };
  }

  const media = extractPostMediaAndReshare(html, null, jsonLdNodes, bodyText);
  let enrichedBody = bodyText;
  if (media.resharedText) {
    enrichedBody = `${enrichedBody}\n\n[Reshared post]\n${media.resharedText}`.slice(0, 39_000).trim();
  }
  const htmlAuthor = extractAuthorFromHtml(html);
  const postType = media.documentManifestUrl
    ? "carousel_document"
    : media.imageUrls.length >= 2
      ? "carousel_images"
      : media.imageUrls.length === 1
        ? "image"
        : "saved_post";

  const candidate = {
    urn: fallback.urn,
    sourceUrl: fallback.sourceUrl,
    authorName: htmlAuthor.authorName ?? extractAuthorNameFromOgTitle(ogTitle),
    authorProfileUrl: htmlAuthor.authorProfileUrl,
    authorHeadline: htmlHeadline,
    bodyText: enrichedBody,
    publishedAt: fallback.snowflakePublishedAt,
    savedAt: fallback.savedAt,
    postType,
    hashtags: extractHashtags(enrichedBody),
  };

  const validated = savedPostImportItemSchema.safeParse(candidate);
  if (!validated.success) {
    return { status: "empty_content", reason: "failed_saved_post_schema" };
  }

  return { status: "hydrated", item: validated.data, extractor: "dom_meta", media };
}
