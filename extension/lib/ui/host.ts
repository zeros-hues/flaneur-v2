import { UI_ATTR } from "../messages";
import { INTER, LORA } from "./fonts";

// Ultra-light 120gsm cotton receipt fractal grain (opacity 0.025 + multiply — mirrors flaneur-ui).
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 0.22 0 0 0 0 0.20 0 0 0 0 0.16 0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

// Repeating 10px scalloped serrated receipt tooth SVG (zero drop shadow, zero rectangular box border)
const SCALLOP_TOP =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='5' viewBox='0 0 10 5'%3E%3Cpath d='M0 5 L0 2.5 Q2.5 0 5 2.5 Q7.5 5 10 2.5 L10 5 Z' fill='%23FCFBF8'/%3E%3C/svg%3E\")";

const SCALLOP_BOTTOM =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='5' viewBox='0 0 10 5'%3E%3Cpath d='M0 0 L10 0 L10 2.5 Q7.5 5 5 2.5 Q2.5 0 0 2.5 Z' fill='%23FAF7EE'/%3E%3C/svg%3E\")";

// Fibrous organic torn paper edges revealed only along the perforation gap when the stub detaches
const TEAR_UPPER =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='6' viewBox='0 0 320 6' preserveAspectRatio='none'%3E%3Cpath d='M0 0 L320 0 L320 2 L308 4 L296 1.5 L283 4.5 L270 2 L256 5 L242 2.2 L229 4.2 L214 1.8 L199 4.6 L185 2 L171 5 L157 2.1 L143 4.4 L129 1.6 L115 4.8 L101 2.2 L87 4.2 L72 1.8 L58 4.6 L44 2 L30 4.5 L15 1.8 L0 3.5 Z' fill='%23FAF7EE'/%3E%3C/svg%3E\")";

const TEAR_LOWER =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='6' viewBox='0 0 320 6' preserveAspectRatio='none'%3E%3Cpath d='M0 6 L320 6 L320 3.5 L308 1.6 L296 4.2 L283 1.4 L270 4 L256 1.2 L242 3.8 L229 1.6 L214 4.2 L199 1.4 L185 4 L171 1.2 L157 3.9 L143 1.5 L129 4.3 L115 1.2 L101 3.8 L87 1.7 L72 4.2 L58 1.4 L44 4 L30 1.5 L15 4.2 L0 2.2 Z' fill='%23FAF7EE'/%3E%3C/svg%3E\")";

