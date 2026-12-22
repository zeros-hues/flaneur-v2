import type { ExtractedMedia } from "../media-extract";
import { createBilletSpecimen } from "./billet-media";
import { registerFonts } from "./fonts";
import { h, uiStack } from "./host";
import type { Subject } from "./identity";

export interface OverlayOptions {
  /** Initial detected capture mode: "artifact" (Post/Web) or "person" (LinkedIn Profile). */
  kind?: "artifact" | "person";
  /** Source domain/platform label (e.g. "LINKEDIN", "WEB"). */
  platform?: string;
  /** Who / what is being captured. */
  subject: Subject | null;
  /** Immediate image URL extracted from the DOM (may be null for text-only posts or ghost avatars). */
  mediaSrc?: string | null;
  /** Async anti-link-rot compressed media promise resolved in background. */
  mediaPromise?: Promise<ExtractedMedia | null>;
  /** Whether the user may click the metadata row to toggle Artifact <-> Person when ambiguous. */
  allowKindToggle?: boolean;
  /** Optional custom slip number override (used in preview harness). */
  slipNumber?: string;
  /** Optional sound override; otherwise reads chrome.storage.local `flaneurSound` (default false). */
  soundEnabled?: boolean;
  /** Optional reduced-motion override; otherwise checks OS media query + chrome.storage.local. */
  reducedMotion?: boolean;
  /** Optional custom Street URL for OPEN IN STREET -> link. */
  streetUrl?: string;
  /** Resolves after durable local persistence or server acknowledgement. */
  onSubmit: (note: string | null, context: { kind: "artifact" | "person"; media: ExtractedMedia | null }) => Promise<string>;
  context?: string;
  onCancel: () => void;
}

const STAMP_PRESS_MS = 140;
const AUTO_CLOSE_MS = 1_800;
const LEAVE_MS = 260;

const SVG_NS = "http://www.w3.org/2000/svg";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "her", "his",
  "in", "into", "is", "it", "me", "my", "of", "on", "or", "she", "that", "the",
  "their", "this", "to", "was", "with", "you", "your",
]);

let isOpen = false;
let audioCtx: AudioContext | null = null;

export function isOverlayOpen(): boolean {
  return isOpen;
}

function playDryInkThud(enabled: boolean): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audioCtx ??= new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.085);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Optional sound; fail silently
  }
}

async function readExtensionPrefs(overrides: {
  soundEnabled?: boolean;
  reducedMotion?: boolean;
  slipNumber?: string;
}): Promise<{ sound: boolean; reduceMotion: boolean; slipNumber: string }> {
  const osReduce =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let sound = overrides.soundEnabled ?? false;
  let reduceMotion = overrides.reducedMotion ?? osReduce;
  let slipNumber = overrides.slipNumber ?? "№ 041-A";

  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      const stored = await chrome.storage.local.get([
        "flaneurSlipCounter",
        "flaneurSound",
        "flaneurReduceMotion",
      ]);
      if (overrides.soundEnabled === undefined && stored.flaneurSound === true) sound = true;
      if (overrides.reducedMotion === undefined && stored.flaneurReduceMotion === true) reduceMotion = true;
      if (!overrides.slipNumber) {
        const nextNum = (typeof stored.flaneurSlipCounter === "number" ? stored.flaneurSlipCounter : 40) + 1;
        slipNumber = `№ ${String(nextNum).padStart(3, "0")}-A`;
        void chrome.storage.local.set({ flaneurSlipCounter: nextNum }).catch(() => {});
      }
    }
  } catch {
    // Preview / non-extension runtime fallback
  }

  return { sound, reduceMotion, slipNumber };
}

function createFeatherSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "billet__feather");
  svg.setAttribute("width", "15");
  svg.setAttribute("height", "15");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute(
    "d",
    "M13.5 2.5C10.4 2.7 7.6 4.4 5.8 6.8C4.6 8.4 3.9 10.2 3.5 12.2L2.5 13.5M13.5 2.5C13.1 5.6 11.4 8.3 8.9 9.9C7.4 10.9 5.6 11.4 3.8 11.7M13.5 2.5L5.2 10.8",
  );
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

