// Pure Page 02: The Walk — Finite 3-Stop Editorial Folio view-model (Luminous Edition).
// Maps live GET/POST /api/walk payloads into sanitized editorial spreads,
// plain-English resurfacing synthesis, connected trail chips, and highlight segments
// with ZERO raw backend metadata (% match, ISO timestamps, scraped LinkedIn chrome).

import type { WalkCardView } from "./view";

export interface WalkTrailChip {
  id: string;
  title: string;
  meta: string;
  kind: "person" | "artifact";
  href: string | null;
  targetStopIndex: number | null;
  snapshotId?: string;
  domain?: string | null;
  seed: string;
  /** Words/phrase inside WHY THIS RESURFACED TODAY that illuminate when this chip is hovered. */
  matchTerms: string[];
}

export interface WalkHighlightSegment {
  text: string;
  highlighted: boolean;
}

export interface WalkFolioStop {
  id: string;
  objectId: string;
  index: number;
  ordinal: string;
  kind: "person" | "artifact";
  href: string | null;
  shown: boolean;
  eyebrow: string;
  headline: string;
  subtitle: string;
  captureNote: string | null;
  captureNoteSegments: WalkHighlightSegment[];
  resurfaceReason: string;
  connectedTrail: WalkTrailChip[];
  mediaCaption: string;
  peekLabel: string;
  snapshotId?: string;
  domain?: string | null;
  coordinates: string;
}

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;
const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
const STOP_WORDS_NUM = ["ZERO", "ONE", "TWO", "THREE"] as const;

const ISO_PATTERN = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?\b/g;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "her", "his",
  "how", "in", "into", "is", "it", "me", "my", "of", "on", "or", "she", "that",
  "the", "their", "them", "this", "to", "was", "were", "what", "where", "who",
  "with", "you", "your",
]);

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function walkCoordinates(seed: string, index: number): string {
  const h = hashSeed(`${seed}:${index}`);
  const latSec = 10 + (h % 44);
  const lonSec = 1 + ((h >>> 8) % 52);
  const latMin = 50 + ((h >>> 16) % 3);
  const lonMin = 20 + ((h >>> 19) % 3);
  return `48°${String(latMin).padStart(2, "0")}'${String(latSec).padStart(2, "0")}"N 2°${String(lonMin).padStart(2, "0")}'${String(lonSec).padStart(2, "0")}"E`;
}

export function scrubWalkText(raw: string): string {
  return raw
    .replace(ISO_PATTERN, "")
    .replace(/\(\s*\d{1,3}%\s*match\s*\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function truncateClean(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  const base = (lastSpace > maxChars * 0.56 ? cut.slice(0, lastSpace) : cut)
    .trimEnd()
    .replace(/[.…,;:–—-]+$/, "");
  return `${base}…`;
}

function domainFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function extractEmbeddedDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i);
  if (!m) return null;
  const mon = m[1]!.slice(0, 3).toUpperCase();
  const day = m[2]!;
  const year = m[3];
  return year ? `${mon} ${day}, ${year}` : `${mon} ${day}`;
}

export function formatWalkPacingRail(localDay?: string | null, stopCount = 3): string {
  let dateLabel = "";
  if (localDay && /^\d{4}-\d{2}-\d{2}$/.test(localDay)) {
    const [y, m, d] = localDay.split("-").map(Number);
    const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1, 12, 0, 0));
    const wd = WEEKDAYS[dt.getUTCDay()];
    const mon = MONTHS_SHORT[dt.getUTCMonth()];
    if (wd && mon) {
      dateLabel = `${wd}, ${mon} ${dt.getUTCDate()}`;
    }
  }
  if (!dateLabel) {
    const now = new Date();
    dateLabel = `${WEEKDAYS[now.getDay()]}, ${MONTHS_SHORT[now.getMonth()]} ${now.getDate()}`;
  }

  const clamped = Math.max(1, Math.min(3, stopCount || 3));
  const word = STOP_WORDS_NUM[clamped] ?? "THREE";
  const noun = clamped === 1 ? "STOP" : "STOPS";
  return `${dateLabel} · A FINITE WALK OF ${word} ${noun}`;
}