export const BILLET_CSS = `
/* Le Billet — Borderless 320px Parisian Café Ticket (Direction A — Luminous Edition).
 * Strictly flat ink-on-paper: ZERO outer box border, ZERO drop shadows, ZERO punch holes,
 * ZERO blue hover/focus borders, ZERO yellow side rail, ZERO bouncy springs.
 */
:host {
  all: initial !important;
  position: fixed !important;
  top: 20px !important;
  right: 24px !important;
  z-index: 2147483647 !important;
  display: block !important;
  --ground-top: #FCFBF8;
  --ground-bottom: #FAF7EE;
  --ticket-bg: linear-gradient(180deg, #FCFBF8 0%, #FAF7EE 100%);
  --ink: #1A1A1A;
  --ink-quiet: #57554F;
  --margin-text: #65625B;
  --hairline: rgba(26, 26, 26, 0.10);
  --hairline-soft: rgba(26, 26, 26, 0.08);
  --ink-blue: #1B4F9C;
  --highlight: #FFD43B;
  --highlight-wash: rgba(255, 212, 59, 0.45);
  --signal-red: #D9381E;
  --ease-paper: cubic-bezier(0.19, 1, 0.22, 1);
  --sans: "${INTER}", system-ui, -apple-system, "Segoe UI", sans-serif;
  --serif: "${LORA}", Georgia, serif;
  --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

*, *::before, *::after {
  box-sizing: border-box;
}

.stack {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
  font: 13px/1.38 var(--sans);
  letter-spacing: -0.01em;
  color: var(--ink);
}

/* Minimal flat floating trigger & toast (zero drop shadow, zero blue border) */
.paper-flat {
  background: var(--ticket-bg);
  border: 1px solid var(--hairline);
  color: var(--ink);
}

.text {
  font: inherit;
  letter-spacing: inherit;
  background: none;
  border: 0;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: var(--ink);
  text-decoration: none;
  transition: color 160ms var(--ease-paper), opacity 160ms var(--ease-paper);
}

.text:focus-visible {
  outline: none;
  text-decoration: underline;
  text-underline-offset: 0.22em;
  text-decoration-color: var(--ink);
}

.trigger {
  padding: 8px 13px;
  font-family: var(--mono);
  font-size: 11px;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.toast {
  padding: 10px 14px;
  display: flex;
  gap: 12px;
  align-items: baseline;
  max-width: 320px;
  font-size: 12.5px;
}

/* ---- Le Billet (320px Fixed Width Borderless Receipt Ticket) ------------- */

.billet {
  position: relative;
  width: 320px;
  max-width: calc(100vw - 24px);
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink);
  animation: billet-pull-in 220ms var(--ease-paper) both;
  transition: opacity 260ms var(--ease-paper);
}

.billet[data-phase="leaving"] {
  opacity: 0;
  pointer-events: none;
}

@keyframes billet-pull-in {
  from {
    opacity: 0;
    transform: translateY(-14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* Cotton paper grain layer strictly clipped inside each paper half */
.billet__grain {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: ${GRAIN};
  background-size: 220px 220px;
  opacity: 0.025;
  mix-blend-mode: multiply;
  z-index: 4;
}

/* Upper Ticket Body */
.billet__upper {
  position: relative;
  background: var(--ticket-bg);
  padding: 0;
}

.billet__scallop-top {
  display: block;
  height: 5px;
  width: 100%;
  background-image: ${SCALLOP_TOP};
  background-repeat: repeat-x;
  background-size: 10px 5px;
}

.billet__inner {
  position: relative;
  z-index: 2;
  padding: 10px 20px 0;
}

/* 1. Ticket Header */
.billet__slip-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 2px 0 9px;
  border-bottom: 1px solid var(--hairline);
}

.billet__slip-no {
  font-family: var(--mono);
  font-size: 11.5px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.05em;
  color: var(--ink-quiet);
}

.billet__title-row {
  padding: 10px 0;
  border-bottom: 1px solid var(--hairline);
  text-align: center;
}

.billet__title {
  margin: 0;
  font-family: var(--mono);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--ink);
  line-height: 1.2;
}

.billet__meta-row {
  padding: 8px 0;
  border-bottom: 1px solid var(--hairline);
  display: flex;
  align-items: center;
  justify-content: center;
}

.billet__meta-btn {
  appearance: none;
  background: transparent;
  border: 0;
  padding: 0;
  font-family: var(--mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.055em;
  text-transform: uppercase;
  color: var(--ink-quiet);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  transition: color 160ms var(--ease-paper);
}

.billet__meta-btn:focus-visible {
  outline: none;
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (hover: hover) and (pointer: fine) {
  .billet__meta-btn:hover {
    color: var(--ink);
  }
}

/* 2. Centered Unpadded 16:10 Specimen Media */
.billet__specimen {
  padding: 14px 0 0;
}

.billet__media {
  position: relative;
  width: 280px;
  height: 175px;
  overflow: hidden;
  padding: 0;
  border: 0;
  background: #ECE8DE;
  line-height: 0;
}

.billet__dither {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}

.billet__portrait {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: grayscale(1) contrast(1.1);
  opacity: 0;
  transition: opacity 240ms var(--ease-paper);
}

.billet__portrait--loaded {
  opacity: 1;
}

.billet__artifact-img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: grayscale(1) contrast(1.35);
}

.billet__monogram {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(150deg, #272624 0%, #1C1B1A 55%, #373531 100%);
  font-family: var(--serif);
  font-size: 46px;
  font-weight: 400;
  letter-spacing: 0.04em;
  color: #F6F3EB;
}

.billet__caption {
  margin: 7px 0 0;
  font-family: var(--mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.055em;
  text-transform: uppercase;
  color: var(--margin-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 3. Open-Paper Feather Note (ZERO box, ZERO border, ZERO yellow side rail) */
.billet__note-area {
  padding: 20px 0 28px;
  display: flex;
  align-items: flex-start;
  gap: 9px;
  min-height: 106px;
}

.billet__feather {
  flex-shrink: 0;
  margin-top: 4px;
  color: var(--ink);
  opacity: 0.86;
}

.billet__note-wrap {
  flex: 1;
  min-width: 0;
}

.billet__note {
  display: block;
  width: 100%;
  min-height: 68px;
  margin: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  resize: none;
  font-family: var(--serif);
  font-style: italic;
  font-size: 17.5px;
  font-weight: 400;
  line-height: 1.44;
  letter-spacing: -0.005em;
  color: var(--ink);
  caret-color: var(--ink-blue);
}

.billet__note::placeholder {
  color: var(--margin-text);
  opacity: 0.82;
}

.billet__note-rendered {
  margin: 0;
  font-family: var(--serif);
  font-style: italic;
  font-size: 17.5px;
  line-height: 1.44;
  letter-spacing: -0.005em;
  color: var(--ink);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.billet__note-hl {
  background: var(--highlight-wash);
  color: var(--ink);
  padding: 0 3px;
  border-radius: 1px;
}

.billet__error {
  margin: 0 0 12px;
  font-family: var(--mono);
  font-size: 10.5px;
  line-height: 1.4;
  color: var(--signal-red);
}

/* 4. Perforation Seam + Left/Right Semicircular Notches + Upper Half of Split FL / 01 Seal */
.billet__perf-upper {
  position: relative;
  height: 24px;
  width: 100%;
}

/* Semicircular punch notches carved cleanly on left & right ticket edges */
.billet__upper-body {
  position: relative;
  background: var(--ticket-bg);
  -webkit-mask-image:
    radial-gradient(circle 6.5px at 0 100%, transparent 98%, #000 100%),
    radial-gradient(circle 6.5px at 100% 100%, transparent 98%, #000 100%);
  -webkit-mask-composite: source-in;
  mask-image:
    radial-gradient(circle 6.5px at 0 100%, transparent 98%, #000 100%),
    radial-gradient(circle 6.5px at 100% 100%, transparent 98%, #000 100%);
  mask-composite: intersect;
}

.billet[data-phase="torn"] .billet__upper-body {
  -webkit-mask-image: none;
  mask-image: none;
}

.billet__perf-line {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 0;
  height: 0;
  border-bottom: 1px dashed rgba(26, 26, 26, 0.22);
  pointer-events: none;
  transition: opacity 160ms var(--ease-paper);
}

.billet[data-phase="torn"] .billet[data-phase="torn"] .billet__upper-body {
  -webkit-mask-image: none;
  mask-image: none;
}

.billet__perf-line {
  opacity: 0;
}

.billet__tear-upper {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -5px;
  height: 6px;
  background-image: ${TEAR_UPPER};
  background-size: 100% 6px;
  background-repeat: no-repeat;
  opacity: 0;
  pointer-events: none;
  z-index: 5;
  transition: opacity 180ms var(--ease-paper);
}

.billet[data-phase="torn"] .billet__tear-upper {
  opacity: 1;
}

/* Upper half of overlapping Vermilion FL / 01 seal (clips strictly at perforation seam!) */
.billet__seal-upper-clip {
  position: absolute;
  right: 22px;
  bottom: 0;
  width: 64px;
  height: 36px;
  overflow: hidden;
  z-index: 6;
  pointer-events: auto;
  cursor: pointer;
}

.billet__seal-upper-clip .billet__seal {
  position: absolute;
  left: 6px;
  bottom: -26px;
}

/* Lower Detached Stub */
.billet__stub-wrap {
  position: relative;
  transform-origin: 50% 0%;
  transition: transform 220ms var(--ease-paper);
}

.billet[data-phase="torn"] .billet__stub-wrap {
  transform: translateY(10px) rotate(0.4deg);
}

.billet__tear-lower {
  position: absolute;
  left: 0;
  right: 0;
  top: -5px;
  height: 6px;
  background-image: ${TEAR_LOWER};
  background-size: 100% 6px;
  background-repeat: no-repeat;
  opacity: 0;
  pointer-events: none;
  z-index: 5;
  transition: opacity 180ms var(--ease-paper);
}

.billet[data-phase="torn"] .billet__tear-lower {
  opacity: 1;
}

.billet__stub-body {
  position: relative;
  background: #FAF7EE;
  min-height: 62px;
  padding: 12px 20px 10px;
  -webkit-mask-image:
    radial-gradient(circle 6.5px at 0 0, transparent 98%, #000 100%),
    radial-gradient(circle 6.5px at 100% 0, transparent 98%, #000 100%);
  -webkit-mask-composite: source-in;
  mask-image:
    radial-gradient(circle 6.5px at 0 0, transparent 98%, #000 100%),
    radial-gradient(circle 6.5px at 100% 0, transparent 98%, #000 100%);
  mask-composite: intersect;
}

.billet[data-phase="torn"] .billet__stub-body {
  min-height: 62px;
  padding: 28px 20px 14px;
  -webkit-mask-image: none;
  mask-image: none;
}

/* Lower half of overlapping Vermilion FL / 01 seal (aligns 0.0px flush with upper half at rest!) */
.billet__seal-lower-clip {
  position: absolute;
  right: 22px;
  top: 0;
  width: 64px;
  height: 36px;
  overflow: hidden;
  z-index: 6;
  pointer-events: auto;
  cursor: pointer;
}

.billet__seal-lower-clip .billet__seal {
  position: absolute;
  left: 6px;
  top: -26px;
}

.billet__seal {
  display: block;
  width: 52px;
  height: 52px;
  color: var(--signal-red);
  transform: rotate(-4deg);
  transform-origin: center;
}

.billet[data-phase="stamping"] .billet__seal {
  animation: billet-seal-press 140ms var(--ease-paper) both;
}

@keyframes billet-seal-press {
  0% { transform: rotate(-4deg) scale(1); }
  28% { transform: rotate(-4deg) scale(1.04); }
  66% { transform: rotate(-4deg) scale(0.94); }
  100% { transform: rotate(-4deg) scale(1); }
}

.billet__stub-active {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  min-height: 44px;
  transition: opacity 150ms var(--ease-paper);
}

.billet[data-phase="torn"] .billet__stub-active {
  display: none;
}

.billet__shortcut {
  font-family: var(--mono);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--margin-text);
  padding-bottom: 16px;
}

.billet__stamp-trigger {
  appearance: none;
  background: transparent;
  border: 0;
  padding: 28px 0 0;
  font-family: var(--mono);
  font-size: 9.5px;
  font-weight: 500;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--ink-quiet);
  cursor: pointer;
  min-width: 78px;
  text-align: center;
  transition: color 160ms var(--ease-paper);
}

.billet__stamp-trigger:focus-visible {
  outline: none;
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (hover: hover) and (pointer: fine) {
  .billet__stamp-trigger:hover {
    color: var(--ink);
  }
}

.billet__stub-torn {
  position: relative;
  z-index: 7;
  display: none;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  animation: billet-fade 180ms var(--ease-paper) both;
}

.billet[data-phase="torn"] .billet__stub-torn {
  display: flex;
}

.billet__open-street {
  font-family: var(--mono);
  font-size: 10.5px;
  font-weight: 500;
  letter-spacing: 0.075em;
  text-transform: uppercase;
  color: var(--ink-blue);
  text-decoration: none;
  background: rgba(250, 247, 238, 0.88);
  padding: 2px 6px;
  transition: opacity 160ms var(--ease-paper);
}

.billet__open-street:focus-visible {
  outline: none;
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (hover: hover) and (pointer: fine) {
  .billet__open-street:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.billet__scallop-bottom {
  display: block;
  height: 5px;
  width: 100%;
  background-image: ${SCALLOP_BOTTOM};
  background-repeat: repeat-x;
  background-size: 10px 5px;
}

@keyframes billet-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (max-width: 420px) {
  :host {
    top: 12px !important;
    right: 12px !important;
  }
}

/* Reduced Motion (OS preference + extension setting) */
@media (prefers-reduced-motion: reduce) {
  .billet,
  .billet__stub-wrap,
  .billet__seal,
  .billet__portrait,
  .billet__stub-torn {
    animation-name: billet-fade !important;
    animation-duration: 120ms !important;
    transition-duration: 120ms !important;
  }
  .billet[data-phase="torn"] .billet__stub-wrap {
    transform: translateY(9px) !important;
  }
}

.billet[data-reduced-motion] {
  animation-name: billet-fade !important;
  animation-duration: 120ms !important;
  transition-duration: 120ms !important;
}

.billet[data-reduced-motion] .billet__stub-wrap,
.billet[data-reduced-motion] .billet__seal,
.billet[data-reduced-motion] .billet__portrait,
.billet[data-reduced-motion] .billet__stub-torn {
  animation-name: billet-fade !important;
  animation-duration: 120ms !important;
  transition-duration: 120ms !important;
}

.billet[data-reduced-motion][data-phase="torn"] .billet__stub-wrap {
  transform: translateY(9px) !important;
}
`;

let stack: HTMLElement | null = null;

/** A fixed top-right container inside a shadow root, isolated from LinkedIn's CSS. */
export function uiStack(): HTMLElement {
  if (stack?.isConnected) return stack;

  const host = document.createElement("flaneur-ui");
  host.setAttribute(UI_ATTR, "");
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = BILLET_CSS;
  stack = document.createElement("div");
  stack.className = "stack";
  shadow.append(style, stack);
  document.body.append(host);
  return stack;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
