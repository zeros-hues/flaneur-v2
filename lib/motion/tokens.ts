// Semantic motion tokens aligned with docs/Flaneur_Design_Brief_Updated.md
// and docs/micro-interactions.md. Never animate layout properties (height, grid-template-rows).

export const MOTION_DURATION = {
  /** Tier 1 utility: touch press, retracting underline, immediate click response. */
  instant: 120,
  /** Tier 1 utility: hover/focus colour, shared archive link underline grow. */
  utility: 150,
  /** Tier 1 utility: input focus extent, card recede, city emphasis, "kept" fade. */
  soft: 220,
  /** Tier 2 spatial continuity: object-to-object arrival, reading registers. */
  spatial: 320,
  /** Tier 2/reading arrival: answer, observation, empty and error sentences. */
  reading: 400,
  /** Tier 3 discovery: reserved for earned resurfacing and correspondences. */
  discovery: 720,
} as const;

export const MOTION_EASE = {
  arrive: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
  depart: "cubic-bezier(0.55, 0.055, 0.675, 0.19)",
  ink: "cubic-bezier(0.3, 0.1, 0.7, 0.9)",
  draw: "cubic-bezier(0.4, 0, 0.3, 1)",
  rule: "cubic-bezier(0.45, 0, 0.3, 1)",
  color: "linear",
} as const;

/** Reference choreography offsets from docs/micro-interactions.md (spec group). */
export const MOTION_SPEC = {
  inputDraw: 500,
  ruleDraw: 600,
  dissolve: 600,
  typePerChar: 40,
  answerSourcesOffset: 700,
  answerFootOffset: 1350,
  peopleSynthOffset: 80,
  peopleFootOffset: 580,
  mixedRuleOffset: 1500,
  keptHold: 1200,
  coldStagger: 300,
  gapClose: 350,
} as const;