/**
 * Strips scraped LinkedIn / social chrome and mid-word excerpt cuts from Walk titles.
 */
export function sanitizeWalkHeading(raw: string, kind: "person" | "artifact"): string {
  let s = scrubWalkText(raw)
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .trim();

  if (kind === "person") {
    const cut = s
      .split(/\s*[•·|—–]\s*/)[0]
      ?.replace(/\b(?:he\/him|she\/her|they\/them|he\/they|she\/they)\b/gi, "")
      .replace(/\b(?:1st|2nd|3rd\+?)\b/gi, "")
      .replace(/\s+(?:reposted\s+this|shared\s+this)\b.*$/i, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    return truncateClean(cut || s, 48);
  }

  const linkedinBreak = s.match(
    /^.{2,110}?(?:\b(?:1st|2nd|3rd\+?)\b|\b(?:he\/him|she\/her|they\/them)\b)[^.]{0,120}?(?:\b\d+[smhdwmo]{1,2}\b|\bEdited\b)\s*(?:[•·|—–-]\s*)*(?:Visible to anyone[^\n]*?\s+)?([\s\S]{12,})$/i,
  );
  if (linkedinBreak?.[1]) {
    s = linkedinBreak[1].trim();
  }

  const orphanPipe = s.match(/^[A-Za-z0-9.&-]{1,16}\s*\|\s*([\s\S]{14,})$/);
  if (orphanPipe?.[1]) {
    s = orphanPipe[1].trim();
  }

  if (/^[a-z]/.test(s)) {
    const cleanSentence = s.match(
      /^[^.!?]{0,75}[.!?]\s+(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+)?([A-Z][\s\S]{14,})$/,
    );
    if (cleanSentence?.[1]) {
      s = cleanSentence[1].trim();
    } else {
      const stripped = s.replace(/^[a-z]{1,12}[,.;:!?]?\s+(?:(?:and|or|of|to|in|for|with|the|a)\s+)?/i, "").trim();
      s = stripped.length >= 10 ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : s.charAt(0).toUpperCase() + s.slice(1);
    }
  }

  const lines = s
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:follow|connect|\+ follow|like|comment|repost|send|\d+\s+comments?)$/i.test(l));

  const first = (lines[0] ?? s)
    .replace(/\s+(?:visit\s+my\b.*|see\s+more\b.*|\.{3,}\s*more)$/i, "")
    .trim();

  return truncateClean(first, 82);
}

function extractWalkSubtitle(stop: WalkCardView, headline: string, domain: string | null): string {
  const sourceEv = stop.evidence.find((e) => e.layer === "source" || e.layer === "extracted");

  if (stop.kind === "person") {
    // Check label segments or source text for role/headline
    const segments = scrubWalkText(stop.label)
      .replace(/^\(\d+\+?\)\s*/g, "")
      .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
      .split(/\s*[•·|—–]\s*/)
      .map((p) => p.replace(/\b(?:he\/him|she\/her|they\/them|1st|2nd|3rd\+?)\b/gi, "").trim())
      .filter((p) => p.length >= 4 && p.toLowerCase() !== headline.toLowerCase());
    if (segments[0]) return truncateClean(segments[0], 72);

    if (sourceEv) {
      const cleanSrc = sanitizeWalkHeading(sourceEv.text, "artifact");
      if (cleanSrc && cleanSrc.toLowerCase() !== headline.toLowerCase()) {
        return truncateClean(cleanSrc, 76);
      }
    }
    return "Person in your saved trail";
  }

  // Artifact subtitle: clean author / source attribution
  const authorLead = scrubWalkText(stop.label)
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .split(/\s*[•·|—–]\s*/)[0]
    ?.replace(/\s+(?:reposted\s+this|shared\s+this)\b.*$/i, "")
    .replace(/\b(?:he\/him|she\/her|they\/them|1st|2nd|3rd\+?)\b/gi, "")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .trim();

  const sourceKind = domain
    ? domain.includes("linkedin.com")
      ? "LinkedIn capture"
      : domain.includes("x.com") || domain.includes("twitter.com")
        ? "X capture"
        : domain
    : "Saved artifact";

  if (authorLead && authorLead.length >= 3 && authorLead.length <= 36 && authorLead.toLowerCase() !== headline.toLowerCase()) {
    return `${authorLead} · ${sourceKind}`;
  }
  return sourceKind;
}

