// Pure View Artifact broadsheet & provenance ledger view model (Direction A — Luminous Edition).
// Strictly scrubs raw ISO timestamps, scraped LinkedIn clutter, and backend metadata while
// preserving exact stored text, inline links, user capture notes, and note-to-prose highlights.

import type { inspectMemoryTransaction } from "@/lib/inspection/postgres";

export type ArtifactDetail = NonNullable<Awaited<ReturnType<typeof inspectMemoryTransaction>>["detail"]>;
export type ArtifactObservation = ArtifactDetail["observations"][number];

export interface ProseToken {
  kind: "text" | "link" | "highlight";
  text: string;
  href?: string;
}

export interface ProseParagraph {
  id: string;
  tokens: ProseToken[];
  hasHighlight: boolean;
}

export interface BilletNoteSegment {
  text: string;
  highlighted: boolean;
}

export interface ArtifactViewModel {
  id: string;
  archived: boolean;
  eyebrow: string;
  platform: string;
  headline: string;
  fallbackAuthor: string | null;
  savedDateUpper: string;
  savedDateShort: string;
  sourceUrl: string | null;
  sourceDomain: string | null;
  paragraphs: ProseParagraph[];
  hasStoredText: boolean;
  nextOffset: number | null;
  legacyPersonId: string | null;
  slipNumber: string;
  captureNote: string | null;
  captureNoteSegments: BilletNoteSegment[];
  captureNoteObservationId: string | null;
  captures: Array<{
    id: string;
    dateTime: string;
    sourceUrl: string | null;
  }>;
  nextSnapshot: string | null;
  encounters: Array<{
    id: string;
    label: string;
    dateTime: string;
    archived: boolean;
  }>;
  nextEncounter: string | null;
  observations: Array<
    ArtifactObservation & {
      recordedDateTime: string;
      layerLabel: string;
      reviewEntries: Array<{
        decision: string;
        dateTime: string;
        comment: string | null;
      }>;
    }
  >;
  nextObservation: string | null;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const STOP_WORDS = new Set([
  "a", "about", "after", "all", "also", "an", "and", "are", "as", "at", "be", "been", "but", "by",
  "can", "did", "do", "does", "for", "from", "get", "had", "has", "have", "her", "here", "him",
  "his", "how", "i", "if", "in", "into", "is", "it", "its", "just", "like", "made", "make", "me",
  "more", "most", "my", "no", "not", "now", "of", "on", "one", "only", "or", "other", "our", "out",
  "over", "re", "really", "see", "she", "so", "some", "still", "such", "than", "that", "the",
  "their", "them", "then", "there", "these", "they", "this", "those", "through", "to", "too", "up",
  "us", "use", "very", "was", "we", "were", "what", "when", "where", "which", "who", "why", "will",
  "with", "would", "you", "your",
]);

function hashUuid(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function formatSlipNumber(id: string): string {
  const num = (hashUuid(id) % 880) + 12;
  return `№ ${String(num).padStart(3, "0")}-A`;
}

function parseIsoParts(raw: string | null | undefined): {
  year: number;
  monthIndex: number;
  day: number;
  hours: string;
  minutes: string;
} | null {
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getUTCFullYear(),
    monthIndex: date.getUTCMonth(),
    day: date.getUTCDate(),
    hours: String(date.getUTCHours()).padStart(2, "0"),
    minutes: String(date.getUTCMinutes()).padStart(2, "0"),
  };
}

/** Formats ISO date to clean uppercase editorial date (e.g. "SEP 29, 2026"). Never returns raw ISO. */
export function formatArtifactDateUpper(raw: string | null | undefined): string {
  const p = parseIsoParts(raw);
  if (!p) return "ARCHIVED DATE";
  const month = (MONTHS_SHORT[p.monthIndex] ?? "JAN").toUpperCase();
  return `${month} ${p.day}, ${p.year}`;
}

/** Formats ISO date to compact ticket date (e.g. "SEP 29"). */
export function formatArtifactDateShort(raw: string | null | undefined): string {
  const p = parseIsoParts(raw);
  if (!p) return "";
  const month = (MONTHS_SHORT[p.monthIndex] ?? "JAN").toUpperCase();
  return `${month} ${p.day}`;
}

/** Formats ISO date to human-readable capture ledger timestamp (e.g. "Sep 29, 2026 · 16:37"). */
export function formatCaptureDateTime(raw: string | null | undefined): string {
  const p = parseIsoParts(raw);
  if (!p) return "Date unavailable";
  const month = MONTHS_SHORT[p.monthIndex] ?? "Jan";
  return `${month} ${p.day}, ${p.year} · ${p.hours}:${p.minutes}`;
}

/** Strips scraped LinkedIn UI noise, notification counts, match scores, and raw ISO strings. */
export function sanitizeArtifactHeading(raw: string, maxChars = 96): string {
  const cleaned = raw
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, "")
    .replace(/\(\d{1,3}%\s*match\)/gi, "")
    .replace(/\b\d{1,3}%\s*match\b/gi, "")
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
    .replace(/\s+(?:reposted\s+this|shared\s+this|commented\s+on\s+this)\b.*$/i, "")
    .replace(/\bhashtag#/gi, "#")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > maxChars * 0.55 ? slice.slice(0, lastSpace) : slice).trimEnd()}…`;
}

function sanitizeProseLine(raw: string): string {
  return raw
    .replace(/\bhashtag#/gi, "#")
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function sourceDomainFromUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function deriveEyebrowAndPlatform(
  artifactType: string,
  sourceUrl: string | null,
): { eyebrow: string; platform: string; domain: string | null } {
  const domain = sourceDomainFromUrl(sourceUrl);
  const isLinkedIn = domain !== null && /(^|\.)linkedin\.com$/i.test(domain);
  const normalizedType = artifactType.toLowerCase();

  if (isLinkedIn) {
    if (normalizedType.includes("profile")) {
      return { eyebrow: "SAVED ARTIFACT · LINKEDIN PROFILE", platform: "LINKEDIN", domain };
    }
    return { eyebrow: "SAVED ARTIFACT · LINKEDIN POST", platform: "LINKEDIN", domain };
  }

  if (normalizedType.includes("post") || normalizedType.includes("social")) {
    return {
      eyebrow: `SAVED ARTIFACT · ${domain ? domain.toUpperCase() : "SOCIAL POST"}`,
      platform: (domain ?? "POST").toUpperCase(),
      domain,
    };
  }

  if (normalizedType.includes("article") || normalizedType.includes("web")) {
    return {
      eyebrow: `SAVED ARTIFACT · ${domain ? domain.toUpperCase() : "WEB ARTICLE"}`,
      platform: (domain ?? "WEB").toUpperCase(),
      domain,
    };
  }

  return {
    eyebrow: `SAVED ARTIFACT · ${domain ? domain.toUpperCase() : "ARCHIVAL RECORD"}`,
    platform: (domain ?? "ARCHIVE").toUpperCase(),
    domain,
  };
}

function extractFallbackAuthor(text: string | null, sourceUrl: string | null): string | null {
  // Check LinkedIn post URL slug: /posts/guidorosso_... or /in/marco-rossi
  if (sourceUrl) {
    try {
      const u = new URL(sourceUrl);
      const postMatch = u.pathname.match(/\/posts\/([a-z0-9-]+?)_/i);
      if (postMatch?.[1]) {
        const words = postMatch[1]
          .split("-")
          .filter((w) => w.length > 0 && !/^\d+$/.test(w))
          .slice(0, 3);
        if (words.length >= 2) {
          return words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
        }
      }
      const inMatch = u.pathname.match(/\/in\/([a-z0-9-]+)/i);
      if (inMatch?.[1]) {
        const words = inMatch[1]
          .split("-")
          .filter((w) => w.length > 0 && !/^[0-9a-f]{6,}$/i.test(w))
          .slice(0, 3);
        if (words.length >= 1) {
          return words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
        }
      }
    } catch {
      // ignore invalid URL
    }
  }

  // Fallback: check if opening line is a short "Name • Role" header
  if (text) {
    const firstLine = text.split(/\r?\n/)[0]?.trim() ?? "";
    const bulletMatch = firstLine.match(/^([A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z'’-]+){1,2})\s*[•·|]/);
    if (bulletMatch?.[1]) return sanitizeArtifactHeading(bulletMatch[1], 40);
  }
  return null;
}

function splitParagraphs(rawText: string | null): string[] {
  if (!rawText) return [];
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  // Prefer double-newline paragraph breaks; fall back to single-newline blocks for LinkedIn posts
  const blocks = normalized.includes("\n\n")
    ? normalized.split(/\n{2,}/)
    : normalized.split(/\n+/);

  return blocks.map(sanitizeProseLine).filter((p) => p.length > 0);
}

function deriveHeadline(paragraphs: string[], sourceDomain: string | null, fallbackAuthor: string | null): {
  headline: string;
  bodyParagraphs: string[];
} {
  if (!paragraphs.length) {
    return {
      headline: fallbackAuthor
        ? `Saved Note from ${fallbackAuthor}`
        : sourceDomain
          ? `Saved Capture from ${sourceDomain}`
          : "Saved Artifact",
      bodyParagraphs: [],
    };
  }

  const first = paragraphs[0]!;
  // If the first paragraph is a crisp standalone title (<= 88 chars and doesn't end with a long multi-sentence body),
  // promote it to the Hero Headline and keep subsequent paragraphs as reading prose.
  const firstSentences = first.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (paragraphs.length > 1 && first.length <= 88 && firstSentences.length === 1) {
    return {
      headline: sanitizeArtifactHeading(first, 88),
      bodyParagraphs: paragraphs.slice(1),
    };
  }

  // Otherwise derive a concise editorial headline from the opening sentence/clause while keeping all prose intact
  const leadClause = firstSentences[0] ?? first;
  return {
    headline: sanitizeArtifactHeading(leadClause, 84),
    bodyParagraphs: paragraphs,
  };
}

function extractKeywords(note: string | null): string[] {
  if (!note) return [];
  const tokens = note
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(tokens));
}

/** Highlights a salient 2-3 word technical/conceptual phrase inside the right-margin Le Billet note. */
export function buildBilletNoteSegments(note: string | null): BilletNoteSegment[] {
  if (!note || !note.trim()) return [];
  const clean = note.trim();
  const parts = clean.split(/(\s+)/);
  const contentIndices: number[] = [];

  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]!.trim().replace(/[^a-zA-Z0-9-]/g, "");
    if (w.length >= 3 && !STOP_WORDS.has(w.toLowerCase())) {
      contentIndices.push(i);
    }
  }

  if (contentIndices.length >= 3) {
    // Prefer an early-to-mid 3-word phrase (mirrors "CSS gradient wipe" in the mockup)
    const anchor = contentIndices.length >= 5 ? 1 : 0;
    const start = contentIndices[anchor]!;
    const end = contentIndices[Math.min(contentIndices.length - 1, anchor + 2)]!;
    const before = parts.slice(0, start).join("");
    const midRaw = parts.slice(start, end + 1).join("");
    const mid = midRaw.replace(/[.,;!?]+$/, "");
    const after = midRaw.slice(mid.length) + parts.slice(end + 1).join("");
    const out: BilletNoteSegment[] = [];
    if (before) out.push({ text: before, highlighted: false });
    if (mid) out.push({ text: mid, highlighted: true });
    if (after) out.push({ text: after, highlighted: false });
    return out;
  }

  return [{ text: clean, highlighted: false }];
}

const URL_OR_DOMAIN_RE =
  /(https?:\/\/[^\s)<>]+[^\s.,;:!?)<>])|(?<![@\w/.-])\b([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|dev|io|org|net|co|ai|app|design|studio|xyz|me|fr|uk)(?:\/[^\s.,;:!?)<>]*)?)\b/gi;

