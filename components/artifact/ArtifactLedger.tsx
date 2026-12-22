"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProvenanceBlock } from "@/components/provenance/ProvenanceMark";
import type { ArtifactViewModel } from "@/lib/artifact/view-model";
import { playSlipLockClick } from "@/lib/audio/hanko";
import type { AuthorshipPanelPage } from "@/lib/relationships/authorship-panels";
import type { ConceptPanelPage } from "@/lib/relationships/concept-reader";
import type { ProfileRelationshipsPage } from "@/lib/relationships/profile-reader";

type ConceptChoice = {
  subjectId: string;
  conceptId: string;
  label: string;
  kind: "concept" | "topic";
  observationId?: string;
};

type ConceptPending = {
  requestId: string;
  subjectId: string;
  conceptId: string;
  reason: string;
} & (
  | { decision: "confirm"; expectedConcept: { label: string; kind: "concept" | "topic" } }
  | { decision: "reject"; observationId: string }
);

type ConceptQuery = {
  q?: string;
  cursor?: string;
  searchCursor?: string;
  historyEdge?: string;
  historyCursor?: string;
};

function authorshipStatusText(status: string): string {
  if (status === "owner-confirmed") return "Confirmed";
  if (status === "candidate") return "Candidate";
  if (status === "rejected") return "Rejected";
  return "Historical";
}

function profileStatusText(status: string): string {
  if (status === "supported") return "Confirmed";
  if (status === "conflict") return "Conflict";
  if (status === "candidate") return "Candidate";
  if (status === "rejected") return "Rejected";
  return "Historical";
}

/**
 * Flat 2-column hairline-divided `ARCHIVAL LEDGER & PROVENANCE` grid accommodating all 6 artifact records:
 * 1. REVIEWED AUTHORS
 * 2. PROFILE RELATIONSHIPS
 * 3. REVIEWED CONCEPTS
 * 4. ORIGINAL CAPTURES (N)
 * 5. RECORDED ENCOUNTERS
 * 6. OBSERVATIONS & EVIDENCE
 * Zero drop shadows, flat #F5F2EA header strips, inline drawers (zero modals).
 */
