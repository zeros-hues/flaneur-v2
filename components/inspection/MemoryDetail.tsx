import Link from "next/link";
import { ArtifactSheet } from "@/components/artifact/ArtifactSheet";
import { ProvenanceBlock } from "@/components/provenance/ProvenanceMark";
import type { inspectMemoryTransaction } from "@/lib/inspection/postgres";
import "./inspection.css";

type Detail = NonNullable<Awaited<ReturnType<typeof inspectMemoryTransaction>>["detail"]>;

function observationLayerLabel(layer: string): string {
  if (layer === "user") return "Your words";
  if (layer === "source") return "Source text";
  if (layer === "inferred") return "Inference";
  return "Extracted text";
}

export function MemoryDetail({ detail, query }: { detail: Detail; query: Record<string, string> }) {
  if (detail.kind === "artifact") {
    return <ArtifactSheet detail={detail} query={query} />;
  }

  const page = (key: string, value: string | number) =>
    `/${detail.kind}/${detail.id}?${new URLSearchParams({ ...query, [key]: String(value) })}`;

  return (
    <main className="sheet">
      <article className="sheet__main memory-detail">
        <header className="memory-detail__head">
          <p className="memory-detail__eyebrow">Encounter</p>
          <h1 className="memory-detail__title">Encounter</h1>
        </header>

        {detail.archived && (
          <p className="memory-detail__banner" role="note">
            Archived history. This record is excluded from active retrieval.
          </p>
        )}

        {detail.encounter && (
          <>
            <p className="memory-detail__meta">{detail.encounter.type}</p>
            <p className="quiet small">Stored encounter time: {detail.encounter.occurredAt}</p>
            <p className="quiet small">Historical encounter clocks are not independently verified.</p>
            <p className="quiet small">Recorded in Flaneur: {detail.encounter.recordedAt}</p>
            <h2>Recorded context</h2>
            {detail.encounter.contextText ? (
              <ProvenanceBlock layer="user" label="Recorded context" className="memory-detail__block">
                <pre>{detail.encounter.contextText}</pre>
              </ProvenanceBlock>
            ) : (
              <p className="quiet small">No explicit context was recorded.</p>
            )}
            {detail.encounter.sourceContext && (
              <details className="inspect-details">
                <summary>Recorded source metadata</summary>
                <pre>{detail.encounter.sourceContext}</pre>
              </details>
            )}
            <h2>Recorded object links</h2>
            <ul>
              {detail.links.map((item) => (
                <li key={`${item.id}:${item.relation}`}>
                  <span className="quiet">{item.relation}:</span>{" "}
                  {["person", "artifact", "encounter"].includes(item.kind) ? (
                    <Link href={`/${item.kind}/${item.id}`}>{item.label}</Link>
                  ) : (
                    item.label
                  )}
                  {item.archived && " (archived)"}
                </li>
              ))}
            </ul>
          </>
        )}

        <h2>Original captures</h2>
        {!detail.sources.length && (
          <p className="quiet small">No capture is linked here. Historical backfill remains incomplete.</p>
        )}
        <ul>
          {detail.sources.map((source) => (
            <li key={source.id}>
              <Link href={`/snapshot/${source.id}`}>inspect capture from {source.capturedAt}</Link>
            </li>
          ))}
        </ul>
        {detail.nextSnapshot && <Link href={page("snapshots", detail.nextSnapshot)}>more captures</Link>}

        <h2>Observations and evidence</h2>
        {!detail.observations.length && (
          <p className="quiet small">No observations are recorded directly on this object.</p>
        )}
        <p className="quiet small">
          Your words establish authorship, not external factual verification. Matching a quotation verifies its text,
          not the assertion or association.
        </p>

        {detail.observations.map((observation) => (
          <section key={observation.id} className="memory-detail__obs">
            <ProvenanceBlock
              layer={observation.layer}
              label={observationLayerLabel(observation.layer)}
              caveat={`${observation.active ? "current" : "historical / inactive"} · support ${observation.supportStatus}`}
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
                {evidence.snapshotId && (
                  <Link href={`/snapshot/${evidence.snapshotId}`}>inspect captured source</Link>
                )}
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

        {detail.nextObservation && (
          <Link href={page("observations", detail.nextObservation)}>more observation history</Link>
        )}
      </article>
    </main>
  );
}
