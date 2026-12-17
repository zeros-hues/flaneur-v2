import Link from "next/link";
import type { InspectionPage } from "@/lib/review/inspection";
import { ProvenanceBlock } from "@/components/provenance/ProvenanceMark";

function layerLabel(layer: string): string {
  if (layer === "user") return "Your words";
  if (layer === "source") return "Source text";
  if (layer === "inferred") return "Inference";
  return "Extracted text";
}

export function ObservationEvidence({ observations }: { observations: InspectionPage["observations"] }) {
  return (
    <>
      {!observations.length && <p className="quiet small">No observations are recorded directly on this object.</p>}
      <p className="quiet small">
        Your words establish authorship, not external factual verification. Matching a quotation verifies its text, not
        the assertion or association.
      </p>
      {observations.map((observation) => (
        <section key={observation.id} className="memory-detail__obs">
          <ProvenanceBlock
            layer={observation.layer}
            label={layerLabel(observation.layer)}
            caveat={`${observation.active ? "current" : "historical / inactive"} · ${observation.semanticRole} · support ${observation.supportStatus}`}
          >
            <pre>{observation.bodyText}</pre>
          </ProvenanceBlock>
          {observation.evidence.map((evidence) => (
            <div key={evidence.id} className="memory-detail__evidence">
              {evidence.quote && <blockquote>{evidence.quote}</blockquote>}
              <p className="quiet small">
                {evidence.role} ·{" "}
                {evidence.quoteVerified
                  ? "Quote matches the stored representation."
                  : "Quote support is unavailable or unverified."}
              </p>
              {evidence.snapshotId && <Link href={`/snapshot/${evidence.snapshotId}`}>inspect captured source</Link>}
              {evidence.supportingObservationId && (
                <p className="quiet small">Support references another stored observation.</p>
              )}
            </div>
          ))}
          {observation.reviews.map((review, index) => (
            <p key={index} className="quiet small memory-detail__review">
              {review.decision} · {review.reviewedAt}
              {review.comment && `: ${review.comment}`}
            </p>
          ))}
        </section>
      ))}
    </>
  );
}