export function ArtifactLedger({
  model,
  query,
  onAuthorResolved,
}: {
  model: ArtifactViewModel;
  query: Record<string, string>;
  onAuthorResolved?: (name: string) => void;
}) {
  const id = model.id.toLowerCase();

  // Cell 1: Authorship
  const [authPage, setAuthPage] = useState<AuthorshipPanelPage | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);

  // Cell 2: Profile relationships
  const [profPage, setProfPage] = useState<ProfileRelationshipsPage | null>(null);
  const [profLoading, setProfLoading] = useState(true);
  const [profError, setProfError] = useState("");
  const [profOpen, setProfOpen] = useState(false);

  // Cell 3: Reviewed concepts (+ inline search/confirm/withdraw review workflow)
  const [conceptPage, setConceptPage] = useState<ConceptPanelPage | null>(null);
  const [conceptLoading, setConceptLoading] = useState(true);
  const [conceptBusy, setConceptBusy] = useState(false);
  const [conceptMessage, setConceptMessage] = useState("");
  const [conceptOpen, setConceptOpen] = useState(false);
  const [conceptQ, setConceptQ] = useState("");
  const [conceptChoice, setConceptChoice] = useState<ConceptChoice | null>(null);
  const [conceptReason, setConceptReason] = useState("");
  const [conceptPending, setConceptPending] = useState<ConceptPending | null>(null);
  const conceptWorkingRef = useRef(false);
  const lastConceptQueryRef = useRef("");

  // Cell 6: Inline observation evidence toggle
  const [obsExpanded, setObsExpanded] = useState(false);

  const pageHref = (key: string, value: string | number) =>
    `/artifact/${model.id}?${new URLSearchParams({ ...query, [key]: String(value) })}`;

  const loadAuthorship = useCallback(
    async (cursor?: string) => {
      setAuthLoading(true);
      setAuthError("");
      try {
        const res = await fetch(
          `/api/authorship/artifact/${id}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error("UNAVAILABLE");
        const data = (await res.json()) as AuthorshipPanelPage;
        if (data.kind !== "artifact" || data.id !== id || !Array.isArray(data.items)) {
          throw new Error("INVALID_PANEL");
        }
        setAuthPage(data);
        const confirmed =
          data.items.find((item) => item.status === "owner-confirmed") ?? data.items[0];
        if (confirmed?.personName) onAuthorResolved?.(confirmed.personName);
      } catch {
        setAuthError("Authorship details could not be loaded.");
      } finally {
        setAuthLoading(false);
      }
    },
    [id, onAuthorResolved],
  );

  const loadProfiles = useCallback(
    async (cursor?: string) => {
      setProfLoading(true);
      setProfError("");
      try {
        const res = await fetch(
          `/api/relationships/artifact/${id}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error("UNAVAILABLE");
        const data = (await res.json()) as ProfileRelationshipsPage;
        setProfPage(data);
      } catch {
        setProfError("Profile relationships could not be loaded.");
      } finally {
        setProfLoading(false);
      }
    },
    [id],
  );

  const fetchConcepts = useCallback(
    async (params: ConceptQuery = {}) => {
      const qs = new URLSearchParams();
      if (params.q) qs.set("q", params.q);
      if (params.cursor) qs.set("cursor", params.cursor);
      if (params.searchCursor) qs.set("searchCursor", params.searchCursor);
      if (params.historyEdge) qs.set("historyEdge", params.historyEdge);
      if (params.historyCursor) qs.set("historyCursor", params.historyCursor);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const res = await fetch(`/api/concept-associations/artifact/${id}${suffix}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("UNAVAILABLE");
      const data = (await res.json()) as ConceptPanelPage;
      if (data.kind !== "artifact" || data.id !== id || !Array.isArray(data.items)) {
        throw new Error("INVALID_PAGE");
      }
      lastConceptQueryRef.current = params.q ?? "";
      setConceptPage(data);
    },
    [id],
  );

  const inspectConcepts = useCallback(
    async (params: ConceptQuery = {}) => {
      if (conceptWorkingRef.current) return;
      conceptWorkingRef.current = true;
      setConceptBusy(true);
      setConceptMessage("");
      setConceptChoice(null);
      try {
        await fetchConcepts(params);
      } catch {
        setConceptMessage("Concept relationships could not be loaded. Please try again.");
      } finally {
        conceptWorkingRef.current = false;
        setConceptBusy(false);
        setConceptLoading(false);
      }
    },
    [fetchConcepts],
  );

  const saveConceptDecision = async () => {
    if (!conceptPending || conceptWorkingRef.current) return;
    conceptWorkingRef.current = true;
    setConceptBusy(true);
    setConceptMessage("");
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "review_concept_association",
          payload: conceptPending,
        }),
      });
      if (!res.ok) {
        setConceptMessage(
          res.status === 409
            ? "The association or Concept changed. Cancel and refresh before reviewing again."
            : res.status === 401
              ? "Sign in again before reviewing."
              : "The association could not be confirmed. Retry uses the same decision.",
        );
        return;
      }
      const receipt = (await res.json()) as {
        requestId?: string;
        subjectId?: string;
        conceptId?: string;
        observationId?: string;
      };
      if (
        receipt.requestId !== conceptPending.requestId ||
        receipt.subjectId !== conceptPending.subjectId ||
        receipt.conceptId !== conceptPending.conceptId ||
        typeof receipt.observationId !== "string" ||
        (conceptPending.decision === "reject" &&
          receipt.observationId !== conceptPending.observationId)
      ) {
        throw new Error("INVALID_RECEIPT");
      }
      playSlipLockClick();
      setConceptPending(null);
      setConceptChoice(null);
      setConceptReason("");
      try {
        await fetchConcepts();
        setConceptMessage("Concept association decision recorded.");
      } catch {
        setConceptMessage("Decision recorded. Refresh to inspect the current association.");
      }
    } catch {
      setConceptMessage("The association could not be confirmed. Retry uses the same decision.");
    } finally {
      conceptWorkingRef.current = false;
      setConceptBusy(false);
    }
  };

  useEffect(() => {
    void loadAuthorship();
    void loadProfiles();
    void inspectConcepts();
  }, [loadAuthorship, loadProfiles, inspectConcepts]);

  const primaryCaptureId = model.captures[0]?.id ?? null;

  return (
    <section className="art-ledger" aria-label="Archival Ledger and Provenance">
      <div className="art-ledger__double-rule" aria-hidden="true" />
      <h2 className="art-ledger__heading">ARCHIVAL LEDGER &amp; PROVENANCE</h2>

      <div className="art-ledger__grid">
        {/* ROW 1 — 02 · RELATIONSHIPS: REVIEWED AUTHORS + PROFILE RELATIONSHIPS */}
        <div
          id="artifact-relationships"
          className="art-ledger__cell art-ledger__cell--left"
          data-section="relationships"
        >
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">REVIEWED AUTHORS</h3>
            <button
              type="button"
              className="art-ledger__action"
              aria-expanded={authOpen}
              onClick={() => {
                playSlipLockClick();
                setAuthOpen((o) => !o);
              }}
            >
              {authOpen ? "Close authorship" : "Inspect authorship →"}
            </button>
          </div>
          <div className="art-ledger__cell-body">
            {authLoading && !authPage ? (
              <p className="art-ledger__muted">Loading authorship…</p>
            ) : authError ? (
              <p className="art-ledger__error" role="alert">
                {authError}{" "}
                <button type="button" className="art-ledger__inline-btn" onClick={() => void loadAuthorship()}>
                  Retry
                </button>
              </p>
            ) : authPage && authPage.items.length > 0 ? (
              <ul className="art-ledger__list">
                {authPage.items.map((item) => (
                  <li key={item.id} className="art-ledger__item">
                    <Link href={`/person/${item.personId}`} className="art-ledger__entity-link">
                      {item.personName}
                    </Link>{" "}
                    <span className="art-ledger__status">({authorshipStatusText(item.status)})</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="art-ledger__muted">No reviewed author recorded</p>
            )}

            {authOpen && (
              <div className="art-ledger__drawer">
                <p className="art-ledger__caveat">
                  Explicit owner decisions about saved posts. Profile links and earlier Person
                  associations do not establish authorship.
                </p>
                {authPage && authPage.items.length > 0 ? (
                  <ul className="art-ledger__history">
                    {authPage.items.map((item) => (
                      <li key={item.id} className="art-ledger__history-item">
                        <p className="art-ledger__history-lead">
                          <Link href={`/person/${item.personId}`}>{item.personName}</Link> ·{" "}
                          {item.supportCount} current owner{" "}
                          {item.supportCount === 1 ? "decision" : "decisions"}
                        </p>
                        {item.history.map((proof) => (
                          <div key={proof.id} className="art-ledger__proof">
                            <p className="art-ledger__proof-reason">{proof.reason}</p>
                            {proof.withdrawalReason && (
                              <p className="art-ledger__caveat">
                                Withdrawn: {proof.withdrawalReason}
                              </p>
                            )}
                            <p className="art-ledger__proof-links">
                              <Link href={`/snapshot/${proof.snapshotId}`}>
                                Inspect authorship decision →
                              </Link>
                              {proof.encounterId && (
                                <>
                                  {" · "}
                                  <Link href={`/encounter/${proof.encounterId}`}>
                                    Encounter →
                                  </Link>
                                </>
                              )}
                            </p>
                          </div>
                        ))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  primaryCaptureId && (
                    <p className="art-ledger__proof-links">
                      <Link href={`/snapshot/${primaryCaptureId}`}>
                        Review authorship on captured source →
                      </Link>
                    </p>
                  )
                )}
                <div className="art-ledger__drawer-foot">
                  <button
                    type="button"
                    className="art-ledger__inline-btn"
                    disabled={authLoading}
                    onClick={() => void loadAuthorship()}
                  >
                    Refresh
                  </button>
                  {authPage?.nextCursor && (
                    <button
                      type="button"
                      className="art-ledger__inline-btn"
                      disabled={authLoading}
                      onClick={() => void loadAuthorship(authPage.nextCursor!)}
                    >
                      More authors →
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="art-ledger__cell art-ledger__cell--right">
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">PROFILE RELATIONSHIPS</h3>
            <button
              type="button"
              className="art-ledger__action"
              aria-expanded={profOpen}
              onClick={() => {
                playSlipLockClick();
                setProfOpen((o) => !o);
              }}
            >
              {profOpen ? "Close profiles" : "Inspect profiles →"}
            </button>
          </div>
          <div className="art-ledger__cell-body">
            {profLoading && !profPage ? (
              <p className="art-ledger__muted">Loading profiles…</p>
            ) : profError ? (
              <p className="art-ledger__error" role="alert">
                {profError}{" "}
                <button type="button" className="art-ledger__inline-btn" onClick={() => void loadProfiles()}>
                  Retry
                </button>
              </p>
            ) : profPage && profPage.items.length > 0 ? (
              <ul className="art-ledger__list">
                {profPage.items.map((item) => (
                  <li key={item.id} className="art-ledger__item">
                    <Link href={`/person/${item.personId}`} className="art-ledger__entity-link">
                      {item.personName}
                    </Link>
                    {item.sourceLabel && (
                      <span className="art-ledger__status"> · {item.sourceLabel}</span>
                    )}
                    {item.status !== "supported" && (
                      <span className="art-ledger__status">
                        {" "}
                        ({profileStatusText(item.status)})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : model.legacyPersonId ? (
              <p className="art-ledger__item">
                <Link href={`/person/${model.legacyPersonId}`} className="art-ledger__entity-link">
                  Inspect associated Person →
                </Link>{" "}
                <span className="art-ledger__status">(earlier association)</span>
              </p>
            ) : (
              <p className="art-ledger__muted">No profile relationship recorded</p>
            )}

            {profOpen && (
              <div className="art-ledger__drawer">
                <p className="art-ledger__caveat">
                  Confirmed captured-profile associations. Does not establish authorship or a
                  profile&apos;s current external contents.
                </p>
                {profPage && profPage.items.length > 0 ? (
                  <ul className="art-ledger__history">
                    {profPage.items.map((item) => (
                      <li key={item.id} className="art-ledger__history-item">
                        <p className="art-ledger__history-lead">
                          <Link href={`/person/${item.personId}`}>{item.personName}</Link> ·{" "}
                          {profileStatusText(item.status)}
                        </p>
                        {item.support.map((sup) => (
                          <p key={sup.assertionId} className="art-ledger__proof-links">
                            <Link href={`/snapshot/${sup.snapshotId}`}>Supporting capture →</Link>
                            {" · "}
                            <Link href={`/encounter/${sup.encounterId}`}>Recorded encounter →</Link>
                          </p>
                        ))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  primaryCaptureId && (
                    <p className="art-ledger__proof-links">
                      <Link href={`/snapshot/${primaryCaptureId}`}>
                        Inspect profile links on captured source →
                      </Link>
                    </p>
                  )
                )}
                <div className="art-ledger__drawer-foot">
                  <button
                    type="button"
                    className="art-ledger__inline-btn"
                    disabled={profLoading}
                    onClick={() => void loadProfiles()}
                  >
                    Refresh
                  </button>
                  {profPage?.nextCursor && (
                    <button
                      type="button"
                      className="art-ledger__inline-btn"
                      disabled={profLoading}
                      onClick={() => void loadProfiles(profPage.nextCursor!)}
                    >
                      More profiles →
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ROW 2 — REVIEWED CONCEPTS + 03 · ORIGINAL CAPTURES (N) */}
        <div className="art-ledger__cell art-ledger__cell--left">
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">REVIEWED CONCEPTS</h3>
            <button
              type="button"
              className="art-ledger__action"
              aria-expanded={conceptOpen}
              onClick={() => {
                playSlipLockClick();
                setConceptOpen((o) => !o);
              }}
            >
              {conceptOpen ? "Close concepts" : "Inspect concepts →"}
            </button>
          </div>
          <div className="art-ledger__cell-body">
            {conceptLoading && !conceptPage ? (
              <p className="art-ledger__muted">Loading concepts…</p>
            ) : conceptPage && conceptPage.items.length > 0 ? (
              <div className="art-ledger__tags" role="list" aria-label="Reviewed concepts">
                {conceptPage.items.map((item) => (
                  <Link
                    key={item.id}
                    href={`/concept/${item.conceptId}`}
                    className="art-ledger__tag"
                    role="listitem"
                  >
                    {item.conceptLabel}
                  </Link>
                ))}
              </div>
            ) : (
              <p className="art-ledger__muted">No reviewed concepts yet</p>
            )}

            {conceptOpen && (
              <div className="art-ledger__drawer">
                <p className="art-ledger__caveat">
                  Owner-reviewed conceptual associations and exact reasons. Separate from source
                  hashtags or inferred clusters.
                </p>

                {conceptPage && conceptPage.items.length > 0 && (
                  <ul className="art-ledger__history">
                    {conceptPage.items.map((item) => (
                      <li key={item.id} className="art-ledger__history-item">
                        <p className="art-ledger__history-lead">
                          <Link href={`/concept/${item.conceptId}`}>{item.conceptLabel}</Link> ·{" "}
                          {item.conceptKind}
                        </p>
                        {item.history.map((proof) => (
                          <div key={proof.id} className="art-ledger__proof">
                            <p className="art-ledger__proof-reason">{proof.reason}</p>
                            {proof.withdrawalReason && (
                              <p className="art-ledger__caveat">
                                Withdrawn: {proof.withdrawalReason}
                              </p>
                            )}
                            {proof.withdrawable && (
                              <button
                                type="button"
                                className="art-ledger__inline-btn"
                                disabled={conceptBusy || Boolean(conceptPending)}
                                onClick={() => {
                                  setConceptChoice({
                                    subjectId: item.subjectId,
                                    conceptId: item.conceptId,
                                    label: item.conceptLabel,
                                    kind: item.conceptKind,
                                    observationId: proof.id,
                                  });
                                  setConceptReason("");
                                }}
                              >
                                Withdraw association
                              </button>
                            )}
                          </div>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}

                {conceptPage?.available && !conceptPending && (
                  <form
                    className="art-ledger__concept-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void inspectConcepts({ q: conceptQ });
                    }}
                  >
                    <label htmlFor={`art-concept-q-${id}`} className="art-ledger__field-label">
                      Link an existing Concept
                    </label>
                    <div className="art-ledger__field-row">
                      <input
                        id={`art-concept-q-${id}`}
                        className="art-ledger__input"
                        required
                        minLength={2}
                        maxLength={100}
                        value={conceptQ}
                        onChange={(e) => setConceptQ(e.target.value)}
                        placeholder="Search concepts…"
                        disabled={conceptBusy}
                      />
                      <button type="submit" className="art-ledger__inline-btn" disabled={conceptBusy}>
                        Search
                      </button>
                    </div>
                  </form>
                )}

                {conceptPage && conceptPage.concepts.length > 0 && (
                  <ul className="art-ledger__matches">
                    {conceptPage.concepts.map((concept) => (
                      <li key={concept.id} className="art-ledger__match-row">
                        <Link href={`/concept/${concept.id}`}>{concept.label}</Link>
                        <button
                          type="button"
                          className="art-ledger__inline-btn"
                          disabled={conceptBusy || concept.label.length > 300}
                          onClick={() => {
                            setConceptChoice({
                              subjectId: id,
                              conceptId: concept.id,
                              label: concept.label,
                              kind: concept.kind,
                            });
                            setConceptReason("");
                          }}
                        >
                          + Associate
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {lastConceptQueryRef.current && conceptPage && !conceptPage.concepts.length && (
                  <p className="art-ledger__caveat">No active Concept matched that search.</p>
                )}

                {conceptChoice && !conceptPending && (
                  <form
                    className="art-ledger__concept-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!conceptReason.trim()) return;
                      const shared = {
                        requestId: crypto.randomUUID(),
                        subjectId: conceptChoice.subjectId,
                        conceptId: conceptChoice.conceptId,
                        reason: conceptReason,
                      };
                      setConceptPending(
                        conceptChoice.observationId
                          ? { ...shared, decision: "reject", observationId: conceptChoice.observationId }
                          : {
                              ...shared,
                              decision: "confirm",
                              expectedConcept: { label: conceptChoice.label, kind: conceptChoice.kind },
                            },
                      );
                    }}
                  >
                    <label htmlFor={`art-concept-reason-${id}`} className="art-ledger__field-label">
                      {conceptChoice.observationId ? "Reason for withdrawal" : `Why associate with ${conceptChoice.label}?`}
                    </label>
                    <textarea
                      id={`art-concept-reason-${id}`}
                      className="art-ledger__textarea"
                      required
                      maxLength={2000}
                      rows={2}
                      value={conceptReason}
                      onChange={(e) => setConceptReason(e.target.value)}
                    />
                    <div className="art-ledger__drawer-foot">
                      <button
                        type="submit"
                        className="art-ledger__inline-btn"
                        disabled={conceptBusy || !conceptReason.trim()}
                      >
                        Review decision →
                      </button>
                      <button
                        type="button"
                        className="art-ledger__inline-btn art-ledger__inline-btn--muted"
                        onClick={() => {
                          setConceptChoice(null);
                          setConceptReason("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {conceptPending && (
                  <div className="art-ledger__confirm">
                    <p className="art-ledger__history-lead">
                      {conceptPending.decision === "confirm"
                        ? `Record association with ${conceptPending.expectedConcept.label}?`
                        : "Withdraw this exact association decision?"}
                    </p>
                    <p className="art-ledger__proof-reason">{conceptPending.reason}</p>
                    <div className="art-ledger__drawer-foot">
                      <button
                        type="button"
                        className="art-ledger__inline-btn"
                        disabled={conceptBusy}
                        onClick={() => void saveConceptDecision()}
                      >
                        {conceptBusy ? "Saving…" : "Save decision"}
                      </button>
                      <button
                        type="button"
                        className="art-ledger__inline-btn art-ledger__inline-btn--muted"
                        disabled={conceptBusy}
                        onClick={() => {
                          setConceptPending(null);
                          setConceptChoice(null);
                          setConceptReason("");
                          setConceptMessage("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {conceptMessage && (
                  <p className="art-ledger__status-msg" role="status">
                    {conceptMessage}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          id="artifact-captures"
          className="art-ledger__cell art-ledger__cell--right"
          data-section="captures"
        >
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">
              ORIGINAL CAPTURES ({model.captures.length})
            </h3>
            {primaryCaptureId && (
              <Link href={`/snapshot/${primaryCaptureId}`} className="art-ledger__action">
                Inspect source →
              </Link>
            )}
          </div>
          <div className="art-ledger__cell-body">
            {model.captures.length > 0 ? (
              <ul className="art-ledger__list art-ledger__list--captures">
                {model.captures.map((cap) => (
                  <li key={cap.id} className="art-ledger__item">
                    <Link href={`/snapshot/${cap.id}`} className="art-ledger__capture-link">
                      {cap.dateTime}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="art-ledger__muted">No capture linked</p>
            )}
            {model.nextSnapshot && (
              <p className="art-ledger__more">
                <Link href={pageHref("snapshots", model.nextSnapshot)} className="art-ledger__action">
                  More captures →
                </Link>
              </p>
            )}
          </div>
        </div>

        {/* ROW 3 — 04 · RECORDED ENCOUNTERS + 05 · OBSERVATIONS & EVIDENCE */}
        <div
          id="artifact-encounters"
          className="art-ledger__cell art-ledger__cell--left"
          data-section="encounters"
        >
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">RECORDED ENCOUNTERS</h3>
            {primaryCaptureId && (
              <Link href={`/snapshot/${primaryCaptureId}`} className="art-ledger__action">
                Inspect capture →
              </Link>
            )}
          </div>
          <div className="art-ledger__cell-body">
            {model.encounters.length > 0 ? (
              <ul className="art-ledger__list">
                {model.encounters.map((enc) => (
                  <li key={enc.id} className="art-ledger__item">
                    <Link href={`/encounter/${enc.id}`} className="art-ledger__entity-link">
                      {enc.label}
                    </Link>
                    <span className="art-ledger__status">
                      {" "}
                      · {enc.dateTime}
                      {enc.archived ? " (archived)" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="art-ledger__muted">None recorded</p>
            )}
            {model.nextEncounter && (
              <p className="art-ledger__more">
                <Link href={pageHref("encounters", model.nextEncounter)} className="art-ledger__action">
                  More encounters →
                </Link>
              </p>
            )}
          </div>
        </div>

        <div
          id="artifact-observations"
          className="art-ledger__cell art-ledger__cell--right"
          data-section="observations"
        >
          <div className="art-ledger__cell-head">
            <h3 className="art-ledger__cell-title">OBSERVATIONS &amp; EVIDENCE</h3>
            {model.observations.length > 0 ? (
              <button
                type="button"
                className="art-ledger__action"
                aria-expanded={obsExpanded}
                onClick={() => {
                  playSlipLockClick();
                  setObsExpanded((o) => !o);
                }}
              >
                {obsExpanded
                  ? "Collapse"
                  : `Inspect (${model.observations.length}) →`}
              </button>
            ) : (
              primaryCaptureId && (
                <Link href={`/snapshot/${primaryCaptureId}`} className="art-ledger__action">
                  Inspect source →
                </Link>
              )
            )}
          </div>
          <div className="art-ledger__cell-body">
            {model.observations.length > 0 ? (
              <>
                <ul className="art-ledger__list">
                  {model.observations.slice(0, obsExpanded ? undefined : 2).map((obs) => (
                    <li key={obs.id} className="art-ledger__item">
                      <span className="art-ledger__obs-layer">{obs.layerLabel}:</span>{" "}
                      <span className="art-ledger__obs-snippet">
                        {obs.bodyText.length > 96 && !obsExpanded
                          ? `${obs.bodyText.slice(0, 96).trimEnd()}…`
                          : obs.bodyText}
                      </span>
                    </li>
                  ))}
                </ul>

                {obsExpanded && (
                  <div className="art-ledger__drawer">
                    <p className="art-ledger__caveat">
                      Your words establish authorship, not external factual verification. Matching a
                      quotation verifies its text, not the assertion.
                    </p>
                    {model.observations.map((obs) => (
                      <div key={obs.id} className="art-ledger__obs-detail">
                        <ProvenanceBlock
                          layer={obs.layer}
                          label={obs.layerLabel}
                          caveat={`${obs.active ? "current" : "historical"} · ${obs.recordedDateTime}`}
                        >
                          <p className="art-ledger__proof-reason">{obs.bodyText}</p>
                        </ProvenanceBlock>
                        {obs.evidence.map((ev) => (
                          <div key={ev.id} className="art-ledger__evidence">
                            {ev.quote && (
                              <blockquote className="art-ledger__quote">{ev.quote}</blockquote>
                            )}
                            <p className="art-ledger__caveat">
                              {ev.role} ·{" "}
                              {ev.quoteVerified
                                ? "Quote matches stored representation."
                                : "Quote support unavailable or unverified."}
                              {ev.snapshotId && (
                                <>
                                  {" "}
                                  <Link href={`/snapshot/${ev.snapshotId}`}>Inspect capture →</Link>
                                </>
                              )}
                            </p>
                          </div>
                        ))}
                        {obs.reviewEntries.map((rev, idx) => (
                          <p key={idx} className="art-ledger__caveat">
                            {rev.decision} · {rev.dateTime}
                            {rev.comment ? `: ${rev.comment}` : ""}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="art-ledger__muted">No direct observations</p>
            )}

            {model.nextObservation && (
              <p className="art-ledger__more">
                <Link
                  href={pageHref("observations", model.nextObservation)}
                  className="art-ledger__action"
                >
                  More observations →
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
