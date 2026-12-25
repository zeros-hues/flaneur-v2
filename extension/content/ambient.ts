// Opt-In Ambient Profile Enrichment observer for LinkedIn.
// Default-OFF: silently enriches ONLY people already present in Flaneur when the user naturally
// visits their canonical `/in/<slug>/` profile for >= 2.5 seconds.
// Zero automated navigation, zero Le Billet popup, zero tier promotion, zero synthetic encounters.

import {
  extractCanonicalProfileSlug,
  hasActiveLocalCooldown,
  isSelfProfileDom,
  readAmbientState,
  recordAmbientCooldown,
} from "../lib/ambient-settings";
import { findActiveProfileRoot, findActiveProfileTopcard } from "../lib/dom-visibility";
import { acquireAndCompressMedia, embedSpecimenInHtml, extractProfilePhotoSrc } from "../lib/media-extract";
import type { AmbientCheckResponse, AmbientEnrichResponse } from "../lib/messages";
import { serialise } from "../lib/serialise";
import { profileSubject } from "../lib/ui/identity";
import { isOverlayOpen } from "../lib/ui/overlay";
import { pulseAmbientEnriched } from "../lib/ui/trigger";
import { extensionVersion } from "./deliver";

const ROUTE_POLL_MS = 1_000;
const DWELL_MS = 2_500;
const SCROLL_FOLLOWUP_DEBOUNCE_MS = 3_000;
const SCROLL_FOLLOWUP_THRESHOLD_PX = 600;

function titleMatchesSubject(subjectName: string): boolean {
  const cleanTitle = (document.title ?? "")
    .replace(/^\(\d+\+?\)\s*/, "")
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .trim()
    .toLowerCase();
  if (!cleanTitle || cleanTitle === "linkedin") return false;
  const cleanSubject = subjectName.trim().toLowerCase();
  if (!cleanSubject) return false;
  return cleanTitle.includes(cleanSubject) || cleanSubject.includes(cleanTitle.split(/\s+[-–—]\s+/)[0] ?? "");
}

export function initAmbientEnrichment(): void {
  let activeSlug: string | null = null;
  let lastEnrichedName: string | null = null;
  let dwellTimer: number | null = null;
  let scrollTimer: number | null = null;
  let scrollFollowUpArmedForSlug: string | null = null;
  let inFlightSlug: string | null = null;

  const clearTimers = () => {
    if (dwellTimer !== null) {
      window.clearTimeout(dwellTimer);
      dwellTimer = null;
    }
    if (scrollTimer !== null) {
      window.clearTimeout(scrollTimer);
      scrollTimer = null;
    }
  };

  async function runEnrichmentPass(slug: string, isScrollFollowUp: boolean): Promise<void> {
    if (inFlightSlug === slug) return;
    if (document.hidden || isOverlayOpen()) return;
    if (extractCanonicalProfileSlug(location.href) !== slug) return;

    const state = await readAmbientState();
    if (!state.enabled) return;
    if (!isScrollFollowUp && hasActiveLocalCooldown(state, slug)) return;

    if (isSelfProfileDom(document)) return;

    const topcard = findActiveProfileTopcard(document);
    const subject = profileSubject(document);
    if (!topcard || !subject?.name) return;

    // Guard against LinkedIn SPA stale DOM races: require Topcard heading to match current document.title
    if (!titleMatchesSubject(subject.name)) return;
    if (!isScrollFollowUp && lastEnrichedName && subject.name === lastEnrichedName) {
      // Extra guard if SPA hasn't swapped DOM yet between two visits
      if (!document.title.toLowerCase().includes(subject.name.toLowerCase())) return;
    }

    const profileUrl = `https://www.linkedin.com/in/${encodeURIComponent(slug)}/`;
    inFlightSlug = slug;

    try {
      const checkRes = (await chrome.runtime.sendMessage({
        kind: "ambient-check",
        profileUrl,
        allowScrollFollowUp: isScrollFollowUp,
      })) as AmbientCheckResponse | undefined;

      // Abort if the user navigated away, hid the tab, or opened Le Billet during the check
      if (
        !checkRes?.ok ||
        !checkRes.eligible ||
        document.hidden ||
        isOverlayOpen() ||
        extractCanonicalProfileSlug(location.href) !== slug
      ) {
        if (checkRes?.ok && checkRes.eligible === false && !isScrollFollowUp) {
          await recordAmbientCooldown(slug);
        }
        return;
      }

      const root = findActiveProfileRoot(document);
      if (!root) return;

      const mediaSrc = extractProfilePhotoSrc(document, subject.name);
      const specimen = mediaSrc ? await acquireAndCompressMedia(mediaSrc, "person") : null;

      if (document.hidden || isOverlayOpen() || extractCanonicalProfileSlug(location.href) !== slug) {
        return;
      }

      const html = embedSpecimenInHtml(serialise(root), specimen, subject.name);
      const enrichRes = (await chrome.runtime.sendMessage({
        kind: "ambient-enrich",
        profileUrl,
        html,
        extensionVersion: extensionVersion(),
        clientCapturedAt: new Date().toISOString(),
        isScrollFollowUp,
      })) as AmbientEnrichResponse | undefined;

      if (enrichRes?.ok && enrichRes.status === "enriched") {
        lastEnrichedName = subject.name;
        await recordAmbientCooldown(slug, { name: subject.name, url: profileUrl });
        pulseAmbientEnriched();

        // If the first pass only captured the top fold, arm ONE follow-up pass if the user scrolls deeper
        const sectionCount = enrichRes.sectionsCovered?.length ?? 0;
        if (!isScrollFollowUp && sectionCount < 2) {
          scrollFollowUpArmedForSlug = slug;
        } else {
          scrollFollowUpArmedForSlug = null;
        }
      } else if (!isScrollFollowUp) {
        await recordAmbientCooldown(slug);
      }
    } catch {
      // Silent no-op: ambient enrichment must never disrupt normal LinkedIn browsing
    } finally {
      if (inFlightSlug === slug) inFlightSlug = null;
    }
  }

  const scheduleForCurrentRoute = () => {
    const slug = extractCanonicalProfileSlug(location.href);
    if (slug === activeSlug) return;

    clearTimers();
    activeSlug = slug;
    scrollFollowUpArmedForSlug = null;

    if (!slug) return;
    dwellTimer = window.setTimeout(() => {
      dwellTimer = null;
      void runEnrichmentPass(slug, false);
    }, DWELL_MS);
  };

  const onScroll = () => {
    if (!scrollFollowUpArmedForSlug || scrollFollowUpArmedForSlug !== activeSlug) return;
    if (window.scrollY < SCROLL_FOLLOWUP_THRESHOLD_PX) return;
    const targetSlug = scrollFollowUpArmedForSlug;
    if (scrollTimer !== null) window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => {
      scrollTimer = null;
      scrollFollowUpArmedForSlug = null;
      void runEnrichmentPass(targetSlug, true);
    }, SCROLL_FOLLOWUP_DEBOUNCE_MS);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      clearTimers();
    } else if (activeSlug && !inFlightSlug) {
      const slug = activeSlug;
      dwellTimer = window.setTimeout(() => {
        dwellTimer = null;
        void runEnrichmentPass(slug, false);
      }, DWELL_MS);
    }
  };

  scheduleForCurrentRoute();
  window.setInterval(scheduleForCurrentRoute, ROUTE_POLL_MS);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
}
