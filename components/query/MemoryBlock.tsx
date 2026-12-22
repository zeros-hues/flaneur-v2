import Link from "next/link";
import { ProvenanceBlock } from "@/components/provenance/ProvenanceMark";
import type { MemoryBlock as MemoryResult } from "@/lib/query/memory";
import { TrajectoryChronology } from "../inspection/TrajectoryChronology";
import { ms } from "./timing";

function evidenceLabel(evidence: MemoryResult["items"][number]["evidence"][number]): string {
  if (evidence.provenance?.trajectory) {
    return "Your reviewed trajectory — explicit owner claim, not independently verified";
  }
  if (evidence.provenance?.relationship) {
    const rel = evidence.provenance.relationship;
    if (rel.predicate === "associated_with_concept") {
      return "Your reviewed Concept association — interpretation, not a source mention";
    }
    if ("organisationId" in rel) {
      return "Your reviewed education/employment assertion — not independently verified";
    }
    if (rel.predicate === "authored_by") {
      return "Your reviewed authorship decision — not independently verified";
    }
    return "Your reviewed profile association — not independently verified";
  }
  if (evidence.layer === "user") {
    return evidence.provenance?.legacyNoteId ? "Earlier saved words" : "Your words / confirmation";
  }
  if (evidence.layer === "inferred") return "Inferred";
  if (evidence.layer === "source") {
    return evidence.provenance?.representationId ? "Captured source text" : "Source text";
  }
  return "Extracted text";
}

export function MemoryBlock({ block, at }: { block: MemoryResult; at: number }) {
  return (
    <section className="q-people" style={ms(at)} aria-label="Memory matches">
      {block.state === "clarification" && (
        <ul className="q-evidence-stack">
          {block.questions.map((question, index) => (
            <li key={index} className="quiet small">
              {question}
            </li>
          ))}
        </ul>
      )}
      {block.state === "unavailable" && (
        <p className="q-empty" role="alert">
          Your saved trail is unavailable. Please try again.
        </p>
      )}
      {block.state === "no_match" && (
        <p className="q-empty">Nothing in your saved trail matches this yet.</p>
      )}
      {block.state === "insufficient_population" && (
        <p className="q-empty">There isn’t enough repeated evidence in your trail yet to trace a pattern.</p>
      )}

      {block.patterns && block.patterns.length > 0 ? (
        <div className="q-reflect-patterns">
          {block.patterns.map((pattern) => (
            <article key={pattern.id} className="q-pattern">
              <header className="q-pattern__head">
                <p className="q-pattern__kicker">Shared pattern</p>
                <h3 className="q-pattern__title" data-generated="true">
                  {pattern.observationCopy}
                </h3>
                <p className="q-pattern__count">
                  {pattern.supportingPeopleCount} of {pattern.totalPopulation} people
                </p>
              </header>
              <ol className="q-people__list">
                {pattern.supportingPeople.map((person) => (
                  <li key={person.personId} className="q-person">
                    <div className="q-person__id">
                      <Link href={`/person/${person.personId}`} className="q-person__name">
                        {person.personName}
                      </Link>
                      {person.headline && <p className="q-person__headline">{person.headline}</p>}
                    </div>
                    <ul className="q-pattern__signals">
                      {person.signals.map((sig, idx) => (
                        <li
                          key={idx}
                          className={`q-pattern__signal${sig.supportKind === "owner_authored_note" ? " q-pattern__signal--user" : ""}`}
                        >
                          {sig.supportKind === "owner_authored_note" ? (
                            <span>Reason: {sig.value}</span>
                          ) : sig.supportKind === "structured_fact" ? (
                            <span>
                              Structured {sig.label.toLowerCase()}: {sig.value}
                            </span>
                          ) : sig.supportKind === "reviewed_fact" ? (
                            <span>Reviewed fact: {sig.value}</span>
                          ) : (
                            <span>
                              {sig.label}: {sig.value}
                            </span>
                          )}
                          {sig.detail && <p className="quiet small">{sig.detail}</p>}
                          {sig.provenance?.legacyStatus === "legacy_unverified" && (
                            <p className="quiet small">
                              Earlier saved role text; domain classification is inferred, not reviewed proof.
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      ) : (
        <ol className="q-people__list">
          {block.items.map((item) => (
            <li key={item.id} className="q-person">
              <div className="q-person__id">
                <Link href={`/${item.kind}/${item.id}`} className="q-person__name">
                  {item.label}
                </Link>
                {item.retrievalReason && (
                  <p className="q-reason">
                    <span className="q-reason__headline">{item.retrievalReason.headline}</span>
                    {item.retrievalReason.conceptBridge && (
                      <span className="q-reason__detail">· {item.retrievalReason.conceptBridge}</span>
                    )}
                  </p>
                )}
              </div>

              {item.uncertain && (
                <p className="quiet small">Some requested details could not be confirmed from stored evidence.</p>
              )}

              <div className="q-evidence-stack">
                {item.evidence.map((evidence) => (
                  <ProvenanceBlock
                    key={evidence.id}
                    layer={evidence.layer}
                    label={evidenceLabel(evidence)}
                    unverified={!evidence.verified}
                  >
                    <p className="prov__body">{evidence.text}</p>
                    {evidence.provenance?.trajectory && (
                      <div>
                        <p className="small">
                          <Link href={`/concept/${evidence.provenance.trajectory.from.id}`}>
                            {evidence.provenance.trajectory.from.label}
                          </Link>{" "}
                          →{" "}
                          <Link href={`/concept/${evidence.provenance.trajectory.to.id}`}>
                            {evidence.provenance.trajectory.to.label}
                          </Link>
                        </p>
                        <TrajectoryChronology
                          value={evidence.provenance.trajectory.chronology}
                          order={evidence.provenance.trajectory.order}
                        />
                      </div>
                    )}
                    {evidence.provenance?.relationship &&
                      evidence.provenance.relationship.predicate === "associated_with_concept" && (
                        <p className="quiet small">
                          Concept: {evidence.provenance.relationship.conceptLabel}
                        </p>
                      )}
                    {evidence.provenance?.relationship && "organisationId" in evidence.provenance.relationship && (
                      <p className="quiet small">
                        {evidence.provenance.relationship.predicate === "educated_at" ? "Studied at" : "Worked at"}{" "}
                        {evidence.provenance.relationship.organisationLabel}
                        {evidence.provenance.relationship.fieldOfStudy &&
                          ` — ${evidence.provenance.relationship.fieldOfStudy}`}
                      </p>
                    )}

                    <div className="q-evidence-links">
                      {evidence.provenance?.sourceUrl && (
                        <a href={evidence.provenance.sourceUrl} target="_blank" rel="noopener noreferrer">
                          original source
                        </a>
                      )}
                      {evidence.provenance?.snapshotId && (
                        <Link href={`/snapshot/${evidence.provenance.snapshotId}`}>captured source</Link>
                      )}
                      {evidence.provenance?.encounterId && (
                        <Link href={`/encounter/${evidence.provenance.encounterId}`}>encounter</Link>
                      )}
                      {item.kind === "person" && (
                        <Link
                          href={`/person/${item.id}${evidence.provenance?.legacyNoteId ? `#legacy-note-${evidence.provenance.legacyNoteId}` : ""}`}
                        >
                          inspect memory
                        </Link>
                      )}
                    </div>
                  </ProvenanceBlock>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
