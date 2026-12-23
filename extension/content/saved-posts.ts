// Opt-in, human-paced LinkedIn Saved Posts Collector (Le Billet Luminous Edition — Shadow DOM).
// Activated ONLY when the user clicks the Flaneur toolbar icon on linkedin.com/my-items/saved-posts/.
// Passively collects while scrolling, offers a gentle jittered stepper (3.8s–6.4s) with safe
// sitting caps and automatic pause on tab hide or manual upward scroll, and exports JSON matching
// Flaneur's `savedPostImportItemSchema` 1:1.

import {
  extractSavedPostCards,
  isSavedPostsRoute,
  mergeSavedPostItems,
  type ExtractedSavedPostItem,
} from "../lib/saved-posts-extract";

const STORAGE_KEY = "flaneur_saved_posts_draft_v1";
const DEFAULT_SITTING_CAP = 150;
const MIN_STEP_DELAY_MS = 3800;
const MAX_STEP_DELAY_MS = 6400;
const MAX_EMPTY_STEPS = 3;

const STYLES = `
:host {
  all: initial;
  position: fixed;
  top: 16px;
  right: 16px;
  z-index: 2147483646;
  font-family: "Inter", system-ui, -apple-system, sans-serif;
  color: #1A1A1A;
}
* {
  box-sizing: border-box;
}
.billet {
  width: 316px;
  background: linear-gradient(180deg, #FCFBF8 0%, #FAF7EE 100%);
  border: 1px solid rgba(26, 26, 26, 0.14);
  border-left: 2px solid #FFD43B;
  padding: 14px 16px 16px;
  color: #1A1A1A;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(26, 26, 26, 0.10);
}
.title {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #1A1A1A;
}
.close {
  appearance: none;
  background: transparent;
  border: 0;
  padding: 2px 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  color: #5C5954;
  cursor: pointer;
}
.close:hover {
  color: #1A1A1A;
}
.meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid rgba(26, 26, 26, 0.10);
}
.count {
  font-family: Georgia, serif;
  font-size: 26px;
  font-weight: 500;
  line-height: 1.1;
  color: #1A1A1A;
}
.count-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #1B4F9C;
}
.status {
  margin: 10px 0 0;
  font-size: 12.5px;
  line-height: 1.48;
  color: #5C5954;
}
.cap-row {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #5C5954;
}
.cap-select {
  font-family: inherit;
  font-size: 10.5px;
  color: #1A1A1A;
  background: #FCFBF8;
  border: 1px solid rgba(26, 26, 26, 0.16);
  padding: 2px 6px;
}
.actions {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed rgba(26, 26, 26, 0.16);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.btn {
  appearance: none;
  background: #FCFBF8;
  border: 1px solid rgba(26, 26, 26, 0.16);
  border-left: 2px solid #FFD43B;
  padding: 6px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #1A1A1A;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.btn-link {
  appearance: none;
  background: transparent;
  border: 0;
  border-bottom: 1px solid #1B4F9C;
  padding: 0 0 1px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #1B4F9C;
  cursor: pointer;
}
.btn-link:disabled {
  opacity: 0.4;
  cursor: default;
}
.btn-quiet {
  appearance: none;
  background: transparent;
  border: 0;
  padding: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #D9381E;
  cursor: pointer;
}
.btn-quiet:disabled {
  opacity: 0.35;
  cursor: default;
}
`;

export { isSavedPostsRoute };

interface CollectorController {
  destroy(): void;
}

let activeCollector: CollectorController | null = null;

async function readDraft(): Promise<ExtractedSavedPostItem[]> {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    const items = stored[STORAGE_KEY];
    return Array.isArray(items) ? (items as ExtractedSavedPostItem[]) : [];
  } catch {
    return [];
  }
}

async function writeDraft(items: ExtractedSavedPostItem[]): Promise<void> {
  try {
    await chrome.storage.local.set({ [STORAGE_KEY]: items });
  } catch {
    // Ignore storage quota errors gracefully; in-memory list remains downloadable.
  }
}

