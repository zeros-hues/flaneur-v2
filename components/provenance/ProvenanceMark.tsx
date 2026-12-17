import type { ReactNode } from "react";
import { provenanceDescriptor, type TruthLayer } from "@/lib/provenance/descriptor";

export interface ProvenanceBlockProps {
  layer: TruthLayer | string;
  label?: string;
  unverified?: boolean;
  caveat?: string | null;
  className?: string;
  children: ReactNode;
}

/** Shared 4-layer editorial provenance container.
 * Distinguishes User (signal-red), Source (neutral rule), Extracted (structural),
 * and Inferred (ink-blue + data-generated="true") with non-colour text cues.
 */
export function ProvenanceBlock({
  layer,
  label,
  unverified = false,
  caveat = null,
  className,
  children,
}: ProvenanceBlockProps) {
  const desc = provenanceDescriptor(layer);
  const classes = ["prov", `prov--${desc.layer}`, className].filter(Boolean).join(" ");
  return (
    <div
      className={classes}
      data-truth-layer={desc.layer}
      data-generated={desc.generated ? "true" : undefined}
    >
      <p className="prov__label">
        <span className="prov__glyph" aria-hidden="true">
          {desc.glyph}
        </span>
        <span>{label ?? desc.defaultLabel}</span>
        {unverified && <span className="prov__caveat">· support unverified</span>}
        {caveat && <span className="prov__caveat">· {caveat}</span>}
      </p>
      {children}
    </div>
  );
}
