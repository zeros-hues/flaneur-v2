// Visibility-aware LinkedIn SPA DOM locators.
// LinkedIn's SPA frequently retains hidden/cached Topcard and <main> trees from previously visited
// profiles earlier in DOM order. Always filter for the currently visible, active profile container.

function cleanTitleName(raw: string): string {
  return raw
    .replace(/^\(\d+\+?\)\s*/, "")
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function hasLayoutEngine(): boolean {
  return typeof window !== "undefined" && typeof window.getComputedStyle === "function";
}

/**
 * Returns true when an element and all of its ancestors are actually rendered/visible
 * (not inside a hidden SPA route cache, `[hidden]`, `[aria-hidden="true"]`, or `display:none`).
 */
export function isElementVisible(el: Element | null | undefined): boolean {
  if (!el) return false;
  if ("isConnected" in el && el.isConnected === false) return false;

  let cur: Element | null = el;
  while (cur && cur.nodeType === 1) {
    if (cur.hasAttribute("hidden")) return false;
    if (cur.getAttribute("aria-hidden") === "true") return false;
    const inlineStyle = (cur.getAttribute("style") ?? "").toLowerCase();
    if (/display\s*:\s*none|visibility\s*:\s*hidden/.test(inlineStyle)) return false;

    if (hasLayoutEngine()) {
      const style = window.getComputedStyle(cur);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
        return false;
      }
    }
    cur = cur.parentElement;
  }

  if (hasLayoutEngine() && typeof el.getBoundingClientRect === "function") {
    const rect = el.getBoundingClientRect();
    // In real browsers, a detached/hidden SPA route container collapses to 0x0.
    // (In linkedom tests where getComputedStyle is absent, we skip rect gating.)
    if (rect.width === 0 && rect.height === 0) return false;
  }

  return true;
}

function expectedNameFromDocumentTitle(doc: Document): string {
  const title = cleanTitleName(doc.title ?? "");
  if (!title || title === "linkedin" || title === "feed") return "";
  // e.g. "alexandre klobb" or "alexandre klobb - co founder"
  return (title.split(/\s+[-–—]\s+/)[0] ?? title).trim();
}

function headingMatchesTitle(el: Element, titleName: string): boolean {
  if (!titleName) return false;
  const headings = Array.from(el.querySelectorAll("h1, h2"));
  for (const h of headings) {
    const t = cleanTitleName(h.textContent ?? "");
    if (!t) continue;
    if (t === titleName || t.includes(titleName) || titleName.includes(t)) return true;
  }
  return false;
}

/**
 * Locates the currently visible LinkedIn profile Topcard, ignoring stale hidden SPA route caches
 * and right-rail recommendation sidebars.
 */
export function findActiveProfileTopcard(root: Document | Element = document): Element | null {
  const doc = "title" in root ? (root as Document) : root.ownerDocument ?? document;
  const titleName = expectedNameFromDocumentTitle(doc);

  const primaryCandidates = Array.from(
    root.querySelectorAll('[componentkey$="Topcard"], [id$="Topcard"], .pv-top-card'),
  );
  const visiblePrimary = primaryCandidates.filter((el) => isElementVisible(el));

  if (visiblePrimary.length > 0) {
    // Score visible Topcards: strongly prefer the one whose heading matches document.title
    let best = visiblePrimary[0]!;
    let bestScore = -Infinity;
    for (let i = 0; i < visiblePrimary.length; i++) {
      const el = visiblePrimary[i]!;
      let score = i; // LinkedIn appends newer SPA views later in DOM order
      if (headingMatchesTitle(el, titleName)) score += 100;
      if (el.closest("main")) score += 20;
      if (hasLayoutEngine() && typeof el.getBoundingClientRect === "function") {
        const rect = el.getBoundingClientRect();
        if (rect.width >= 320) score += 15;
        if (rect.top >= -300 && rect.top <= 700) score += 10;
      }
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  // Fallback: locate the visible profile section containing the primary <h1> inside <main>
  const mains = Array.from(root.querySelectorAll("main#workspace, main")).filter((el) =>
    isElementVisible(el),
  );
  const activeMain =
    mains.find((m) => headingMatchesTitle(m, titleName)) ?? mains[mains.length - 1] ?? null;

  if (activeMain) {
    const h1 = Array.from(activeMain.querySelectorAll("h1")).find((h) => isElementVisible(h));
    if (h1) {
      const section = h1.closest("section");
      if (section && isElementVisible(section)) return section;
    }
    return activeMain;
  }

  return null;
}

/** Locates the currently visible profile <main> root for HTML capture serialization. */
export function findActiveProfileRoot(doc: Document = document): Element | null {
  const topcard = findActiveProfileTopcard(doc);
  if (topcard) {
    const primarySection = topcard.closest('main#workspace section[aria-label="Primary content"]');
    if (primarySection && isElementVisible(primarySection)) return primarySection;
    const main = topcard.closest("main#workspace") ?? topcard.closest("main");
    if (main && isElementVisible(main)) return main;
  }

  const candidates = [
    ...Array.from(doc.querySelectorAll('main#workspace section[aria-label="Primary content"]')),
    ...Array.from(doc.querySelectorAll("main#workspace")),
    ...Array.from(doc.querySelectorAll("main")),
  ];
  const visible = candidates.filter((el) => isElementVisible(el));
  return visible[visible.length - 1] ?? candidates[0] ?? null;
}
