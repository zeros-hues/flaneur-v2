// Pure Person Dossier (Field Dossier — Luminous Edition) view-model.
// Scrubs scraped LinkedIn noise and raw ISO timestamps while keeping all Four Truth Layers strictly distinct.

import type { PersonProfileSynthesis } from "@/lib/processing/synthesis-prompts";

export interface PersonViewModelInput {
  id: string;
  name: string;
  headline: string | null;
  about?: string | null;
  location?: string | null;
  photoUrl?: string | null;
  profileUrl: string | null;
  firstCapturedAt?: Date | string | null;
  archivedAt: Date | string | null;
  attentionTier: "stamped" | "dormant";
  promotedAt?: Date | string | null;
  specimenSnapshotId?: string | null;
  holisticSynthesis?: {
    id: string;
    recordedAt: string;
    bodyText: string;
    data: PersonProfileSynthesis;
  } | null;
  roles: Array<{
    id: string;
    title: string;
    company: string | null;
    isCurrent: boolean;
  }>;
  notes: Array<{ id: string; body: string }>;
  authoredNotes: Array<{ id: string; body: string }>;
}

export interface PersonBroadsheetModel {
  id: string;
  displayName: string;
  subtitle: string | null;
  location: string | null;
  aboutParagraphs: string[];
  eyebrow: string;
  attentionTier: "stamped" | "dormant";
  archived: boolean;
  slipNumber: string;
  savedDateUpper: string;
  savedDateShort: string;
  promotedDateUpper: string | null;
  portraitSrc: string | null;
  portraitCaption: string;
  billetMetaLine: string;
  primaryNotePreview: string | null;
  holisticSynthesis: {
    id: string;
    updatedLabel: string;
    whoTheyAre: string;
    trajectoryArcs: Array<{ arc: string; rationale: string }>;
    capabilityClusters: Array<{ cluster: string; posture: string; evidence: string }>;
    distinctiveEdge: string;
    recurringThemes: string[];
  } | null;
}

const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

export function sanitizePersonCopy(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/^\(\d+\)\s+/, "")
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function toValidDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatHumanDateUpper(value: Date | string | null | undefined): string {
  const date = toValidDate(value);
  if (!date) return "ARCHIVED RECORD";
  return `${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function formatHumanDateShort(value: Date | string | null | undefined): string {
  const date = toValidDate(value);
  if (!date) return "ARCHIVE";
  return `${MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function deriveSlipNumber(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  const num = String((hash % 989) + 10).padStart(3, "0");
  const suffix = String.fromCharCode(65 + (hash % 26));
  return `№ ${num}-${suffix}`;
}

function safePortraitUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function buildPersonViewModel(input: PersonViewModelInput): PersonBroadsheetModel {
  const displayName = sanitizePersonCopy(input.name) || "Unnamed Person";
  const cleanedHeadline = sanitizePersonCopy(input.headline) || null;
  const currentRole = input.roles.find((r) => r.isCurrent) ?? input.roles[0] ?? null;
  const fallbackRoleLine = currentRole
    ? [sanitizePersonCopy(currentRole.title), sanitizePersonCopy(currentRole.company)].filter(Boolean).join(" · ")
    : null;
  const subtitle = cleanedHeadline ?? (fallbackRoleLine || null);
  const location = sanitizePersonCopy(input.location) || null;

  const aboutParagraphs = (input.about ?? "")
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const savedDateUpper = formatHumanDateUpper(input.firstCapturedAt);
  const savedDateShort = formatHumanDateShort(input.firstCapturedAt);
  const promotedDateUpper = input.promotedAt ? formatHumanDateUpper(input.promotedAt) : null;

  const portraitSrc = input.specimenSnapshotId
    ? `/api/specimen/${encodeURIComponent(input.specimenSnapshotId)}`
    : safePortraitUrl(input.photoUrl);

  const eyebrow =
    input.attentionTier === "dormant"
      ? "DORMANT CONNECTION · BACKGROUND ARCHIVE"
      : "SAVED PERSON · FIELD DOSSIER";

  const portraitCaption = [
    "PERSON",
    `SAVED ${savedDateUpper}`,
    location ? location.toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const billetMetaLine = [
    input.profileUrl?.toLowerCase().includes("linkedin.com") ? "LINKEDIN" : "PERSON",
    location ? location.toUpperCase() : input.attentionTier === "dormant" ? "DORMANT" : "STAMPED",
    savedDateShort,
  ]
    .filter(Boolean)
    .join(" · ");

  const primaryNotePreview =
    input.authoredNotes[0]?.body.trim() || input.notes[0]?.body.trim() || null;

  const holisticSynthesis = input.holisticSynthesis
    ? {
        id: input.holisticSynthesis.id,
        updatedLabel: formatHumanDateUpper(input.holisticSynthesis.recordedAt),
        whoTheyAre: input.holisticSynthesis.data.who_they_are,
        trajectoryArcs: input.holisticSynthesis.data.trajectory_arcs,
        capabilityClusters: input.holisticSynthesis.data.capability_clusters,
        distinctiveEdge: input.holisticSynthesis.data.distinctive_edge,
        recurringThemes: input.holisticSynthesis.data.recurring_themes,
      }
    : null;

  return {
    id: input.id,
    displayName,
    subtitle,
    location,
    aboutParagraphs,
    eyebrow,
    attentionTier: input.attentionTier,
    archived: input.archivedAt !== null,
    slipNumber: deriveSlipNumber(input.id),
    savedDateUpper,
    savedDateShort,
    promotedDateUpper,
    portraitSrc,
    portraitCaption,
    billetMetaLine,
    primaryNotePreview,
    holisticSynthesis,
  };
}
