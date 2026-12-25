// Default-OFF Opt-In Ambient Enrichment settings, route guards, and local 24h cooldown store.

import { findActiveProfileTopcard, isElementVisible } from "./dom-visibility";

export const AMBIENT_STORAGE_KEY = "flaneur_ambient_enrichment_v1";
export const LOCAL_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_COOLDOWN_ENTRIES = 600;
const MAX_RECENT_LOG = 5;

export interface AmbientRecentEntry {
  slug: string;
  name: string;
  url: string;
  at: string;
}

export interface AmbientSettingsState {
  enabled: boolean;
  cooldowns: Record<string, number>;
  recent: AmbientRecentEntry[];
}

export const DEFAULT_AMBIENT_STATE: AmbientSettingsState = {
  enabled: false,
  cooldowns: {},
  recent: [],
};

const CANONICAL_OVERVIEW_RE = /^\/in\/([^/?#]+)\/?$/i;

/**
 * Extracts the normalized LinkedIn profile slug ONLY on the canonical profile overview route
 * (`/in/<slug>/`). Rejects sub-routes like `/recent-activity/`, `/details/experience/`, or `/overlay/`.
 */
export function extractCanonicalProfileSlug(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    const match = CANONICAL_OVERVIEW_RE.exec(parsed.pathname);
    if (!match?.[1]) return null;
    return decodeURIComponent(match[1]).trim().toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the active Topcard displays LinkedIn's self-edit controls (meaning the user
 * is viewing their own profile rather than a connection).
 */
export function isSelfProfileDom(root: Document | Element): boolean {
  const scope = findActiveProfileTopcard(root) ?? root;
  const selfSelectors = [
    'button[aria-label*="Edit intro" i]',
    'a[aria-label*="Edit intro" i]',
    'button[aria-label*="Add profile section" i]',
    'button[aria-label*="Edit profile background" i]',
  ];
  for (const sel of selfSelectors) {
    const el = scope.querySelector(sel);
    if (el && isElementVisible(el)) return true;
  }
  return false;
}

export function hasActiveLocalCooldown(
  state: AmbientSettingsState,
  slug: string,
  nowMs = Date.now(),
): boolean {
  const until = state.cooldowns[slug];
  return typeof until === "number" && until > nowMs;
}

export async function readAmbientState(): Promise<AmbientSettingsState> {
  try {
    const raw = await chrome.storage.local.get(AMBIENT_STORAGE_KEY);
    const stored = raw[AMBIENT_STORAGE_KEY] as Partial<AmbientSettingsState> | undefined;
    if (!stored || typeof stored !== "object") return { ...DEFAULT_AMBIENT_STATE };
    return {
      enabled: stored.enabled === true,
      cooldowns: stored.cooldowns && typeof stored.cooldowns === "object" ? { ...stored.cooldowns } : {},
      recent: Array.isArray(stored.recent) ? stored.recent.slice(0, MAX_RECENT_LOG) : [],
    };
  } catch {
    return { ...DEFAULT_AMBIENT_STATE };
  }
}

async function writeAmbientState(next: AmbientSettingsState): Promise<void> {
  try {
    // Prune expired cooldown entries to keep chrome.storage.local compact
    const nowMs = Date.now();
    const activeEntries = Object.entries(next.cooldowns)
      .filter(([, until]) => typeof until === "number" && until > nowMs)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_COOLDOWN_ENTRIES);
    await chrome.storage.local.set({
      [AMBIENT_STORAGE_KEY]: {
        enabled: next.enabled,
        cooldowns: Object.fromEntries(activeEntries),
        recent: next.recent.slice(0, MAX_RECENT_LOG),
      },
    });
  } catch {
    // Ignore storage errors silently so browsing is never interrupted
  }
}

export async function setAmbientEnabled(enabled: boolean): Promise<AmbientSettingsState> {
  const current = await readAmbientState();
  const next: AmbientSettingsState = { ...current, enabled };
  await writeAmbientState(next);
  return next;
}

export async function recordAmbientCooldown(
  slug: string,
  enrichedEntry?: { name: string; url: string },
  nowMs = Date.now(),
): Promise<void> {
  const current = await readAmbientState();
  const nextCooldowns = { ...current.cooldowns, [slug]: nowMs + LOCAL_COOLDOWN_MS };
  let nextRecent = current.recent;
  if (enrichedEntry) {
    const filtered = current.recent.filter((item) => item.slug !== slug);
    nextRecent = [
      {
        slug,
        name: enrichedEntry.name,
        url: enrichedEntry.url,
        at: new Date(nowMs).toISOString(),
      },
      ...filtered,
    ].slice(0, MAX_RECENT_LOG);
  }
  await writeAmbientState({
    ...current,
    cooldowns: nextCooldowns,
    recent: nextRecent,
  });
}

export async function clearAmbientLog(): Promise<AmbientSettingsState> {
  const current = await readAmbientState();
  const next: AmbientSettingsState = { ...current, recent: [] };
  await writeAmbientState(next);
  return next;
}
