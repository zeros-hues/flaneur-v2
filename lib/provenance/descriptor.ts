// Pure 4-layer truth & provenance descriptor for Flaneur's ink-led editorial system.
// Distinguishes User, Source, Extracted, and Inferred through both colour and explicit text cues.

export type TruthLayer = "user" | "source" | "extracted" | "inferred";

export interface ProvenanceDescriptor {
  layer: TruthLayer;
  defaultLabel: string;
  /** Short typographic mark providing a non-colour visual cue alongside the text label. */
  glyph: string;
  /** True when the content is system-generated and must carry data-generated="true". */
  generated: boolean;
  /** CSS semantic tone class suffix. */
  tone: "signal-red" | "neutral" | "structural" | "ink-blue";
}

export function normalizeTruthLayer(raw: string | null | undefined): TruthLayer {
  if (raw === "user" || raw === "source" || raw === "extracted" || raw === "inferred") {
    return raw;
  }
  return "extracted";
}

export function provenanceDescriptor(rawLayer: string | null | undefined): ProvenanceDescriptor {
  const layer = normalizeTruthLayer(rawLayer);
  switch (layer) {
    case "user":
      return {
        layer,
        defaultLabel: "your note",
        glyph: "▎",
        generated: false,
        tone: "signal-red",
      };
    case "source":
      return {
        layer,
        defaultLabel: "from source",
        glyph: "—",
        generated: false,
        tone: "neutral",
      };
    case "extracted":
      return {
        layer,
        defaultLabel: "extracted",
        glyph: "·",
        generated: false,
        tone: "structural",
      };
    case "inferred":
      return {
        layer,
        defaultLabel: "inferred",
        glyph: "◇",
        generated: true,
        tone: "ink-blue",
      };
  }
}
