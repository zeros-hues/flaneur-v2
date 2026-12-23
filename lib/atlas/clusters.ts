// Pure, deterministic object-first Quartier clustering for Page 03: Atlas (FL-03).
// Never builds a force-directed hairball: groups stamped People & Artifacts into 1–9
// cartographically anchored Quartiers with explicit shared-concept/shared-person bridges.

export interface AtlasPersonInput {
  id: string;
  name: string;
  headline: string | null;
  location: string | null;
  domain: string | null;
  organisation: string | null;
  specimenSnapshotId: string | null;
  photoUrl: string | null;
  concepts: string[];
  synthesisThemes: string[];
  savedAt: string | null;
}

export interface AtlasArtifactInput {
  id: string;
  title: string;
  authorName: string | null;
  personId: string | null;
  sourceUrl: string;
  specimenSnapshotId: string | null;
  concepts: string[];
  savedAt: string | null;
}

export interface AtlasObjectEntry {
  id: string;
  kind: "person" | "artifact";
  href: string;
  label: string;
  subtitle: string | null;
  savedLabel: string;
  thumbnailSrc: string | null;
  domain: string | null;
  tags: string[];
  personId?: string | null;
}

export interface AtlasQuartier {
  id: string;
  code: string;
  name: string;
  coordinate: string;
  /** Deterministic normalized cartographic anchor in [0..100] x [0..100] sheet space. */
  xPct: number;
  yPct: number;
  peopleCount: number;
  artifactCount: number;
  items: AtlasObjectEntry[];
  themes: string[];
  connectedQuartierIds: string[];
}

export interface AtlasBridge {
  fromId: string;
  toId: string;
  weight: number;
  sharedLabels: string[];
}

export interface AtlasModel {
  quartiers: AtlasQuartier[];
  bridges: AtlasBridge[];
  totals: {
    quartiers: number;
    people: number;
    artifacts: number;
    dormantPeople: number;
    dormantArtifacts: number;
  };
}

const MONTHS_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;

// Hand-balanced Paris cartographic anchor points across the 100x100 engraved sheet
// (spaced generously around Île de la Cité, Le Marais, Palais-Royal, Rivoli, Saint-Germain, Bastille).
const PARIS_ANCHORS: ReadonlyArray<{ xPct: number; yPct: number; coord: string }> = [
  { xPct: 26, yPct: 24, coord: `48°51'44"N 2°20'18"E` },
  { xPct: 68, yPct: 22, coord: `48°51'39"N 2°21'38"E` },
  { xPct: 48, yPct: 47, coord: `48°51'24"N 2°21'05"E` },
  { xPct: 20, yPct: 62, coord: `48°51'12"N 2°20'06"E` },
  { xPct: 76, yPct: 54, coord: `48°51'18"N 2°21'54"E` },
  { xPct: 38, yPct: 78, coord: `48°50'58"N 2°20'46"E` },
  { xPct: 64, yPct: 80, coord: `48°50'55"N 2°21'32"E` },
  { xPct: 82, yPct: 32, coord: `48°51'34"N 2°22'04"E` },
  { xPct: 16, yPct: 40, coord: `48°51'30"N 2°19'52"E` },
];

