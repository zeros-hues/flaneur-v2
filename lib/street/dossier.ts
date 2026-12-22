// Pure Street (Page 01) Field Dossier view-model (Luminous Edition).
// Transforms live POST /api/query Block[] responses into metadata-scrubbed archival slips,
// TRAIL SYNTHESIS, per-slip MEMORY DOSSIER metadata, and live cross-references with zero backend leakage.

import type { AskSource } from "@/lib/ask";
import type { Block, MarginItem } from "@/lib/query/blocks";
import type { MemoryBlock, MemoryItem } from "@/lib/query/memory";
import type { DiscoveredPattern } from "@/lib/retrieval/pattern-types";
import type { Coverage, EmptyReason, SearchHit } from "@/lib/search/types";

export type StreetFilterKind = "all" | "people" | "artifacts";

export interface StreetSlipLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface StreetThreadTag {
  key: string;
  label: string;
}

export interface StreetCrossRef {
  targetSlipId: string;
  targetIndex: number;
  label: string;
}

export interface StreetSlip {
  id: string;
  kind: "artifact" | "person" | "encounter";
  href: string;
  /** Quiet uppercase tabular attribution parts: WHO · TYPE · DATE */
  metaParts: string[];
  /** Actual sanitized post/artifact/person heading (NEVER replaced by user capture note). */
  headline: string;
  excerpt: string | null;
  /** User capture note (`reason_for_noticing`). */
  reason: string | null;
  /** Person / author display name for WHO section. */
  who: string;
  /** Role, company, or domain context for WHO section. */
  whoContext: string | null;
  /** Plain-English per-slip provenance truth summary (e.g. "User note · LinkedIn post · 1 inferred link"). */
  provenanceSummary: string;
  /** Concept/topic threads belonging to this slip (powers SHARED THREADS spotlight). */
  sharedThreads: StreetThreadTag[];
  /** Clickable cross-links to other slips in this query's trail (powers LINKED IN YOUR TRAIL). */
  linkedInTrail: StreetCrossRef[];
  tags: string[];
  thumbnail: {
    kind: "artifact" | "person";
    src?: string;
    snapshotId?: string;
    domain?: string | null;
    label: string;
    seed: string;
  };
  sourceUrl: string | null;
  links: StreetSlipLink[];
  coordinates: string;
  /** Canonical matching keys shared with CORRESPONDENCES rows. */
  matchKeys: string[];
  uncertain?: boolean;
  subnote?: string | null;
}

export interface CorrespondenceEntry {
  key: string;
  label: string;
  href?: string;
  slipIds: string[];
}

export interface CorrespondencesModel {
  sharedPattern: { text: string; slipIds: string[] } | null;
  linkedPeople: CorrespondenceEntry[];
  contextCluster: CorrespondenceEntry[];
  defaultCoordinates: string;
  provenance: {
    summary: string;
    parts: { key: string; text: string; slipIds: string[] }[];
  };
}

export interface StreetDossier {
  query: string;
  discoveryCount: number;
  counts: {
    all: number;
    people: number;
    artifacts: number;
  };
  /** Compact editorial filter-rail summary (e.g. "8 DISCOVERIES · JUNE–OCT 2026"). */
  railMeta: string;
  /** Full human-readable discovery sentence preserved for accessibility & tests. */
  summaryLine: string;
  /** Concise 2-line synthesis of themes & people across returned results. */
  trailSynthesis: string | null;
  slips: StreetSlip[];
  correspondences: CorrespondencesModel;
  answer: { text: string; sources: AskSource[]; drawnFrom: number } | null;
  patterns: DiscoveredPattern[];
  clarificationQuestions: string[];
  emptyReason: EmptyReason | "unavailable" | "insufficient_population" | null;
  emptyMessage: string | null;
  coverage: Coverage | null;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTHS_SHORT = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

const ISO_PATTERN = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?\b/g;

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "how",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "was",
  "what",
  "where",
  "who",
  "with",
  "your",
]);