function shortenUrlLabel(href: string): string {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "");
    if (!path || path === "/") return host;
    const tail = path.split("/").filter(Boolean).slice(-1)[0] ?? host;
    const cleanTail = decodeURIComponent(tail).replace(/[-_]+/g, " ").trim();
    if (cleanTail.length >= 3 && cleanTail.length <= 28) return cleanTail;
    return `${host}${path.slice(0, 18)}…`;
  } catch {
    return href.slice(0, 32);
  }
}

function tokenizeLinks(text: string): ProseToken[] {
  const tokens: ProseToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URL_OR_DOMAIN_RE)) {
    const fullUrl = match[1];
    const bareDomain = match[2];
    const rawMatch = match[0];
    const start = match.index ?? 0;
    if (start > cursor) {
      tokens.push({ kind: "text", text: text.slice(cursor, start) });
    }
    if (fullUrl) {
      tokens.push({ kind: "link", text: shortenUrlLabel(fullUrl), href: fullUrl });
    } else if (bareDomain) {
      tokens.push({
        kind: "link",
        text: bareDomain,
        href: `https://${bareDomain}`,
      });
    } else {
      tokens.push({ kind: "text", text: rawMatch });
    }
    cursor = start + rawMatch.length;
  }
  if (cursor < text.length) {
    tokens.push({ kind: "text", text: text.slice(cursor) });
  }
  return tokens;
}