export function sanitizeAtlasText(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/^\(\d+\)\s+/, "")
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatAtlasDate(raw: string | null | undefined): string {
  if (!raw) return "ARCHIVED";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "ARCHIVED";
  return `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function titleCaseCluster(raw: string): string {
  const cleaned = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Field Notes";
  return cleaned
    .split(" ")
    .map((word) => {
      if (word.length <= 3 && /^[a-z0-9]+$/i.test(word) && /^(ai|3d|ui|ux|ml|vr|ar|xr)$/i.test(word)) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function extractDomainHost(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function normalizeTagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, " ");
}

function safePortraitUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Builds a calm, deterministic object-first Atlas of Quartiers from stamped People & Artifacts.
 * Dormant counts are carried strictly as a quiet substratum footnote — never placed on the map.
 */
export function buildAtlasModel(input: {
  people: AtlasPersonInput[];
  artifacts: AtlasArtifactInput[];
  dormantPeopleCount?: number;
  dormantArtifactCount?: number;
  maxQuartiers?: number;
}): AtlasModel {
  const maxQuartiers = Math.max(1, Math.min(input.maxQuartiers ?? PARIS_ANCHORS.length, PARIS_ANCHORS.length));

  const entries: Array<{ entry: AtlasObjectEntry; candidateClusters: string[]; personRefIds: string[] }> = [];

  for (const person of input.people) {
    const label = sanitizeAtlasText(person.name) || "Unnamed Person";
    const headline = sanitizeAtlasText(person.headline) || null;
    const org = sanitizeAtlasText(person.organisation) || null;
    const subtitle = headline ?? org ?? (sanitizeAtlasText(person.location) || null);
    const rawTags = [...person.concepts, ...person.synthesisThemes]
      .map((t) => sanitizeAtlasText(t))
      .filter(Boolean);
    const uniqueTags = [...new Set(rawTags.map((t) => titleCaseCluster(t)))];
    const domainTag = person.domain ? titleCaseCluster(person.domain) : null;

    const candidateClusters = [
      ...uniqueTags,
      ...(domainTag ? [domainTag] : []),
      ...(org ? [org] : []),
    ];

    entries.push({
      entry: {
        id: person.id,
        kind: "person",
        href: `/person/${person.id}`,
        label,
        subtitle,
        savedLabel: formatAtlasDate(person.savedAt),
        thumbnailSrc: person.specimenSnapshotId
          ? `/api/specimen/${encodeURIComponent(person.specimenSnapshotId)}`
          : safePortraitUrl(person.photoUrl),
        domain: null,
        tags: uniqueTags.slice(0, 5),
        personId: person.id,
      },
      candidateClusters,
      personRefIds: [person.id],
    });
  }

  for (const artifact of input.artifacts) {
    const label = sanitizeAtlasText(artifact.title).slice(0, 120) || extractDomainHost(artifact.sourceUrl) || "Saved Artifact";
    const authorName = sanitizeAtlasText(artifact.authorName) || null;
    const domain = extractDomainHost(artifact.sourceUrl);
    const subtitle = authorName ?? domain;
    const uniqueTags = [...new Set(artifact.concepts.map((c) => titleCaseCluster(sanitizeAtlasText(c))).filter(Boolean))];

    entries.push({
      entry: {
        id: artifact.id,
        kind: "artifact",
        href: `/artifact/${artifact.id}`,
        label,
        subtitle,
        savedLabel: formatAtlasDate(artifact.savedAt),
        thumbnailSrc: artifact.specimenSnapshotId
          ? `/api/specimen/${encodeURIComponent(artifact.specimenSnapshotId)}`
          : null,
        domain,
        tags: uniqueTags.slice(0, 5),
        personId: artifact.personId,
      },
      candidateClusters: uniqueTags,
      personRefIds: artifact.personId ? [artifact.personId] : [],
    });
  }

  if (entries.length === 0) {
    return {
      quartiers: [],
      bridges: [],
      totals: {
        quartiers: 0,
        people: 0,
        artifacts: 0,
        dormantPeople: input.dormantPeopleCount ?? 0,
        dormantArtifacts: input.dormantArtifactCount ?? 0,
      },
    };
  }

  // Count frequency of each candidate cluster label across all stamped objects
  const clusterFreq = new Map<string, { display: string; count: number }>();
  for (const row of entries) {
    const seenForItem = new Set<string>();
    for (const label of row.candidateClusters) {
      const key = normalizeTagKey(label);
      if (!key || seenForItem.has(key)) continue;
      seenForItem.add(key);
      const existing = clusterFreq.get(key);
      if (existing) {
        existing.count++;
      } else {
        clusterFreq.set(key, { display: label, count: 1 });
      }
    }
  }

  // Pick top cluster seeds deterministically by frequency desc, then alphabetical
  const rankedClusterKeys = [...clusterFreq.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].display.localeCompare(b[1].display))
    .slice(0, maxQuartiers - 1)
    .map(([key]) => key);
  const allowedKeys = new Set(rankedClusterKeys);

  // Assign each object to its highest-frequency allowed cluster (else "Field Notes & Captures")
  const buckets = new Map<string, { name: string; rows: typeof entries }>();
  const FALLBACK_KEY = "__field_notes__";

  for (const row of entries) {
    let chosenKey = FALLBACK_KEY;
    let bestCount = -1;
    for (const label of row.candidateClusters) {
      const key = normalizeTagKey(label);
      if (!allowedKeys.has(key)) continue;
      const count = clusterFreq.get(key)?.count ?? 0;
      if (count > bestCount || (count === bestCount && key < chosenKey)) {
        bestCount = count;
        chosenKey = key;
      }
    }
    const name = chosenKey === FALLBACK_KEY ? "Field Notes & Captures" : clusterFreq.get(chosenKey)!.display;
    const bucket = buckets.get(chosenKey);
    if (bucket) {
      bucket.rows.push(row);
    } else {
      buckets.set(chosenKey, { name, rows: [row] });
    }
  }

  // Sort buckets by item count desc (keep fallback last unless it's the only cluster)
  const orderedBuckets = [...buckets.entries()]
    .sort((a, b) => {
      if (a[0] === FALLBACK_KEY && b[0] !== FALLBACK_KEY) return 1;
      if (b[0] === FALLBACK_KEY && a[0] !== FALLBACK_KEY) return -1;
      return b[1].rows.length - a[1].rows.length || a[1].name.localeCompare(b[1].name);
    })
    .slice(0, maxQuartiers);

  const quartiers: AtlasQuartier[] = orderedBuckets.map(([key, bucket], idx) => {
    const anchor = PARIS_ANCHORS[idx] ?? PARIS_ANCHORS[PARIS_ANCHORS.length - 1]!;
    const code = `Q-${String(idx + 1).padStart(2, "0")}`;
    const sortedItems = [...bucket.rows]
      .map((r) => r.entry)
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "person" ? -1 : 1;
        return a.label.localeCompare(b.label);
      });

    const themeFreq = new Map<string, number>();
    for (const item of sortedItems) {
      for (const tag of item.tags) {
        themeFreq.set(tag, (themeFreq.get(tag) ?? 0) + 1);
      }
    }
    const themes = [...themeFreq.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([t]) => t)
      .slice(0, 6);

    return {
      id: key === FALLBACK_KEY ? "quartier-field-notes" : `quartier-${idx + 1}`,
      code,
      name: bucket.name,
      coordinate: anchor.coord,
      xPct: anchor.xPct,
      yPct: anchor.yPct,
      peopleCount: sortedItems.filter((i) => i.kind === "person").length,
      artifactCount: sortedItems.filter((i) => i.kind === "artifact").length,
      items: sortedItems,
      themes,
      connectedQuartierIds: [],
    };
  });

  // Compute cross-Quartier bridges via shared themes or shared personId
  const bridges: AtlasBridge[] = [];
  for (let i = 0; i < quartiers.length; i++) {
    const qi = quartiers[i]!;
    const qiTags = new Set(qi.items.flatMap((it) => it.tags.map(normalizeTagKey)));
    const qiPeople = new Set(qi.items.map((it) => it.personId).filter(Boolean) as string[]);

    for (let j = i + 1; j < quartiers.length; j++) {
      const qj = quartiers[j]!;
      const sharedLabels: string[] = [];

      for (const item of qj.items) {
        for (const tag of item.tags) {
          if (qiTags.has(normalizeTagKey(tag)) && !sharedLabels.includes(tag)) {
            sharedLabels.push(tag);
          }
        }
        if (item.personId && qiPeople.has(item.personId) && !sharedLabels.includes("shared trail")) {
          sharedLabels.push("shared trail");
        }
      }

      if (sharedLabels.length > 0) {
        bridges.push({
          fromId: qi.id,
          toId: qj.id,
          weight: sharedLabels.length,
          sharedLabels: sharedLabels.slice(0, 3),
        });
        qi.connectedQuartierIds.push(qj.id);
        qj.connectedQuartierIds.push(qi.id);
      }
    }
  }

  return {
    quartiers,
    bridges: bridges.sort((a, b) => b.weight - a.weight).slice(0, 14),
    totals: {
      quartiers: quartiers.length,
      people: input.people.length,
      artifacts: input.artifacts.length,
      dormantPeople: input.dormantPeopleCount ?? 0,
      dormantArtifacts: input.dormantArtifactCount ?? 0,
    },
  };
}