function createSplitSealSvg(uid: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "billet__seal");
  svg.setAttribute("viewBox", "0 0 52 52");
  svg.setAttribute("width", "52");
  svg.setAttribute("height", "52");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  const defs = document.createElementNS(SVG_NS, "defs");
  const filter = document.createElementNS(SVG_NS, "filter");
  filter.setAttribute("id", uid);
  filter.setAttribute("x", "-6%");
  filter.setAttribute("y", "-6%");
  filter.setAttribute("width", "112%");
  filter.setAttribute("height", "112%");

  const turb = document.createElementNS(SVG_NS, "feTurbulence");
  turb.setAttribute("type", "fractalNoise");
  turb.setAttribute("baseFrequency", "0.95");
  turb.setAttribute("numOctaves", "2");
  turb.setAttribute("seed", "9");
  turb.setAttribute("result", "noise");

  const disp = document.createElementNS(SVG_NS, "feDisplacementMap");
  disp.setAttribute("in", "SourceGraphic");
  disp.setAttribute("in2", "noise");
  disp.setAttribute("scale", "0.65");
  disp.setAttribute("xChannelSelector", "R");
  disp.setAttribute("yChannelSelector", "G");

  filter.append(turb, disp);
  defs.append(filter);
  svg.append(defs);

  const frame = document.createElementNS(SVG_NS, "g");
  frame.setAttribute("filter", `url(#${uid})`);

  const rect = document.createElementNS(SVG_NS, "rect");
  rect.setAttribute("x", "2.5");
  rect.setAttribute("y", "2.5");
  rect.setAttribute("width", "47");
  rect.setAttribute("height", "47");
  rect.setAttribute("rx", "3.2");
  rect.setAttribute("stroke", "currentColor");
  rect.setAttribute("stroke-width", "1.65");

  const slash = document.createElementNS(SVG_NS, "line");
  slash.setAttribute("x1", "10");
  slash.setAttribute("y1", "42");
  slash.setAttribute("x2", "42");
  slash.setAttribute("y2", "10");
  slash.setAttribute("stroke", "currentColor");
  slash.setAttribute("stroke-width", "1.35");
  slash.setAttribute("stroke-opacity", "0.82");

  frame.append(rect, slash);
  svg.append(frame);

  const fl = document.createElementNS(SVG_NS, "text");
  fl.setAttribute("x", "8.5");
  fl.setAttribute("y", "21");
  fl.setAttribute("fill", "currentColor");
  fl.setAttribute("font-size", "13.5");
  fl.setAttribute("font-weight", "600");
  fl.setAttribute("font-family", "var(--mono)");
  fl.setAttribute("letter-spacing", "-0.02em");
  fl.textContent = "FL";

  const num = document.createElementNS(SVG_NS, "text");
  num.setAttribute("x", "27.2");
  num.setAttribute("y", "42.5");
  num.setAttribute("fill", "currentColor");
  num.setAttribute("font-size", "13.5");
  num.setAttribute("font-weight", "600");
  num.setAttribute("font-family", "var(--mono)");
  num.setAttribute("letter-spacing", "-0.02em");
  num.textContent = "01";

  svg.append(fl, num);
  return svg;
}

/** Highlights a salient 2-3 word phrase inside the user's capture note upon stamp. */
function renderHighlightedNote(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  const clean = text.trim();
  if (!clean) {
    const empty = document.createElement("span");
    empty.style.color = "var(--margin-text)";
    empty.textContent = "Pocketed without a note.";
    frag.append(empty);
    return frag;
  }

  const parts = clean.split(/(\s+)/);
  const contentIdx: number[] = [];
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]!.trim().replace(/[^a-zA-Z0-9-]/g, "");
    if (w.length >= 3 && !STOP_WORDS.has(w.toLowerCase())) {
      contentIdx.push(i);
    }
  }

  if (contentIdx.length >= 3) {
    const start = contentIdx[Math.max(0, contentIdx.length - 4)]!;
    const end = contentIdx[Math.max(0, contentIdx.length - 2)]!;
    const before = parts.slice(0, start).join("");
    const midRaw = parts.slice(start, end + 1).join("");
    const mid = midRaw.replace(/[.,;!?]+$/, "");
    const after = midRaw.slice(mid.length) + parts.slice(end + 1).join("");
    if (before) frag.append(document.createTextNode(before));
    const mark = document.createElement("mark");
    mark.className = "billet__note-hl";
    mark.textContent = mid;
    frag.append(mark);
    if (after) frag.append(document.createTextNode(after));
    return frag;
  }

  frag.append(document.createTextNode(clean));
  return frag;
}

