# Proposal: source-bound semantic near-miss qualification

Decision update, 2026-11-08: [real receipt comparison](D1_VERIFIED_RECEIPT_QUALIFICATION.md)
rejects this .50 route for production activation. It recovers two desired
returned appearances, but also newly qualifies the owner-IRRELEVANT Q9 Ray
below the current top-eight cutoff. Provenance mechanism accepted; relevance
gate NO-GO. Original optimistic evidence below is historical, not approval.

Follow-up, 2026-11-04: [receipt validation and decision](D1_INDEX_RECEIPT_VALIDATION.md)
prepares a disconnected contract and 21 tests, with 19 read-only Neon vector
format assertions. Full suite 548 passed. No verified real output receipt exists;
production qualification remains NO-GO. No migration or ranking change.

2026-11-04. **Design and offline experiment only. Not implemented in application
ranking, not approved for deployment, and no database/schema change made.**
Baseline result judgments are complete; no new baseline-rating round is needed.

## Proposed rule

Keep all current qualification, scoring, factual constraints and evidence checks.
For a candidate rejected only by the zero-keyword semantic gate, consider an
additional route if all of the following hold:

1. It has eligible current same-object source evidence and satisfies explicit
   query constraints. Unknown provenance never becomes a fact or relationship.
2. Its semantic vector is durably bound to the current captured representation,
   parse input, owner-note input, model/task and successfully committed index run.
3. The stored vector's output digest still matches that binding; current index
   and parse heads match the receipt's input and no relevant source dependency
   has become inactive.
4. It meets the **existing** semantic noise floor 0.50 and composite floor 0.40.
   No Ray-specific cutoff, global 0.60 gate, extra score boost, object-kind gate,
   document-length penalty, name filter or keyword rewrite is introduced.

Preserve baseline candidate eligibility. Apply the ordinary score ordering,
diversity and eight-result limit afterward; preserving eligibility does not
guarantee preserving a baseline top-eight slot, so positive losses must still
be tested. An unavailable binding fails closed for this additional route.
Ordinary baseline handling of older vectors remains unchanged.

The proposal is object-neutral: any future object with equivalent supported
vector binding could satisfy it. A legacy Person profile vector does not inherit
a receipt from an associated Artifact. Lack of a receipt means unknown support
for this route, not IRRELEVANT. Kat already qualifies under the ordinary rule
through grounded role text; this proposal does not replace that correction.

**Provenance is not relevance.** A binding establishes which input produced
which vector; it does not prove usefulness. The lower noise floor may still
admit weak matches. Owner/context controls and independent validation remain
necessary, even if the receipt mechanism is implemented correctly.

## Metadata audit and feasibility limit

[Receipt audit](fixtures/resurface-index-receipts-v1.json) references the unchanged
746-row fixture by SHA-256. A read-only metadata inspection finds 19 current
capture Artifacts whose active semantic input, current successful index job/run,
stored-vector presence and model match. It exports no source text or vector
values and invokes no providers. Existing Person/Encounter objects are not
assigned Artifact receipts.

The inspected Artifact projection and processing job/run records have no durable
output-vector digest tied to the input. The capture worker writes item_embedding
and embedding_model, while a separate legacy writer in lib/enrich/concepts.ts
can also write itemEmbedding. Thus a current matching job receipt is associated
processing evidence, not proof that the present vector still equals that run's
output. This audit verifies **zero output bindings**. It does not assert that
any vector is actually corrupt or that the existing baseline violates its
contract; the stronger binding is a prerequisite for this proposed extra route.

Do not retroactively label old vectors verified by hashing their current values
and combining them with an earlier input receipt. That would manufacture the
missing historical output provenance.

## Offline result: strict versus explicitly optimistic

The strict experiment requires verified output binding and therefore reproduces
the baseline exactly today. A separate optimistic experiment assumes the missing
binding for the 19 receipt-associated Artifacts solely to test the idea's possible
benefit. It does not count those assumptions as verified provenance.