function findShowMoreButton(): HTMLButtonElement | null {
  const buttons = Array.from(document.querySelectorAll("button"));
  for (const btn of buttons) {
    if (btn.disabled) continue;
    const text = (btn.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase();
    if (text === "show more results" || text === "load more" || text === "show more") {
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return btn;
    }
  }
  return null;
}

function downloadJson(items: ExtractedSavedPostItem[]): void {
  const day = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `flaneur-saved-posts-${day}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Opens (or toggles closed) the calm human-paced Saved Posts Collector overlay. */
export function openSavedPostsCollector(): void {
  if (activeCollector) {
    activeCollector.destroy();
    activeCollector = null;
    return;
  }

  const host = document.createElement("div");
  host.id = "flaneur-saved-posts-collector";
  const shadow = host.attachShadow({ mode: "closed" });

  const style = document.createElement("style");
  style.textContent = STYLES;
  shadow.append(style);

  const billet = document.createElement("aside");
  billet.className = "billet";
  billet.setAttribute("aria-label", "Flaneur Saved Posts Collector");

  const head = document.createElement("div");
  head.className = "head";
  const title = document.createElement("p");
  title.className = "title";
  title.textContent = "FLÂNEUR · SAVED POSTS COLLECTOR";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "close";
  closeBtn.textContent = "ESC";
  head.append(title, closeBtn);

  const meta = document.createElement("div");
  meta.className = "meta";
  const countEl = document.createElement("span");
  countEl.className = "count";
  countEl.textContent = "0";
  const countLabel = document.createElement("span");
  countLabel.className = "count-label";
  countLabel.textContent = "POSTS COLLECTED";
  meta.append(countEl, countLabel);

  const statusEl = document.createElement("p");
  statusEl.className = "status";
  statusEl.textContent = "Scroll naturally to collect saved posts, or start gentle human-paced stepping.";

  const capRow = document.createElement("label");
  capRow.className = "cap-row";
  const capText = document.createElement("span");
  capText.textContent = "SITTING CAP";
  const capSelect = document.createElement("select");
  capSelect.className = "cap-select";
  for (const val of [50, 150, 300, 500]) {
    const opt = document.createElement("option");
    opt.value = String(val);
    opt.textContent = `${val} POSTS`;
    if (val === DEFAULT_SITTING_CAP) opt.selected = true;
    capSelect.append(opt);
  }
  capRow.append(capText, capSelect);

  const actions = document.createElement("div");
  actions.className = "actions";

  const topRow = document.createElement("div");
  topRow.className = "row";
  const stepBtn = document.createElement("button");
  stepBtn.type = "button";
  stepBtn.className = "btn";
  stepBtn.textContent = "START STEPPING →";
  const scanBtn = document.createElement("button");
  scanBtn.type = "button";
  scanBtn.className = "btn-link";
  scanBtn.textContent = "SCAN NOW";
  topRow.append(stepBtn, scanBtn);

  const bottomRow = document.createElement("div");
  bottomRow.className = "row";
  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "btn-link";
  downloadBtn.textContent = "DOWNLOAD JSON ↓";
  downloadBtn.disabled = true;
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "btn-quiet";
  clearBtn.textContent = "CLEAR DRAFT";
  clearBtn.disabled = true;
  bottomRow.append(downloadBtn, clearBtn);

  actions.append(topRow, bottomRow);
  billet.append(head, meta, statusEl, capRow, actions);
  shadow.append(billet);
  document.documentElement.append(host);

  let items: ExtractedSavedPostItem[] = [];
  let sessionAdded = 0;
  let stepping = false;
  let emptySteps = 0;
  let stepTimer: number | null = null;
  let scrollDebounce: number | null = null;
  let lastScrollY = window.scrollY;

  const updateUi = (status?: string) => {
    countEl.textContent = String(items.length);
    downloadBtn.disabled = items.length === 0;
    downloadBtn.textContent = `DOWNLOAD JSON (${items.length}) ↓`;
    clearBtn.disabled = items.length === 0 || stepping;
    stepBtn.textContent = stepping ? "PAUSE STEPPING" : "START STEPPING →";
    if (status) statusEl.textContent = status;
  };

  const scanDom = (sourceLabel?: string): number => {
    const found = extractSavedPostCards(document, window.location.href);
    const merged = mergeSavedPostItems(items, found);
    if (merged.addedCount > 0) {
      items = merged.items;
      sessionAdded += merged.addedCount;
      void writeDraft(items);
      updateUi(sourceLabel ?? `Collected ${items.length} unique saved posts (+${merged.addedCount} new).`);
    } else if (sourceLabel) {
      updateUi(sourceLabel);
    } else {
      updateUi();
    }
    return merged.addedCount;
  };

  const pauseStepping = (reason: string) => {
    stepping = false;
    if (stepTimer !== null) {
      window.clearTimeout(stepTimer);
      stepTimer = null;
    }
    updateUi(reason);
  };

  const scheduleNextStep = () => {
    if (!stepping) return;
    const cap = Number(capSelect.value) || DEFAULT_SITTING_CAP;
    if (sessionAdded >= cap) {
      pauseStepping(`Reached safe sitting cap (${cap} new posts). Download JSON or resume later.`);
      return;
    }

    const jitterMs = MIN_STEP_DELAY_MS + Math.floor(Math.random() * (MAX_STEP_DELAY_MS - MIN_STEP_DELAY_MS));
    stepTimer = window.setTimeout(() => {
      if (!stepping) return;
      if (document.hidden) {
        pauseStepping("Paused automatically while tab is in the background.");
        return;
      }

      const moreBtn = findShowMoreButton();
      if (moreBtn) {
        moreBtn.click();
      } else {
        window.scrollBy({ top: Math.round(window.innerHeight * 0.82), behavior: "smooth" });
      }
      lastScrollY = window.scrollY;

      // Give LinkedIn DOM ~1.2s to render newly loaded cards before scanning
      stepTimer = window.setTimeout(() => {
        if (!stepping) return;
        const added = scanDom();
        if (added === 0) {
          emptySteps++;
          if (emptySteps >= MAX_EMPTY_STEPS) {
            pauseStepping("No additional saved posts appeared — paused cleanly.");
            return;
          }
        } else {
          emptySteps = 0;
        }
        scheduleNextStep();
      }, 1200);
    }, jitterMs);
  };

  const onScroll = () => {
    const currentY = window.scrollY;
    if (stepping && currentY + 120 < lastScrollY) {
      pauseStepping("Paused because you scrolled up manually.");
    }
    lastScrollY = currentY;
    if (scrollDebounce !== null) window.clearTimeout(scrollDebounce);
    scrollDebounce = window.setTimeout(() => {
      scanDom();
    }, 350);
  };

  const onVisibilityChange = () => {
    if (document.hidden && stepping) {
      pauseStepping("Paused automatically when you switched tabs.");
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      destroy();
    }
  };

  const observer = new MutationObserver(() => {
    if (scrollDebounce !== null) window.clearTimeout(scrollDebounce);
    scrollDebounce = window.setTimeout(() => {
      scanDom();
    }, 500);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  stepBtn.addEventListener("click", () => {
    if (stepping) {
      pauseStepping("Paused. You can scroll manually, resume later, or download JSON.");
    } else {
      stepping = true;
      emptySteps = 0;
      scanDom("Stepping calmly at human pace (3.8–6.4s per viewport)…");
      scheduleNextStep();
    }
  });

  scanBtn.addEventListener("click", () => {
    const added = scanDom();
    if (added === 0) updateUi(`Scanned visible posts — ${items.length} unique saved posts in draft.`);
  });

  downloadBtn.addEventListener("click", () => {
    if (items.length === 0) return;
    downloadJson(items);
    updateUi(`Downloaded ${items.length} posts. Drop the JSON in Flaneur Settings -> Archive Import.`);
  });

  clearBtn.addEventListener("click", () => {
    if (stepping) return;
    items = [];
    sessionAdded = 0;
    void writeDraft([]);
    updateUi("Cleared local draft.");
  });

  const destroy = () => {
    stepping = false;
    if (stepTimer !== null) window.clearTimeout(stepTimer);
    if (scrollDebounce !== null) window.clearTimeout(scrollDebounce);
    observer.disconnect();
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("keydown", onKeyDown);
    host.remove();
    if (activeCollector === controller) activeCollector = null;
  };

  closeBtn.addEventListener("click", destroy);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("keydown", onKeyDown);

  const controller: CollectorController = { destroy };
  activeCollector = controller;

  void readDraft().then((saved) => {
    items = saved;
    scanDom(
      saved.length > 0
        ? `Resumed draft (${items.length} posts). Scroll naturally or start gentle stepping.`
        : undefined,
    );
  });
}