export function openCaptureOverlay(options: OverlayOptions): void {
  if (isOpen) return;
  isOpen = true;
  registerFonts();

  let currentKind: "artifact" | "person" = options.kind ?? "artifact";
  let resolvedMedia: ExtractedMedia | null = null;
  let soundEnabled = options.soundEnabled ?? false;
  let reducedMotion =
    options.reducedMotion ??
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  const billet = h("form", "billet");
  billet.setAttribute("role", "dialog");
  billet.setAttribute("aria-modal", "true");
  billet.setAttribute("aria-label", "Flaneur Billet de Capture");
  billet.dataset.phase = "open";
  if (reducedMotion) billet.setAttribute("data-reduced-motion", "");

  // ---- Upper Ticket Half ----
  const upper = h("div", "billet__upper");
  const scallopTop = h("span", "billet__scallop-top");
  scallopTop.setAttribute("aria-hidden", "true");

  const upperBody = h("div", "billet__upper-body");
  const upperGrain = h("span", "billet__grain");
  upperGrain.setAttribute("aria-hidden", "true");

  const inner = h("div", "billet__inner");

  // 1. Header: Slip Number, Title, Metadata
  const slipRow = h("div", "billet__slip-row");
  const slipNoEl = h("span", "billet__slip-no", options.slipNumber ?? "№ 041-A");
  slipRow.append(slipNoEl);

  const titleRow = h("div", "billet__title-row");
  const titleEl = h("h2", "billet__title", "FLÂNEUR · BILLET DE CAPTURE");
  titleRow.append(titleEl);

  const platform = (options.platform ?? "LINKEDIN").toUpperCase();
  const metaRow = h("div", "billet__meta-row");
  const metaBtn = h("button", "billet__meta-btn");
  metaBtn.type = "button";
  if (options.allowKindToggle) {
    metaBtn.title = "Click to switch between Artifact and Person";
  }

  const formatMetaLine = () => {
    const detail = (options.subject?.metaDetail ?? "").toUpperCase();
    if (currentKind === "person") {
      return [platform, "PERSON", detail].filter(Boolean).join(" · ");
    }
    const author = (options.subject?.name ?? "CAPTURE").toUpperCase();
    return [platform, author, detail].filter(Boolean).join(" · ");
  };

  const formatCaption = () => {
    const fig = currentKind === "person" ? "FIG. 02" : "FIG. 01";
    const subjectTitle =
      currentKind === "person"
        ? options.subject?.name ?? "PERSON"
        : options.subject?.shortTitle ?? options.subject?.name ?? "FIELD SPECIMEN";
    return `${fig} · ${subjectTitle.toUpperCase()}`;
  };

  metaBtn.textContent = formatMetaLine();
  metaRow.append(metaBtn);

  // 2. Centered Unpadded 16:10 Specimen Media
  const specimenWrap = h("div", "billet__specimen");
  const specimen = createBilletSpecimen(reducedMotion);
  const captionEl = h("p", "billet__caption", formatCaption());
  specimenWrap.append(specimen.element, captionEl);

  const domain = (() => {
    try {
      return new URL(location.href).hostname.replace(/^www\./, "");
    } catch {
      return "linkedin.com";
    }
  })();

  const syncSpecimen = () => {
    metaBtn.textContent = formatMetaLine();
    captionEl.textContent = formatCaption();
    specimen.update({
      kind: currentKind,
      src: resolvedMedia?.dataUrl ?? options.mediaSrc ?? null,
      label: options.subject?.shortTitle ?? options.subject?.name ?? "Flaneur",
      domain,
      seed: `${currentKind}:${options.subject?.name ?? location.pathname}`,
    });
  };
  syncSpecimen();

  if (options.allowKindToggle) {
    metaBtn.addEventListener("click", () => {
      if (billet.dataset.phase !== "open") return;
      currentKind = currentKind === "artifact" ? "person" : "artifact";
      syncSpecimen();
    });
  }

  // 3. Open-Paper Feather Note (auto-focused borderless italic textarea)
  const noteArea = h("div", "billet__note-area");
  const noteWrap = h("div", "billet__note-wrap");
  const note = h("textarea", "billet__note");
  note.rows = 3;
  note.placeholder = "Why did this catch your eye?";
  note.maxLength = 5000;
  note.spellcheck = false;
  note.setAttribute("aria-label", "Why did this catch your eye?");
  noteWrap.append(note);
  noteArea.append(createFeatherSvg(), noteWrap);

  const errorEl = h("p", "billet__error");
  errorEl.setAttribute("role", "status");
  errorEl.hidden = true;

  inner.append(slipRow, titleRow, metaRow, specimenWrap, noteArea, errorEl);

  // Perforation seam + upper half of overlapping Vermilion FL / 01 seal
  const perfUpper = h("div", "billet__perf-upper");
  const perfLine = h("span", "billet__perf-line");
  perfLine.setAttribute("aria-hidden", "true");
  const sealUid = `billet-seal-${Math.random().toString(36).slice(2, 8)}`;

  const sealUpperClip = h("div", "billet__seal-upper-clip");
  sealUpperClip.setAttribute("title", "Stamp & fold");
  sealUpperClip.append(createSplitSealSvg(`${sealUid}-u`));

  perfUpper.append(perfLine, sealUpperClip);
  upperBody.append(upperGrain, inner, perfUpper);

  const tearUpper = h("span", "billet__tear-upper");
  tearUpper.setAttribute("aria-hidden", "true");
  upper.append(scallopTop, upperBody, tearUpper);

  // ---- Lower Stub Half (Physically Detaches & Splits FL / 01 Seal on Stamp) ----
  const stubWrap = h("div", "billet__stub-wrap");
  const tearLower = h("span", "billet__tear-lower");
  tearLower.setAttribute("aria-hidden", "true");

  const stubBody = h("div", "billet__stub-body");
  const stubGrain = h("span", "billet__grain");
  stubGrain.setAttribute("aria-hidden", "true");

  const sealLowerClip = h("div", "billet__seal-lower-clip");
  sealLowerClip.setAttribute("title", "Stamp & fold");
  sealLowerClip.append(createSplitSealSvg(`${sealUid}-l`));

  const stubActive = h("div", "billet__stub-active");
  const shortcut = h("span", "billet__shortcut", "⌘ ↵ TO STAMP");
  const stampBtn = h("button", "billet__stamp-trigger", "STAMP & FOLD");
  stampBtn.type = "submit";
  stubActive.append(shortcut, stampBtn);

  const stubTorn = h("div", "billet__stub-torn");
  const openStreet = h("a", "billet__open-street", "POCKETED · OPEN IN STREET →");
  const fallbackAppUrl = typeof __APP_URL__ === "string" ? __APP_URL__ : "/";
  openStreet.href = options.streetUrl ?? fallbackAppUrl;
  openStreet.target = "_blank";
  openStreet.rel = "noopener noreferrer";
  stubTorn.append(openStreet);

  stubBody.append(stubGrain, sealLowerClip, stubActive, stubTorn);

  const scallopBottom = h("span", "billet__scallop-bottom");
  scallopBottom.setAttribute("aria-hidden", "true");

  stubWrap.append(tearLower, stubBody, scallopBottom);
  billet.append(upper, stubWrap);

  // Clicking either overlapping seal half stamps & submits cleanly
  const clickSeal = () => {
    if (billet.dataset.phase === "open") billet.requestSubmit();
  };
  sealUpperClip.addEventListener("click", clickSeal);
  sealLowerClip.addEventListener("click", clickSeal);

  // Resolve extension prefs + async anti-link-rot compressed media
  let alive = true;
  void readExtensionPrefs({
    soundEnabled: options.soundEnabled,
    reducedMotion: options.reducedMotion,
    slipNumber: options.slipNumber,
  }).then((prefs) => {
    if (!alive) return;
    soundEnabled = prefs.sound;
    reducedMotion = prefs.reduceMotion;
    slipNoEl.textContent = prefs.slipNumber;
    if (reducedMotion) billet.setAttribute("data-reduced-motion", "");
    else billet.removeAttribute("data-reduced-motion");
  });

  if (options.mediaPromise) {
    void options.mediaPromise.then((media) => {
      if (!alive || !media) return;
      resolvedMedia = media;
      if (media.dataUrl) syncSpecimen();
    });
  }

  // Lifecycle, hover-pausable quiet exit & focus restoration
  let settled = false;
  let hoveringExit = false;
  let exitTimer: number | null = null;
  let removeTimer: number | null = null;

  const active = document.activeElement;
  const previousFocus = active?.shadowRoot?.activeElement ?? active;

  const clearTimers = () => {
    if (exitTimer !== null) window.clearTimeout(exitTimer);
    if (removeTimer !== null) window.clearTimeout(removeTimer);
    exitTimer = null;
    removeTimer = null;
  };

  const remove = () => {
    alive = false;
    clearTimers();
    specimen.dispose();
    billet.remove();
    isOpen = false;
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus();
    }
  };

  const scheduleQuietExit = () => {
    clearTimers();
    if (hoveringExit) return;
    exitTimer = window.setTimeout(() => {
      if (hoveringExit || !alive) return;
      billet.dataset.phase = "leaving";
      removeTimer = window.setTimeout(remove, reducedMotion ? 120 : LEAVE_MS);
    }, AUTO_CLOSE_MS);
  };

  openStreet.addEventListener("pointerenter", () => {
    hoveringExit = true;
    clearTimers();
  });
  openStreet.addEventListener("pointerleave", () => {
    hoveringExit = false;
    if (billet.dataset.phase === "torn") scheduleQuietExit();
  });
  openStreet.addEventListener("focus", () => {
    hoveringExit = true;
    clearTimers();
  });
  openStreet.addEventListener("blur", () => {
    hoveringExit = false;
    if (billet.dataset.phase === "torn") scheduleQuietExit();
  });

  const cancel = () => {
    if (settled) return;
    settled = true;
    options.onCancel();
    remove();
  };

  billet.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
      return;
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      billet.requestSubmit();
    }
  });

  billet.addEventListener("submit", (event) => {
    event.preventDefault();
    if (settled) return;
    settled = true;
    errorEl.hidden = true;
    note.readOnly = true;
    stampBtn.disabled = true;

    // Phase 1 (0-140ms): Vermilion FL / 01 hanko impression + optional 180Hz dry-ink thud
    billet.dataset.phase = "stamping";
    playDryInkThud(soundEnabled);

    const written = note.value;
    const submitWork = options.onSubmit(written.trim() === "" ? null : written, {
      kind: currentKind,
      media: resolvedMedia,
    });
    const minPress = new Promise<void>((resolve) =>
      window.setTimeout(resolve, reducedMotion ? 80 : STAMP_PRESS_MS),
    );

    Promise.all([submitWork, minPress]).then(
      () => {
        if (!alive) return;
        // Replace textarea with highlighted editorial italic reflection
        noteWrap.innerHTML = "";
        const rendered = h("p", "billet__note-rendered");
        rendered.append(renderHighlightedNote(written));
        noteWrap.append(rendered);

        // Phase 2 (140-360ms): Physical perforation tear splitting FL / 01 across detached stub
        billet.dataset.phase = "torn";
        scheduleQuietExit();
      },
      (reason: unknown) => {
        if (!alive) return;
        settled = false;
        billet.dataset.phase = "open";
        stampBtn.disabled = false;
        stampBtn.textContent = "RETRY STAMP";
        note.readOnly = false;
        errorEl.textContent =
          reason instanceof Error ? reason.message : "Capture could not be confirmed";
        errorEl.hidden = false;
      },
    );
  });

  uiStack().append(billet);
  note.focus();
}