/**
 * Highlights the most salient resurfacing phrase inside the user's capture note
 * with a soft Sunlit Yellow wash (`rgba(255, 212, 59, 0.42)`).
 */
export function highlightCaptureNote(note: string, context: string | null): WalkHighlightSegment[] {
  const clean = note.trim();
  if (!clean) return [];

  // 1. Prefer phrases overlapping today's Walk context if provided
  if (context && context.trim().length > 2) {
    const ctxTokens = [
      ...new Set(
        context
          .toLowerCase()
          .match(/[\p{L}\p{N}]{3,}/gu)
          ?.filter((w) => !STOP_WORDS.has(w)) ?? [],
      ),
    ].sort((a, b) => b.length - a.length);

    if (ctxTokens.length > 0) {
      const escaped = ctxTokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const re = new RegExp(`(${escaped.join("|")})`, "gi");
      if (re.test(clean)) {
        return clean
          .split(re)
          .filter(Boolean)
          .map((part) => ({
            text: part,
            highlighted: ctxTokens.some((tok) => part.toLowerCase() === tok),
          }));
      }
    }
  }

  // 2. Otherwise softly highlight the concise concluding clause or salient 2–3 word motif
  const words = clean.split(/(\s+)/);
  const contentIndices: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w.trim().length >= 3 && !STOP_WORDS.has(w.toLowerCase().replace(/[^a-z0-9]/gi, ""))) {
      contentIndices.push(i);
    }
  }
  if (contentIndices.length >= 2) {
    const startIdx = contentIndices[Math.max(0, contentIndices.length - 3)]!;
    const endIdx = contentIndices[contentIndices.length - 1]!;
    const before = words.slice(0, startIdx).join("");
    const mid = words.slice(startIdx, endIdx + 1).join("").replace(/[.,;!?]+$/, "");
    const trailingPunct = words.slice(startIdx, endIdx + 1).join("").slice(mid.length);
    const after = trailingPunct + words.slice(endIdx + 1).join("");
    const out: WalkHighlightSegment[] = [];
    if (before) out.push({ text: before, highlighted: false });
    if (mid) out.push({ text: mid, highlighted: true });
    if (after) out.push({ text: after, highlighted: false });
    return out;
  }

  return [{ text: clean, highlighted: false }];
}

function buildStopEyebrow(index: number, total: number, stop: WalkCardView): string {
  const idx = String(index + 1).padStart(2, "0");
  const tot = String(Math.max(1, total)).padStart(2, "0");
  const joined = stop.reasons.join(" ").toLowerCase();

  let cadence = "A QUIET ECHO FROM YOUR TRAIL";
  if (joined.includes("current context")) {
    cadence = "ECHOING TODAY'S THREAD";
  } else if (joined.includes("earlier")) {
    cadence = "A QUIET ECHO FROM EARLIER SAVES";
  } else if (joined.includes("multiple")) {
    cadence = "RECURRING ACROSS ENCOUNTERS";
  } else if (joined.includes("saved words")) {
    cadence = "FROM YOUR OWN SAVED WORDS";
  }
  return `STOP ${idx} / ${tot} · ${cadence}`;
}

function buildShortChipTitle(stop: WalkCardView): string {
  const clean = sanitizeWalkHeading(stop.label, stop.kind);
  return truncateClean(clean, 24);
}