| Experiment | Known positives / 61 | Judged irrelevant | Unrated | Baseline-visible positives lost | Ray sketch rank | Kat C1R rank |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Current baseline | 51 | 11 | 0 | 0 | absent | 1 |
| Strict source-bound route with available proof | 51 | 11 | 0 | 0 | absent | 1 |
| Receipt-associated optimistic assumption | 52 | 11 | 1 | 0 | 5 | 1 |

Per-context assertions verify zero newly admitted judged-irrelevant items and
zero lost baseline-visible positives in this selected snapshot. Unlike global
0.60, the optimistic rule does not admit the three irrelevant C1R people.
The observed additions are:

- Q19: Ray Gunn, EXPECTED BUT MISSING, rank 5; vehicle instrument-cluster demo,
  already SOMEWHAT USEFUL for this exact sketch context, rank 7.
- C2: one UNRATED Artifact at rank 8, source activity 7513632885782978560.
  No usefulness label or title is invented for it.

All original eight rule comparisons retain their results. The optimistic gain
is one existing positive appearance plus separate expected-missing recovery,
not proof of broad precision or a production-ready result. Existing 11 irrelevant
baseline appearances remain: this proposal does not fix their incidental lexical
support. One counterfactual admission remains unrated, and independent near-miss
cases are still needed. Do not deploy based on these selected counts.

## Required receipt contract before an implementation decision

A proposed processing-only receipt should identify the index run/job, target
object, Snapshot, representation, parse/input fingerprints, exact provider-input
digest, model/task/dimensions, canonical stored-vector output digest, digest
format version and commit time. Keep it separate from Observation truth layers,
Concepts and reviewed relationships. Its absence must never create fake V2
provenance for a legacy source.

Write the vector projection and receipt atomically under the existing current
lease/head checks. Compute the output digest from the actual persisted float32
vector representation, not unrounded provider JSON floats. Specify deterministic
byte order/model/dimension framing. Readback must validate both current input
and output; another writer changing the vector/model, source/notes or current
head must disable only this additional route until a supported new index exists.

Pin a receipt-aware index contract to new captures. Do not globally change old
fingerprints, schedule old inputs, fabricate receipts for old successes, or alter
Concept enrichment merely to add indexing metadata. A new processing receipt
table/version is a **proposal**, not an applied migration. Permanent schema
authorization has not been requested or inferred here.

## Acceptance gates and next bounded work

Before ranking implementation, prepare and review the concrete receipt storage /
writer/readback design and tests. Test atomic rollback, stale leases, wrong target,
changed representation/notes, changed model/dimensions/vector, missing receipt,
duplicate/replayed runs, float32 canonicalization and unchanged legacy fallback.
No permanent database action should precede its concrete review/authorization.

Then test the proposed route offline with real verified bindings, all completed
positive/negative controls, repeated-title evidence and independent near misses.
Judge any new counterfactual results without transferring grades across contexts.
An optimistic receipt association must never satisfy the strict readback check.
Only an explicitly approved fresh capture may establish live proof; no historical
reprocessing or old-source provider export is authorized by this proposal.

The production decision remains **WITHHELD**. The next task is the receipt
contract and feasibility tests, not a silent ranking patch or another baseline
grading loop. The alternative remains to reject this route if the mechanism or
relevance controls do not justify its cost.

## Reproduction

Entirely offline comparison, requiring the frozen receipt audit sidecar:

    node scripts/retrieval/evaluate-qualification.mjs --current-corpus --index-receipt-diagnostic [report-path]

Without the diagnostic flag, the current and historical evaluators are unchanged.
The sidecar hash must match the feature fixture. The metadata auditor's default
invocation opens no connection; explicit --live was used once and refuses to
overwrite its audit. No source, vector or credential is printed.

    node scripts/retrieval/audit-index-binding.mjs

Strict-baseline equality, per-context no-positive-loss/no-new-known-negative
assertions and current/historical baseline regressions pass. Private comparison
evidence is index-receipt-qualification-proposal.json in the ignored calibration
cache. Application code did not change; no new application build is claimed.