/** Strip raw ISO timestamps or internal percentage tags if any appear in raw strings. */
export function scrubText(raw: string): string {
  return raw
    .replace(ISO_PATTERN, (iso) => formatMonthYear(iso) ?? "")
    .replace(/\(\s*\d{1,3}%\s*match\s*\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function formatMonthYear(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  const d = new Date(ts);
  const month = MONTHS[d.getUTCMonth()];
  if (!month) return null;
  return `${month} ${d.getUTCFullYear()}`;
}

export function formatEditorialDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  const d = new Date(ts);
  const mon = MONTHS_SHORT[d.getUTCMonth()];
  if (!mon) return null;
  return `${mon} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatDateSpan(timestamps: number[]): string | null {
  if (!timestamps.length) return null;
  const sorted = [...timestamps].sort((a, b) => b - a);
  const newest = sorted[0];
  const oldest = sorted[sorted.length - 1];
  if (newest === undefined || oldest === undefined) return null;
  const dNew = new Date(newest);
  const dOld = new Date(oldest);
  const newMonth = MONTHS[dNew.getUTCMonth()];
  const oldMonth = MONTHS[dOld.getUTCMonth()];
  if (!newMonth || !oldMonth) return null;
  const newYear = dNew.getUTCFullYear();
  const oldYear = dOld.getUTCFullYear();
  if (newYear === oldYear && newMonth === oldMonth) {
    return `${newMonth} ${newYear}`;
  }
  if (newYear === oldYear) {
    return `${newMonth} – ${oldMonth} ${newYear}`;
  }
  return `${newMonth} ${newYear} – ${oldMonth} ${oldYear}`;
}

function formatCompactDateSpan(timestamps: number[]): string | null {
  if (!timestamps.length) return null;
  const sorted = [...timestamps].sort((a, b) => a - b);
  const oldest = sorted[0];
  const newest = sorted[sorted.length - 1];
  if (oldest === undefined || newest === undefined) return null;
  const dOld = new Date(oldest);
  const dNew = new Date(newest);
  const oldMon = MONTHS_SHORT[dOld.getUTCMonth()];
  const newMon = MONTHS_SHORT[dNew.getUTCMonth()];
  if (!oldMon || !newMon) return null;
  const oldYear = dOld.getUTCFullYear();
  const newYear = dNew.getUTCFullYear();
  if (oldYear === newYear && oldMon === newMon) {
    return `${newMon} ${newYear}`;
  }
  if (oldYear === newYear) {
    return `${oldMon}–${newMon} ${newYear}`;
  }
  return `${oldMon} ${oldYear}–${newMon} ${newYear}`;
}

export function formatDiscoverySummary(count: number, dateSpan: string | null): string {
  const noun = count === 1 ? "discovery" : "discoveries";
  if (dateSpan) {
    return `${count} ${noun} in your trail of attention · resurfaced from ${dateSpan}`;
  }
  return `${count} ${noun} in your trail of attention`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic subtle Paris Flaneur coordinate anchored near 48°51'24"N 2°21'05"E. */
export function slipCoordinates(seed: string, index: number): string {
  const h = hashSeed(`${seed}:${index}`);
  const latSec = 10 + (h % 44);
  const lonSec = 1 + ((h >>> 8) % 52);
  const latMin = 50 + ((h >>> 16) % 3);
  const lonMin = 20 + ((h >>> 19) % 3);
  return `48°${String(latMin).padStart(2, "0")}'${String(latSec).padStart(2, "0")}"N 2°${String(lonMin).padStart(2, "0")}'${String(lonSec).padStart(2, "0")}"E`;
}

function truncateEditorial(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  const base = (lastSpace > maxChars * 0.58 ? cut.slice(0, lastSpace) : cut)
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

function humanSourceType(domain: string | null, kind: "artifact" | "person" | "encounter"): string {
  if (kind === "person") return "Saved profile";
  if (kind === "encounter") return "Recorded encounter";
  if (!domain) return "Source artifact";
  const d = domain.toLowerCase();
  if (d.includes("linkedin.com")) return "LinkedIn post";
  if (d.includes("x.com") || d.includes("twitter.com")) return "X post";
  if (d.includes("github.com")) return "GitHub repository";
  if (d.includes("youtube.com") || d.includes("youtu.be")) return "Video capture";
  if (d.includes("substack.com")) return "Substack essay";
  if (d.includes("medium.com")) return "Medium article";
  return domain;
}

/**
 * Strips scraped UI noise and mid-word excerpt cuts from captured post titles:
 * - Notification badges: "(7) ", "(24) "
 * - Platform chrome: "Feed post ", "Post by ", "| LinkedIn", "— LinkedIn", "- X"
 * - Mid-word leading fragments caused by evidence excerpt slicing (e.g. "hicle instrument..." -> "Instrument...")
 * - Leading orphan bio prefixes ("Labs | Launch videos..." -> "Launch videos...")
 */
export function sanitizePostHeading(raw: string, fallbackAuthor?: string | null): string {
  let s = scrubText(raw)
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .trim();

  // Peel off scraped LinkedIn author/bio headers ending with relative timestamps
  const linkedinTimeBreak = s.match(
    /^.{2,110}?(?:\b(?:1st|2nd|3rd\+?)\b|\b(?:he\/him|she\/her|they\/them)\b)[^.]{0,120}?(?:\b\d+[smhdwmo]{1,2}\b|\bEdited\b)\s*(?:[•·|—–-]\s*)*(?:Visible to anyone[^\n]*?\s+)?(.{12,})$/i,
  );
  if (linkedinTimeBreak?.[1]) {
    s = linkedinTimeBreak[1].trim();
  } else if (fallbackAuthor && fallbackAuthor.length >= 3) {
    const escaped = fallbackAuthor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const prefixed = s.replace(
      new RegExp(
        `^${escaped}\\s*(?:\\b(?:he\\/him|she\\/her|they\\/them)\\b\\s*)?(?:[•·|—–-]\\s*(?:1st|2nd|3rd\\+?)\\s*)+`,
        "i",
      ),
      "",
    );
    if (prefixed.trim().length >= 12 && prefixed !== s) {
      s = prefixed.trim();
    }
  }

  // Strip orphan prefix fragment before a pipe divider (e.g. "Labs | Launch videos..." -> "Launch videos...")
  const orphanPipe = s.match(/^[A-Za-z0-9.&-]{1,16}\s*\|\s*([\s\S]{14,})$/);
  if (orphanPipe?.[1]) {
    s = orphanPipe[1].trim();
  }

  // Handle mid-word leading truncation from excerpt slicing (e.g. "s, Igor...", "hicle instrument...", "win and design...")
  if (/^[a-z]/.test(s)) {
    // 1. If a clean capitalized sentence starts shortly after a period/date marker, prefer that clean headline.
    const cleanSentence = s.match(/^[^.!?]{0,75}[.!?]\s+(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+)?([A-Z][\s\S]{14,})$/);
    if (cleanSentence?.[1]) {
      s = cleanSentence[1].trim();
    } else {
      // 2. Otherwise drop the broken partial first word + leading punctuation/conjunction
      const stripped = s.replace(/^[a-z]{1,12}[,.;:!?]?\s+(?:(?:and|or|of|to|in|for|with|the|a)\s+)?/i, "").trim();
      if (stripped.length >= 12) {
        s = stripped.charAt(0).toUpperCase() + stripped.slice(1);
      } else {
        s = s.charAt(0).toUpperCase() + s.slice(1);
      }
    }
  }

  // Prefer the first crisp title-like line if the body is multi-line.
  const lines = s
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:follow|connect|\+ follow|like|comment|repost|send|\d+\s+comments?)$/i.test(l));

  let candidate = lines[0] ?? s;

  // Trim trailing scraped CTA noise like "Visit my..." / "See more"
  candidate = candidate.replace(/\s+(?:visit\s+my\b.*|see\s+more\b.*|\.{3,}\s*more)$/i, "").trim();

  return truncateEditorial(candidate, 108);
}

/**
 * Extracts an embedded human date (e.g. "Oct 10", "June 2026") from captured source text when
 * structured timestamps aren't returned on the query payload.
 */
function extractEmbeddedDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = raw.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})(?:,?\s*(\d{4}))?\b/i);
  if (!m) return null;
  const mon = m[1]!.slice(0, 3).toUpperCase();
  const day = m[2]!;
  const year = m[3];
  return year ? `${mon} ${day}, ${year}` : `${mon} ${day}`;
}