function buildConnectedAndReason(
  stop: WalkCardView,
  index: number,
  allStops: WalkCardView[],
  context: string | null,
): { connectedTrail: WalkTrailChip[]; resurfaceReason: string } {
  const chips: WalkTrailChip[] = [];
  const seenIds = new Set<string>();

  // 1. Sibling stops in today's finite walk
  for (let j = 0; j < allStops.length; j++) {
    if (j === index) continue;
    const other = allStops[j]!;
    if (seenIds.has(other.id)) continue;
    seenIds.add(other.id);

    const otherSource = other.evidence.find((e) => e.layer === "source" || e.layer === "extracted");
    const otherUrl = other.evidence.map((e) => e.provenance?.sourceUrl).find(Boolean);
    const otherDomain = domainFromUrl(otherUrl);
    const otherDate = extractEmbeddedDate(otherSource?.text ?? other.label);
    const title = buildShortChipTitle(other);
    const meta = otherDate ?? (other.kind === "person" ? "Person" : otherDomain ?? `Stop 0${j + 1}`);
    const matchWords = title
      .replace(/…$/, "")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w.toLowerCase()));

    chips.push({
      id: `stop:${other.id}`,
      title,
      meta,
      kind: other.kind,
      href: other.href,
      targetStopIndex: j,
      snapshotId: other.evidence.map((e) => e.provenance?.snapshotId).find(Boolean),
      domain: otherDomain,
      seed: `${other.kind}:${other.objectId}`,
      matchTerms: matchWords.length ? [title.replace(/…$/, ""), ...matchWords] : [title],
    });
    if (chips.length >= 2) break;
  }

  // 2. Explicit concept / organization relationships from evidence provenance
  for (const ev of stop.evidence) {
    if (chips.length >= 3) break;
    const rel = ev.provenance?.relationship;
    if (rel && rel.predicate === "associated_with_concept") {
      const cid = `concept:${rel.conceptId}`;
      if (seenIds.has(cid)) continue;
      seenIds.add(cid);
      chips.push({
        id: cid,
        title: truncateClean(rel.conceptLabel, 24),
        meta: "Concept",
        kind: "artifact",
        href: `/concept/${rel.conceptId}`,
        targetStopIndex: null,
        seed: cid,
        matchTerms: [rel.conceptLabel],
      });
    } else if (rel && "organisationId" in rel) {
      const oid = `org:${rel.organisationId}`;
      if (seenIds.has(oid)) continue;
      seenIds.add(oid);
      chips.push({
        id: oid,
        title: truncateClean(rel.organisationLabel, 24),
        meta: rel.predicate === "educated_at" ? "Education" : "Studio",
        kind: "artifact",
        href: null,
        targetStopIndex: null,
        seed: oid,
        matchTerms: [rel.organisationLabel],
      });
    }
  }

  // Build concise, 2-line plain-English WHY THIS RESURFACED TODAY copy that naturally weaves
  // in today's reasons, user thread, and connected chip titles so chip hover illumination feels alive.
  const chipNames = chips.slice(0, 2).map((c) => c.title.replace(/…$/, ""));
  const cleanReasons = stop.reasons.map((r) => scrubWalkText(r)).filter(Boolean);

  let sentence1 = "";
  if (context && context.trim()) {
    sentence1 = `Resurfaced alongside your thread on “${truncateClean(scrubWalkText(context), 58)}”.`;
  } else if (cleanReasons.length > 0) {
    const primary = cleanReasons[0]!;
    const secondary = cleanReasons[1];
    sentence1 = secondary
      ? `${primary} — and ${secondary.charAt(0).toLowerCase()}${secondary.slice(1)}.`
      : `${primary}.`;
  } else {
    sentence1 = "Surfaced quietly from your saved trail of attention for today's walk.";
  }

  let sentence2 = "";
  if (chipNames.length === 2) {
    sentence2 = `Pairs directly in today's walk with ${chipNames[0]} and ${chipNames[1]}.`;
  } else if (chipNames.length === 1) {
    sentence2 = `Connects in your trail with ${chipNames[0]}.`;
  } else if (stop.kind === "person") {
    sentence2 = "Your earlier saved words anchor why this person stood out.";
  } else {
    sentence2 = "Kept in your finite three-stop walk so older sparks stay within reach.";
  }

  return {
    connectedTrail: chips,
    resurfaceReason: `${sentence1} ${sentence2}`,
  };
}

