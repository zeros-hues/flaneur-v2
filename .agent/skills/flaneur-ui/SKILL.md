---
name: flaneur-ui
description: Enforces Flaneur's Direction A (Field Dossier — Luminous Edition) visual system, spatial storytelling, archival materiality, critically damped motion physics, and reusable UI primitives across all pages. Use for any UI design, redesign, or component work in the Flaneur repository.
---

# Flaneur UI — Field Dossier (Luminous Edition)

## 1. Non-Negotiable Prohibitions (Hard Locks)

NEVER violate these rules on any page or component:

- **ZERO drop shadows** (`box-shadow`, `drop-shadow`, floating elevated cards). Create depth strictly through luminous value steps and `1px` hairlines.
- **ZERO blue borders on hover or active slips.** Active states use warm-ivory fill + `2px` Sunlit Yellow (`#FFD43B`) left rail + `1px` warm neutral hairline.
- **ZERO padded mat borders around thumbnails or portraits.** Media containers are full-bleed, edge-to-edge.
- **ZERO top folder tabs, background grid patterns, or boxy SaaS filter pills.**
- **ZERO helper chips or buttons labeled `Recall`, `Resurface`, or `Reflect`.**
- **ZERO modals for quick note-taking.** Reflections happen inline on the folio.
- **ZERO raw backend metadata** (no `% match` scores, no raw ISO timestamps, no internal LLM classification strings, no scraped `| LinkedIn` or `(7)` title noise).
- **ZERO bouncy SaaS springs or skeleton shimmers.** All motion is critically damped paper-on-desk physics.

---

## 2. Spatial Storytelling (One Continuous Physical World)

Every surface in Flaneur represents a different **altitude of the same physical object**:

- **The Street (Eye Level — The Desk):** Quiet, bright luminous ivory cotton paper. Localized Archival Cobalt stipple bloom with a hidden cyanotype street-map watermark revealed strictly *inside* the ink cloud.
- **The Walk (Arm's Length — The Folio):** Calm, finite, 3-stop editorial spreads (`01 --- 02 --- 03 --- ◆`) with a `28px` peeking edge of the next folio on desktop and a quiet Finite Close (`◆`)—never an infinite feed.
- **Atlas (Aerial View — The Map):** Zooming out above the city. The full cartographic street-map substrate takes over the viewport with object-first clusters—never a tangled force-directed node graph.

---

## 3. Luminous Materiality & Design Tokens

```css
:root {
  /* Luminous Cotton Paper Substrates */
  --ground-ivory: linear-gradient(180deg, #FCFBF8 0%, #F8F6F0 100%);
  --surface-linen: linear-gradient(180deg, rgba(246, 243, 235, 0.92) 0%, rgba(240, 236, 226, 0.88) 100%);
  --hairline-ink: rgba(26, 26, 26, 0.10);
  --hairline-soft: rgba(26, 26, 26, 0.08);

  /* The Four Truth-Layer Inks */
  --ink-human: #1A1A1A;                       /* Deep Charcoal — User notes & post headings */
  --ink-system: #1B4F9C;                      /* Archival Cobalt — System synthesis & links */
  --wash-system: rgba(27, 79, 156, 0.09);     /* Pale Cobalt — Synthesis & reasoning bands */
  --accent-focus: #FFD43B;                    /* Bright Sunlit Yellow — Active rail & highlighter */
  --wash-highlight: rgba(255, 212, 59, 0.42); /* Translucent highlighter behind matched phrases */
  --seal-vermilion: #D9381E;                  /* Rationed dry-ink hanko seals & active nav dot */

  /* Critically Damped Paper Physics */
  --ease-paper: cubic-bezier(0.19, 1, 0.22, 1);
  --dur-micro: 160ms;
  --dur-transition: 340ms;
}
```

- **Cotton Grain Overlay:** Apply a non-interactive SVG `<feTurbulence>` fractal-noise grain overlay (`opacity: 0.025`, `mix-blend-mode: multiply`, `pointer-events: none`) over `--ground-ivory` so the viewport reads like 120gsm unbleached archival stock.

---

## 4. The Four Truth Layers (Information Hierarchy)

Never blur *what the source says*, *what the user noticed*, and *what Flaneur inferred*:

1. **Source (Post / Artifact / Person):** Leads the hierarchy. Cleaned **Post Heading** or **Person Name** in editorial serif (`#1A1A1A`, `tracking-[-0.02em]`).
2. **Extracted (Attribution & Provenance):** Quiet uppercase tabular monospace (`WHO · TYPE · DATE`, e.g., `GUIDO ROSSO · ARTIFACT · OCT 10, 2026`).
3. **User (`reason_for_noticing`):** Rendered in clean grotesque (`#1A1A1A`) preceded by an inline `13px–14px` hairline **feather icon** (NEVER write `"Your note:"`). Matched phrases receive `--wash-highlight`.
4. **Inferred (System Synthesis & Links):** Strictly Archival Cobalt (`#1B4F9C`), `--wash-system` bands, and dashed cubic Bezier trajectory connectors (`stroke-dasharray: 4 4`).

---

## 5. Media Law: "Dither the World. Never the Face."

- **Artifacts, Websites & Posts:** Process captured images / `og:image` through a crisp **1-bit charcoal Bayer/Floyd-Steinberg dither**. On entry, resolve from coarse-to-crisp stipple over `240ms` (*1-Bit Darkroom Develop*). If no image exists, render a deterministic 1-bit typographic/domain specimen card so alignment never breaks.
- **People (Portraits):** ALWAYS render in **silky-smooth, high-contrast untouched monochrome** (`fade-in` only). NEVER dither a human face.

---

## 6. Core Reusable Primitives (Reuse, Do Not Rewrite)

Always import and compose these existing primitives instead of reinventing them per page:

1. `<CyanotypeMapBloom />` (or `<CobaltStippleCanvas />`) — HTML5 Canvas risograph Archival Cobalt stipple field (`#1B4F9C`, `0.08Hz` drift, damped cursor lantern) paired with a strictly masked, inverted OpenFreeMap cyanotype street-map watermark.
2. `<ArchivalMedia />` / `<ArchivalThumbnail />` — Enforces the 1-bit dither vs. smooth monochrome portrait law with zero outer padding and automatic typographic/specimen fallback.
3. `<HankoSeal />` — Vermilion (`#D9381E`) dry-ink `FL / 01`–`FL / 04` stamp with `140ms` tactile press (`scale 1.03 → 0.94 → 1.0`) and optional Web Audio `180Hz` dry-ink thud (ONLY when the app's `sound` setting is enabled).
4. `<TrajectoryArc />` — Dynamic dashed `#1B4F9C` cubic Bezier SVG path with start/end anchor dots that bends smoothly (`240ms`, `--ease-paper`) to follow active/hovered items.
5. `<FeatherNote />` — Inline hairline feather icon + user note + hover highlighter sweep (`200ms`).

---

## 7. Motion, Keyboard & Accessibility Contract

- **Keyboard-First Navigation:** Every primary surface MUST support crisp keyboard scrubbing (`↑/↓`, `←/→`, `J/K`, `Enter`, `Esc`).
- **Reduced Motion:** Honor BOTH `prefers-reduced-motion: reduce` and the app's `motion` setting by collapsing all spatial travel to `120ms` opacity cross-fades and pausing canvas drift.
- **Audio Restraint:** Never play sound unless the app's `sound` setting is explicitly enabled.

---

## 8. Execution & Verification Gate (Antigravity)

1. **Plan First:** Before editing files, inspect existing routes/bindings and output a concise **Implementation Plan Artifact** (branch name, file touch list, primitives reused, and verification plan). Wait for approval.
2. **Scope Lock:** Touch only the requested page and shared UI primitives. Never modify backend APIs, DB schemas, or `package.json` without asking.
3. **Browser-Agent Audit:** Verify every deliverable at `1440px` and `375px`:
   - Zero drop shadows, zero blue hover borders, zero padded image mats, zero horizontal overflow.
   - 1-bit artifact dither vs. smooth monochrome portrait law enforced.
   - Full keyboard/hover choreography runs at 60fps; reduced-motion mode renders cleanly.