/**
 * Extracts a clean, single-line person/author name & optional role context from captured strings.
 * Strips LinkedIn repost chrome ("Guido Rosso reposted this Mike W." -> "Guido Rosso") and fixes spacing.
 */
function parseAuthorMeta(raw: string): { name: string; role: string | null } {
  const cleaned = scrubText(raw)
    .replace(/^\(\d+\+?\)\s*/g, "")
    .replace(/^(?:feed\s+post|post\s+by|shared\s+by)\s+/i, "")
    .replace(/\s*(?:\||—|–|-)\s*(?:linkedin|twitter|x|medium|substack|youtube)\s*$/i, "")
    .replace(/(\w)\s*&(\w)/g, "$1 & $2")
    .trim();

  const segments = cleaned
    .split(/\s*[•·|—–]\s*/)
    .map((part) =>
      part
        .replace(/\b(?:he\/him|she\/her|they\/them|he\/they|she\/they)\b/gi, "")
        .replace(/\b(?:1st|2nd|3rd\+?)\b/gi, "")
        .replace(/\s{2,}/g, " ")
        .trim(),
    )
    .filter(Boolean);

  let rawName = segments[0] ?? cleaned;
  // Strip LinkedIn repost / reaction suffixes so "Guido Rosso reposted this Mike W." resolves cleanly to "Guido Rosso"
  rawName = rawName
    .replace(/\s+(?:reposted\s+this|shared\s+this|commented\s+on\s+this|liked\s+this)\b.*$/i, "")
    .trim();

  // If a studio/author header ran straight into a slogan (e.g. "Work & Walsh QX Quality Experience..."),
  // trim cleanly after the studio/person name before uppercase acronym taglines.
  const sloganSplit = rawName.match(/^([A-Z][a-zA-Z]+(?:\s*(?:&|and)\s*[A-Z][a-zA-Z]+|\s+[A-Z][a-zA-Z'-]+){0,2})\s+(?:[A-Z]{2,}\s+.+)$/);
  let extractedSlogan: string | null = null;
  if (sloganSplit?.[1]) {
    extractedSlogan = rawName.slice(sloganSplit[1].length).trim();
    rawName = sloganSplit[1].trim();
  }

  const name = truncateEditorial(rawName, 30);
  const roleCandidate =
    segments.slice(1).find((seg) => seg.length >= 4 && !/^\d+[smhdwmo]{1,2}$/i.test(seg)) ??
    extractedSlogan ??
    null;
  const role = roleCandidate ? truncateEditorial(roleCandidate, 52) : null;
  return { name, role };
}

/**
 * Splits a user capture note into plain and query-matched spans for soft Sunlit Yellow highlighting.
 */
export function highlightQuerySegments(text: string, query: string): Array<{ text: string; match: boolean }> {
  const tokens = [
    ...new Set(
      query
        .toLowerCase()
        .match(/[\p{L}\p{N}]{2,}/gu)
        ?.filter((t) => !STOP_WORDS.has(t)) ?? [],
    ),
  ].sort((a, b) => b.length - a.length);

  if (!tokens.length || !text) return [{ text, match: false }];

  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re).filter((p) => p.length > 0);

  return parts.map((part) => ({
    text: part,
    match: tokens.some((tok) => part.toLowerCase() === tok),
  }));
}

const GENERIC_RETRIEVAL_HEADLINES = new Set([
  "relevant to your current context",
  "matched your query",
  "semantic match",
  "lexical match",
]);

function slipFromMemoryItem(item: MemoryItem, index: number): {
  slip: StreetSlip;
  layers: { user: number; source: number; extracted: number; inferred: number };
  people: { id: string; name: string; href: string }[];
  clusters: { label: string; href?: string }[];
} {
  const userEv = item.evidence.find((e) => e.layer === "user");
  const sourceEv = item.evidence.find((e) => e.layer === "source" || e.layer === "extracted");
  const inferredEv = item.evidence.find((e) => e.layer === "inferred");

  const kindLabel =
    item.kind === "person" ? "PERSON" : item.kind === "encounter" ? "ENCOUNTER" : "ARTIFACT";

  const sourceUrl =
    item.evidence.map((e) => e.provenance?.sourceUrl).find((u): u is string => Boolean(u)) ?? null;
  const snapshotId =
    item.evidence.map((e) => e.provenance?.snapshotId).find((s): s is string => Boolean(s)) ?? undefined;
  const domain = domainFromUrl(sourceUrl ?? undefined);

  const authorParsed = parseAuthorMeta(item.label || "");
  const who =
    item.kind === "person"
      ? authorParsed.name || item.label
      : authorParsed.name && authorParsed.name.length <= 36 && !authorParsed.name.includes("http")
        ? authorParsed.name
        : domain ?? "Saved Trail";
  const whoContext =
    authorParsed.role ?? (domain && domain.toLowerCase() !== who.toLowerCase() ? domain : null);

  // Actual post/artifact heading — NEVER substitute user capture note when a source/label exists.
  const rawHeadingSource =
    item.kind === "person"
      ? item.label
      : sourceEv?.text ?? inferredEv?.text ?? item.label ?? userEv?.text ?? "";
  const headline = sanitizePostHeading(rawHeadingSource, who) || sanitizePostHeading(item.label) || item.label;

  // Separate user capture note (reason_for_noticing)
  let reasonRaw: string | null = null;
  if (userEv && scrubText(userEv.text) !== scrubText(rawHeadingSource)) {
    reasonRaw = userEv.text;
  } else if (item.retrievalReason?.headline) {
    const candidate = scrubText(item.retrievalReason.headline);
    if (candidate && !GENERIC_RETRIEVAL_HEADLINES.has(candidate.toLowerCase())) {
      reasonRaw = candidate;
    }
  }
  const reason = reasonRaw ? truncateEditorial(scrubText(reasonRaw), 140) : null;

  // Attribution rail: WHO · TYPE · DATE (only include real parts)
  const embeddedDate = extractEmbeddedDate(sourceEv?.text ?? item.label);
  const metaParts: string[] = [];
  if (who && who.toLowerCase() !== headline.toLowerCase()) {
    metaParts.push(who.toUpperCase());
  } else if (domain) {
    metaParts.push(domain.toUpperCase());
  }
  metaParts.push(kindLabel);
  if (embeddedDate) {
    metaParts.push(embeddedDate);
  }

  const tags: string[] = [];
  const clusters: { label: string; href?: string }[] = [];
  const people: { id: string; name: string; href: string }[] = [];

  if (item.kind === "person") {
    people.push({ id: item.id, name: who, href: `/person/${item.id}` });
  }
  if (item.retrievalReason?.conceptBridge) {
    tags.push(item.retrievalReason.conceptBridge);
    clusters.push({ label: item.retrievalReason.conceptBridge });
  }
  for (const ev of item.evidence) {
    const rel = ev.provenance?.relationship;
    if (rel && rel.predicate === "associated_with_concept") {
      tags.push(rel.conceptLabel);
      clusters.push({ label: rel.conceptLabel, href: `/concept/${rel.conceptId}` });
    } else if (rel && "organisationId" in rel) {
      tags.push(rel.organisationLabel);
      clusters.push({ label: rel.organisationLabel });
    }
    const traj = ev.provenance?.trajectory;
    if (traj) {
      tags.push(`${traj.from.label} → ${traj.to.label}`);
      clusters.push({ label: traj.from.label, href: `/concept/${traj.from.id}` });
      clusters.push({ label: traj.to.label, href: `/concept/${traj.to.id}` });
    }
  }

  const dedupTags = [...new Set(tags.map((t) => t.trim()).filter(Boolean))].slice(0, 4);
  const sharedThreads: StreetThreadTag[] = dedupTags.map((label) => ({
    key: label.toLowerCase(),
    label: label.toLowerCase(),
  }));

  const links: StreetSlipLink[] = [];
  const seenHref = new Set<string>();
  const addLink = (label: string, href: string, external = false) => {
    if (seenHref.has(href)) return;
    seenHref.add(href);
    links.push({ label, href, external });
  };

  for (const ev of item.evidence) {
    if (ev.provenance?.snapshotId) addLink("captured source", `/snapshot/${ev.provenance.snapshotId}`);
    if (ev.provenance?.encounterId) addLink("encounter", `/encounter/${ev.provenance.encounterId}`);
    if (ev.provenance?.sourceUrl) addLink("original source", ev.provenance.sourceUrl, true);
  }

  const layers = { user: 0, source: 0, extracted: 0, inferred: 0 };
  for (const ev of item.evidence) {
    if (ev.layer === "user") layers.user++;
    else if (ev.layer === "source") layers.source++;
    else if (ev.layer === "inferred") layers.inferred++;
    else layers.extracted++;
  }

  // Plain-English per-slip provenance truth summary
  const provBits: string[] = [];
  if (layers.user > 0) provBits.push("User note");
  if (layers.source > 0 || layers.extracted > 0 || sourceUrl) {
    provBits.push(humanSourceType(domain, item.kind));
  }
  if (layers.inferred > 0) {
    provBits.push(`${layers.inferred} inferred ${layers.inferred === 1 ? "link" : "links"}`);
  }
  const provenanceSummary = provBits.join(" · ") || humanSourceType(domain, item.kind);

  const matchKeys: string[] = [];
  if (layers.user > 0) matchKeys.push("prov:user");
  if (layers.source > 0 || layers.extracted > 0) matchKeys.push("prov:source");
  if (layers.inferred > 0) matchKeys.push("prov:inferred");
  for (const p of people) matchKeys.push(`person:${p.name.toLowerCase()}`);
  for (const c of clusters) matchKeys.push(`cluster:${c.label.toLowerCase()}`);

  return {
    slip: {
      id: item.id,
      kind: item.kind,
      href: `/${item.kind}/${item.id}`,
      metaParts,
      headline,
      excerpt: null,
      reason,
      who,
      whoContext,
      provenanceSummary,
      sharedThreads,
      linkedInTrail: [],
      tags: dedupTags,
      thumbnail: {
        kind: item.kind === "person" ? "person" : "artifact",
        snapshotId,
        domain,
        label: item.kind === "person" ? who : headline,
        seed: `${item.kind}:${item.id}`,
      },
      sourceUrl,
      links: links.slice(0, 3),
      coordinates: slipCoordinates(item.id, index),
      matchKeys: [...new Set(matchKeys)],
      uncertain: item.uncertain,
    },
    layers,
    people,
    clusters,
  };
}

function slipFromPersonHit(hit: SearchHit, index: number): {
  slip: StreetSlip;
  person: { id: string; name: string; href: string };
} {
  const person = { id: hit.person_id, name: hit.name, href: `/person/${hit.person_id}` };
  const matchKeys = [`person:${hit.name.toLowerCase()}`, "prov:source"];
  if (hit.synthesis) matchKeys.push("prov:inferred");

  const cleanRole = hit.headline ? sanitizePostHeading(hit.headline) : null;
  const provBits = ["Saved profile"];
  if (hit.synthesis) provBits.push("1 inferred synthesis");

  return {
    slip: {
      id: hit.person_id,
      kind: "person",
      href: `/person/${hit.person_id}`,
      metaParts: [hit.name.toUpperCase(), "PERSON"],
      headline: cleanRole || hit.name,
      excerpt: hit.synthesis ? truncateEditorial(scrubText(hit.synthesis), 140) : null,
      reason: null,
      who: hit.name,
      whoContext: cleanRole,
      provenanceSummary: provBits.join(" · "),
      sharedThreads: [],
      linkedInTrail: [],
      tags: [],
      thumbnail: {
        kind: "person",
        domain: domainFromUrl(hit.profile_url ?? undefined),
        label: hit.name,
        seed: `person:${hit.person_id}`,
      },
      sourceUrl: hit.profile_url ?? null,
      links: hit.profile_url ? [{ label: "original source", href: hit.profile_url, external: true }] : [],
      coordinates: slipCoordinates(hit.person_id, index),
      matchKeys,
    },
    person,
  };
}

/**
 * Populates per-slip `linkedInTrail` cross-references connecting slips in this result set
 * that share an author/person or concept thread (e.g. "Also by Guido Rosso: Rivian Cluster (03)").
 */
function wireTrailCrossLinks(slips: StreetSlip[]): void {
  for (let i = 0; i < slips.length; i++) {
    const slip = slips[i]!;
    const refs: StreetCrossRef[] = [];
    const seen = new Set<string>([slip.id]);

    const slipWhoKey = slip.who.trim().toLowerCase();
    const slipThreads = new Set(slip.sharedThreads.map((t) => t.key));

    // Pass 1: Same author / person matches first (strongest editorial correspondence)
    if (slipWhoKey && slipWhoKey !== "saved trail") {
      for (let j = 0; j < slips.length; j++) {
        if (i === j) continue;
        const other = slips[j]!;
        if (seen.has(other.id)) continue;
        if (other.who.trim().toLowerCase() === slipWhoKey) {
          seen.add(other.id);
          const idxLabel = String(j + 1).padStart(2, "0");
          refs.push({
            targetSlipId: other.id,
            targetIndex: j,
            label: `Also by ${other.who}: ${truncateEditorial(other.headline, 34)} (${idxLabel})`,
          });
          if (refs.length >= 2) break;
        }
      }
    }

    // Pass 2: Shared concept thread correspondences
    if (refs.length < 2 && slipThreads.size > 0) {
      for (let j = 0; j < slips.length; j++) {
        if (i === j) continue;
        const other = slips[j]!;
        if (seen.has(other.id)) continue;
        const shared = other.sharedThreads.find((t) => slipThreads.has(t.key));
        if (shared) {
          seen.add(other.id);
          const idxLabel = String(j + 1).padStart(2, "0");
          refs.push({
            targetSlipId: other.id,
            targetIndex: j,
            label: `Via ${shared.label}: ${truncateEditorial(other.headline, 32)} (${idxLabel})`,
          });
          if (refs.length >= 2) break;
        }
      }
    }

    slip.linkedInTrail = refs;
  }
}

function buildTrailSynthesis(
  query: string,
  slips: StreetSlip[],
  answerText: string | null,
  patternCopy: string | null,
  clusters: CorrespondenceEntry[],
): string | null {
  if (patternCopy) return truncateEditorial(scrubText(patternCopy), 175);
  if (answerText) {
    const sentences = scrubText(answerText).split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
    if (sentences) return truncateEditorial(sentences, 175);
  }
  if (slips.length === 0) return null;

  const peopleNames = [
    ...new Set(
      slips
        .map((s) => s.who)
        .filter((w) => w && w !== "Saved Trail" && !w.includes(".")),
    ),
  ].slice(0, 3);

  const threadLabels = clusters
    .map((c) => c.label)
    .filter(Boolean)
    .slice(0, 3);

  const qClean = scrubText(query);
  if (threadLabels.length > 0 && peopleNames.length > 0) {
    return truncateEditorial(
      `Your “${qClean}” trail centers on ${threadLabels.join(", ")} across notes and captures involving ${peopleNames.join(", ")}.`,
      210,
    );
  }
  if (peopleNames.length > 0) {
    return truncateEditorial(
      `Your “${qClean}” trail brings together ${slips.length} saved ${slips.length === 1 ? "entry" : "entries"} linked with ${peopleNames.join(", ")}.`,
      175,
    );
  }
  if (threadLabels.length > 0) {
    return truncateEditorial(
      `Your “${qClean}” trail clusters around ${threadLabels.join(", ")} across ${slips.length} saved ${slips.length === 1 ? "entry" : "entries"}.`,
      175,
    );
  }
  return truncateEditorial(
    `${slips.length} saved ${slips.length === 1 ? "memory" : "memories"} resurfaced from your trail of attention for “${qClean}”.`,
    175,
  );
}

export function buildStreetDossier(query: string, blocks: Block[]): StreetDossier {
  const slips: StreetSlip[] = [];
  const seenSlipIds = new Set<string>();
  const timestamps: number[] = [];

  const peopleMap = new Map<string, CorrespondenceEntry>();
  const clusterMap = new Map<string, CorrespondenceEntry>();
  const provSlipIds = {
    user: new Set<string>(),
    source: new Set<string>(),
    inferred: new Set<string>(),
  };
  let userNoteCount = 0;
  let sourceArtifactCount = 0;
  let inferredLinkCount = 0;

  let answer: StreetDossier["answer"] = null;
  let patterns: DiscoveredPattern[] = [];
  let clarificationQuestions: string[] = [];
  let emptyReason: StreetDossier["emptyReason"] = null;
  let emptyMessage: string | null = null;
  let coverage: Coverage | null = null;
  let sharedPatternText: string | null = null;
  const sharedPatternSlipIds = new Set<string>();

  const registerPerson = (p: { id: string; name: string; href: string }, slipId: string) => {
    const key = `person:${p.name.toLowerCase()}`;
    const existing = peopleMap.get(key);
    if (existing) {
      if (!existing.slipIds.includes(slipId)) existing.slipIds.push(slipId);
    } else {
      peopleMap.set(key, { key, label: p.name, href: p.href, slipIds: [slipId] });
    }
  };

  const registerCluster = (c: { label: string; href?: string }, slipId?: string) => {
    const clean = c.label.trim();
    if (!clean) return;
    const key = `cluster:${clean.toLowerCase()}`;
    const existing = clusterMap.get(key);
    if (existing) {
      if (slipId && !existing.slipIds.includes(slipId)) existing.slipIds.push(slipId);
      if (!existing.href && c.href) existing.href = c.href;
    } else {
      clusterMap.set(key, { key, label: clean, href: c.href, slipIds: slipId ? [slipId] : [] });
    }
  };

  const memoryBlock = blocks.find((b): b is MemoryBlock => b.type === "memory");
  if (memoryBlock) {
    if (memoryBlock.state === "clarification") {
      clarificationQuestions = memoryBlock.questions;
    } else if (memoryBlock.state === "unavailable") {
      emptyReason = "unavailable";
      emptyMessage = "Your saved trail is temporarily unavailable. Please try again.";
    } else if (memoryBlock.state === "insufficient_population") {
      emptyReason = "insufficient_population";
      emptyMessage = "There isn’t enough repeated evidence in your saved trail yet to trace a pattern.";
    } else if (memoryBlock.state === "no_match") {
      emptyReason = "no_match";
      emptyMessage = "Nothing in your saved trail matches this yet.";
    }

    if (memoryBlock.patterns?.length) {
      patterns = memoryBlock.patterns;
      sharedPatternText = memoryBlock.patterns[0]?.observationCopy ?? null;
      for (const pat of memoryBlock.patterns) {
        for (const sp of pat.supportingPeople) {
          registerPerson({ id: sp.personId, name: sp.personName, href: `/person/${sp.personId}` }, sp.personId);
          sharedPatternSlipIds.add(sp.personId);
        }
      }
    }

    for (const item of memoryBlock.items) {
      if (seenSlipIds.has(item.id)) continue;
      seenSlipIds.add(item.id);
      const built = slipFromMemoryItem(item, slips.length);
      slips.push(built.slip);
      userNoteCount += built.layers.user;
      sourceArtifactCount += built.layers.source + built.layers.extracted;
      inferredLinkCount += built.layers.inferred;
      if (built.layers.user > 0) provSlipIds.user.add(built.slip.id);
      if (built.layers.source + built.layers.extracted > 0) provSlipIds.source.add(built.slip.id);
      if (built.layers.inferred > 0) provSlipIds.inferred.add(built.slip.id);
      for (const p of built.people) registerPerson(p, built.slip.id);
      for (const c of built.clusters) registerCluster(c, built.slip.id);
      if (item.retrievalReason?.conceptBridge) {
        sharedPatternSlipIds.add(built.slip.id);
      }
    }
  }

  for (const block of blocks) {
    if (block.type === "answer") {
      answer = { text: block.text, sources: block.sources, drawnFrom: block.drawn_from };
      if (!sharedPatternText) {
        const firstSentence = block.text.split(/(?<=[.!?])\s+/)[0]?.trim();
        if (firstSentence) sharedPatternText = truncateEditorial(scrubText(firstSentence), 120);
      }
      for (const src of block.sources) {
        const ts = Date.parse(src.captured_at);
        if (Number.isFinite(ts)) timestamps.push(ts);
        const slipId = src.artifact_id ?? src.person_id;
        registerPerson({ id: src.person_id, name: src.person_name, href: `/person/${src.person_id}` }, slipId);
        sharedPatternSlipIds.add(slipId);

        if (!seenSlipIds.has(slipId)) {
          seenSlipIds.add(slipId);
          const dateLabel = formatEditorialDate(src.captured_at);
          const kind: "artifact" | "person" = src.artifact_id ? "artifact" : "person";
          const metaParts = [
            src.person_name.toUpperCase(),
            kind === "artifact" ? "ARTIFACT" : "PERSON",
            ...(dateLabel ? [dateLabel] : []),
          ];
          const matchKeys = [
            `person:${src.person_name.toLowerCase()}`,
            src.truth_layer === "inferred" ? "prov:inferred" : "prov:source",
          ];
          if (src.truth_layer === "inferred") {
            inferredLinkCount++;
            provSlipIds.inferred.add(slipId);
          } else {
            sourceArtifactCount++;
            provSlipIds.source.add(slipId);
          }
          slips.push({
            id: slipId,
            kind,
            href: src.artifact_id ? `/artifact/${src.artifact_id}` : `/person/${src.person_id}`,
            metaParts,
            headline: sanitizePostHeading(src.snippet, src.person_name),
            excerpt: null,
            reason: null,
            who: src.person_name,
            whoContext: null,
            provenanceSummary:
              src.truth_layer === "inferred" ? "Source artifact · 1 inferred link" : "Source artifact",
            sharedThreads: [],
            linkedInTrail: [],
            tags: [],
            thumbnail: {
              kind,
              label: src.person_name,
              seed: `${kind}:${slipId}`,
            },
            sourceUrl: null,
            links: [],
            coordinates: slipCoordinates(slipId, slips.length),
            matchKeys,
          });
        }
      }
    } else if (block.type === "people") {
      coverage = block.coverage;
      for (const hit of block.items) {
        if (seenSlipIds.has(hit.person_id)) continue;
        seenSlipIds.add(hit.person_id);
        const built = slipFromPersonHit(hit, slips.length);
        slips.push(built.slip);
        registerPerson(built.person, built.slip.id);
        sourceArtifactCount++;
        provSlipIds.source.add(built.slip.id);
        if (hit.synthesis) {
          inferredLinkCount++;
          provSlipIds.inferred.add(built.slip.id);
        }
      }
    } else if (block.type === "margin") {
      for (const m of block.items as MarginItem[]) {
        registerCluster({ label: m.label, href: `/concept/${m.concept_id}` });
      }
    } else if (block.type === "empty" && !emptyReason) {
      emptyReason = block.reason;
      emptyMessage =
        block.reason === "insufficient_data"
          ? "Not enough in your saved trail yet to answer this."
          : block.reason === "parse_error"
            ? "Try asking that a different way."
            : "Nothing in your saved trail matches this yet.";
    }
  }

  // Enrich slips lacking explicit tags with matching dossier margin concepts if mentioned in their text
  const allClusters = [...clusterMap.values()];
  for (const slip of slips) {
    if (slip.sharedThreads.length > 0) continue;
    const haystack = `${slip.headline} ${slip.reason ?? ""} ${slip.whoContext ?? ""}`.toLowerCase();
    for (const c of allClusters) {
      if (haystack.includes(c.label.toLowerCase())) {
        slip.sharedThreads.push({ key: c.label.toLowerCase(), label: c.label.toLowerCase() });
        if (!c.slipIds.includes(slip.id)) c.slipIds.push(slip.id);
        if (slip.sharedThreads.length >= 3) break;
      }
    }
  }

  // Wire cross-trail clickable references between slips in this result set
  wireTrailCrossLinks(slips);

  // Build shared pattern fallback from shared context cluster or query subject.
  if (!sharedPatternText && slips.length > 0) {
    const topCluster = [...clusterMap.values()].sort((a, b) => b.slipIds.length - a.slipIds.length)[0];
    if (topCluster) {
      sharedPatternText = `Connected through ${topCluster.label} across your saved trail.`;
      for (const id of topCluster.slipIds) sharedPatternSlipIds.add(id);
    } else {
      sharedPatternText = `Resurfaced across your saved notes and sources for “${query}”.`;
      for (const s of slips) sharedPatternSlipIds.add(s.id);
    }
  }

  const provParts: { key: string; text: string; slipIds: string[] }[] = [];
  if (userNoteCount > 0) {
    provParts.push({
      key: "prov:user",
      text: `${userNoteCount} ${userNoteCount === 1 ? "user note" : "user notes"}`,
      slipIds: [...provSlipIds.user],
    });
  }
  if (sourceArtifactCount > 0) {
    provParts.push({
      key: "prov:source",
      text: `${sourceArtifactCount} ${sourceArtifactCount === 1 ? "source artifact" : "source artifacts"}`,
      slipIds: [...provSlipIds.source],
    });
  }
  if (inferredLinkCount > 0) {
    provParts.push({
      key: "prov:inferred",
      text: `${inferredLinkCount} ${inferredLinkCount === 1 ? "inferred link" : "inferred links"}`,
      slipIds: [...provSlipIds.inferred],
    });
  }

  const peopleCount = slips.filter((s) => s.kind === "person").length;
  const artifactsCount = slips.length - peopleCount;
  const discoveryCount = slips.length || patterns.length;
  const dateSpan = formatDateSpan(timestamps);
  const compactSpan = formatCompactDateSpan(timestamps);
  const railNoun = discoveryCount === 1 ? "DISCOVERY" : "DISCOVERIES";
  const railMeta = compactSpan ? `${discoveryCount} ${railNoun} · ${compactSpan}` : `${discoveryCount} ${railNoun}`;

  const trailSynthesis = buildTrailSynthesis(
    query,
    slips,
    answer?.text ?? null,
    patterns[0]?.observationCopy ?? null,
    allClusters,
  );

  return {
    query,
    discoveryCount,
    counts: {
      all: slips.length,
      people: peopleCount,
      artifacts: artifactsCount,
    },
    railMeta,
    summaryLine: formatDiscoverySummary(discoveryCount, dateSpan),
    trailSynthesis,
    slips,
    correspondences: {
      sharedPattern: sharedPatternText
        ? {
            text: sharedPatternText,
            slipIds: sharedPatternSlipIds.size ? [...sharedPatternSlipIds] : slips.map((s) => s.id),
          }
        : null,
      linkedPeople: [...peopleMap.values()].slice(0, 6),
      contextCluster: [...clusterMap.values()].slice(0, 6),
      defaultCoordinates: slips[0]?.coordinates ?? `48°51'24"N 2°21'05"E`,
      provenance: {
        summary: provParts.map((p) => p.text).join(" · ") || "Stored trail evidence",
        parts: provParts,
      },
    },
    answer,
    patterns,
    clarificationQuestions,
    emptyReason: discoveryCount > 0 ? null : emptyReason,
    emptyMessage: discoveryCount > 0 ? null : emptyMessage,
    coverage,
  };
}