/**
 * Splits `WHY THIS RESURFACED TODAY` into plain vs illuminated spans when a trail chip is hovered.
 */
export function highlightSynthesisForChip(
  text: string,
  hoveredChip: WalkTrailChip | null,
): WalkHighlightSegment[] {
  if (!hoveredChip || !hoveredChip.matchTerms.length) {
    return [{ text, highlighted: false }];
  }
  const terms = [...new Set(hoveredChip.matchTerms.filter((t) => t.trim().length >= 3))].sort(
    (a, b) => b.length - a.length,
  );
  if (!terms.length) return [{ text, highlighted: false }];

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  if (!re.test(text)) return [{ text, highlighted: false }];

  return text
    .split(re)
    .filter(Boolean)
    .map((part) => ({
      text: part,
      highlighted: terms.some((t) => part.toLowerCase() === t.toLowerCase()),
    }));
}

/**
 * Builds the ordered, strictly finite (max 3) folio stop view-models for Page 02: The Walk.
 */
export function buildWalkFolios(
  rawStops: WalkCardView[],
  context: string | null,
): WalkFolioStop[] {
  const finite = rawStops.slice(0, 3);

  return finite.map((stop, index) => {
    const userEv = stop.evidence.find((e) => e.layer === "user");
    const sourceEv = stop.evidence.find((e) => e.layer === "source" || e.layer === "extracted");
    const sourceUrl = stop.evidence.map((e) => e.provenance?.sourceUrl).find(Boolean);
    const snapshotId = stop.evidence.map((e) => e.provenance?.snapshotId).find(Boolean);
    const domain = domainFromUrl(sourceUrl);

    // Post Heading / Person Name strictly leads the hierarchy (never replaced by user capture note)
    const rawHeading =
      stop.kind === "person"
        ? stop.label
        : sourceEv?.text && sourceEv.text.trim().length > 10
          ? sourceEv.text
          : stop.label;
    const headline = sanitizeWalkHeading(rawHeading, stop.kind) || sanitizeWalkHeading(stop.label, stop.kind) || stop.label;
    const subtitle = extractWalkSubtitle(stop, headline, domain);

    const captureNote = userEv ? truncateClean(scrubWalkText(userEv.text), 185) : null;
    const captureNoteSegments = captureNote ? highlightCaptureNote(captureNote, context) : [];

    const { connectedTrail, resurfaceReason } = buildConnectedAndReason(stop, index, finite, context);

    const coords = walkCoordinates(stop.objectId, index);
    const embeddedDate = extractEmbeddedDate(sourceEv?.text ?? stop.label);
    const captionParts = [
      stop.kind === "person" ? "PERSON" : "ARTIFACT",
      ...(embeddedDate ? [`SAVED ${embeddedDate}`] : domain ? [domain.toUpperCase()] : []),
      coords,
    ];

    const ordinal = String(index + 1).padStart(2, "0");
    const peekTitle = truncateClean(headline, 20).replace(/…$/, "").toUpperCase();

    return {
      id: stop.id,
      objectId: stop.objectId,
      index,
      ordinal,
      kind: stop.kind,
      href: stop.href,
      shown: stop.shown,
      eyebrow: buildStopEyebrow(index, finite.length, stop),
      headline,
      subtitle,
      captureNote,
      captureNoteSegments,
      resurfaceReason,
      connectedTrail,
      mediaCaption: captionParts.join(" · "),
      peekLabel: `${ordinal} // ${peekTitle}`,
      snapshotId,
      domain,
      coordinates: coords,
    };
  });
}