/** Finds the single clause/phrase in the reading prose best tied to the user's Le Billet capture note. */
function buildHighlightedParagraphs(paragraphs: string[], captureNote: string | null): ProseParagraph[] {
  const keywords = extractKeywords(captureNote);
  let bestParaIdx = -1;
  let bestSpan: { start: number; end: number; score: number } | null = null;

  if (keywords.length > 0) {
    paragraphs.forEach((para, pIdx) => {
      // Evaluate sentence/clause spans split on punctuation
      const clauseRe = /[^.!?\n]+[.!?]?/g;
      for (const m of para.matchAll(clauseRe)) {
        const rawClause = m[0];
        const baseStart = m.index ?? 0;
        // Sub-split on ", " or " — " for tight editorial highlighter spans
        const subParts = rawClause.split(/(?<=,\s|—\s|;\s)/);
        let offset = 0;
        for (const sub of subParts) {
          const lower = sub.toLowerCase();
          let score = 0;
          for (const kw of keywords) {
            if (lower.includes(kw)) score += kw.length >= 5 ? 2 : 1;
          }
          const trimmed = sub.trim();
          if (score > 0 && trimmed.length >= 14 && trimmed.length <= 140) {
            const leadWs = sub.indexOf(trimmed);
            const cleanText = trimmed.replace(/^["'“‘(\s]+|[,;:\s]+$/g, "");
            const start = baseStart + offset + leadWs + trimmed.indexOf(cleanText);
            const end = start + cleanText.length;
            if (!bestSpan || score > bestSpan.score) {
              bestParaIdx = pIdx;
              bestSpan = { start, end, score };
            }
          }
          offset += sub.length;
        }
      }
    });
  }

  return paragraphs.map((para, idx) => {
    if (idx !== bestParaIdx || !bestSpan) {
      return { id: `p-${idx}`, tokens: tokenizeLinks(para), hasHighlight: false };
    }
    const { start, end } = bestSpan;
    const before = para.slice(0, start);
    const hit = para.slice(start, end);
    const after = para.slice(end);
    const tokens: ProseToken[] = [
      ...tokenizeLinks(before),
      { kind: "highlight", text: hit },
      ...tokenizeLinks(after),
    ];
    return { id: `p-${idx}`, tokens, hasHighlight: true };
  });
}

function observationLayerLabel(layer: string): string {
  if (layer === "user") return "Your words";
  if (layer === "source") return "Source text";
  if (layer === "inferred") return "Inference";
  return "Extracted text";
}

function formatEncounterKind(kind: string): string {
  return kind
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildArtifactViewModel(detail: ArtifactDetail): ArtifactViewModel {
  const artifact = detail.artifact;
  const sourceUrl = artifact?.sourceUrl ?? detail.sources[0]?.sourceUrl ?? null;
  const { eyebrow, platform, domain } = deriveEyebrowAndPlatform(artifact?.type ?? "artifact", sourceUrl);
  const rawParagraphs = splitParagraphs(artifact?.text ?? null);
  const fallbackAuthor = extractFallbackAuthor(artifact?.text ?? null, sourceUrl);
  const { headline, bodyParagraphs } = deriveHeadline(rawParagraphs, domain, fallbackAuthor);

  // Locate primary user capture note (`reason_for_noticing`):
  // 1. User-layer observation directly on the artifact
  // 2. Explicit capture context recorded on the artifact's linked Capture encounter
  const primaryUserObs =
    detail.observations.find((obs) => obs.layer === "user" && obs.active) ??
    detail.observations.find((obs) => obs.layer === "user") ??
    null;

  const encounterContext =
    detail.encounters.find((enc) => !enc.archived && "contextText" in enc && Boolean(enc.contextText?.trim())) ??
    detail.encounters.find((enc) => "contextText" in enc && Boolean(enc.contextText?.trim())) ??
    null;

  const directCaptureNote =
    artifact && "captureNote" in artifact && typeof artifact.captureNote === "string"
      ? artifact.captureNote.trim()
      : null;

  const captureNote =
    directCaptureNote ||
    primaryUserObs?.bodyText?.trim() ||
    (encounterContext && "contextText" in encounterContext ? encounterContext.contextText?.trim() : null) ||
    null;
  const captureNoteSegments = buildBilletNoteSegments(captureNote);
  const paragraphs = buildHighlightedParagraphs(bodyParagraphs, captureNote);

  const primaryDateIso = artifact?.capturedAt ?? detail.sources[0]?.capturedAt ?? null;

  return {
    id: detail.id,
    archived: detail.archived,
    eyebrow,
    platform,
    headline,
    fallbackAuthor,
    savedDateUpper: formatArtifactDateUpper(primaryDateIso),
    savedDateShort: formatArtifactDateShort(primaryDateIso),
    sourceUrl,
    sourceDomain: domain,
    paragraphs,
    hasStoredText: Boolean(artifact?.text && artifact.text.trim().length > 0),
    nextOffset: artifact?.nextOffset ?? null,
    legacyPersonId: artifact?.legacyPersonId ?? null,
    slipNumber: formatSlipNumber(detail.id),
    captureNote,
    captureNoteSegments,
    captureNoteObservationId: primaryUserObs?.id ?? null,
    captures: detail.sources.map((src) => ({
      id: src.id,
      dateTime: formatCaptureDateTime(src.capturedAt),
      sourceUrl: src.sourceUrl,
    })),
    nextSnapshot: detail.nextSnapshot,
    encounters: detail.encounters.map((enc) => ({
      id: enc.id,
      label: formatEncounterKind(enc.kind),
      dateTime: formatCaptureDateTime(enc.occurredAt),
      archived: enc.archived,
    })),
    nextEncounter: detail.nextEncounter,
    observations: detail.observations.map((obs) => ({
      ...obs,
      recordedDateTime: formatCaptureDateTime(obs.recordedAt),
      layerLabel: observationLayerLabel(obs.layer),
      reviewEntries: obs.reviews.map((rev) => ({
        decision: rev.decision,
        dateTime: formatCaptureDateTime(rev.reviewedAt),
        comment: rev.comment ?? null,
      })),
    })),
    nextObservation: detail.nextObservation,
  };
}
