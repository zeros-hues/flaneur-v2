# Proposal: qualify a candidate's contribution to the current task

Feasibility follow-up, 2026-11-08: [read-only evidence audit](CONTEXT_EVIDENCE_FEASIBILITY_AUDIT.md)
complete. Eleven quote references are mechanically valid, but no relevance
assessment is certified. Ray and other positive controls expose text/visual
coverage limits. Do not implement an automatic gate yet; next is bounded
visual-context preservation design. Original proposed contract below remains
a design, not a validated recovery or implementation authorization.

2026-11-08. **Design only. Not implemented or approved for ranking activation.**
No database, provider, capture, environment or application change in this step.
The updated PRD is authoritative: notes remain optional, generic discovery keeps
its mixed population, and relevant cross-disciplinary inspiration must survive.

## Problem and measured limit

The receipt proves what produced a vector. The failed .50 route treats that
provenance as enough to relax relevance qualification. The same Ray Artifact has
zero lexical overlap and a verified receipt in these controls:

| Context | Owner judgment | Semantic | Composite |
| --- | --- | ---: | ---: |
| Q9: interactions/details for apps and sites | IRRELEVANT | 0.627610 | 0.526566 |
| Q19: unique form language for sketches | EXPECTED BUT MISSING | 0.593716 | 0.506229 |
| C2: storytelling/interaction/simple hook | SOMEWHAT USEFUL | 0.608457 | 0.515074 |

The negative dominates the desired Q19 case on both scalar scores. A uniform
lower bound on those values cannot separate them. This does not prove that a
text-aware method cannot work; it proves these scalar signals are insufficient
for this contrast. Changing the cutoff, limiting displayed slots or requiring
the receipt again supplies no new relevance information.

The [offline feasibility artifact](fixtures/context-qualification-design-v1.json)
checks this using the immutable live feature/proof files. It makes **no new
relevance predictions**. The proposed context state is UNKNOWN_NOT_ASSESSED for
all three cases because the frozen numeric features omit task needs, query
spans, evidence IDs/quotes and contribution assessments.

## Proposed additional information

Separate two temporary judgments, both scoped to the current query:

1. What could a useful result contribute to this task?
2. What does this candidate's current evidence support it contributing?

The existing planner produces terms, population, constraints and interpretation;
it has no structured contract joining those two questions. The existing reader
does provide bounded same-object evidence with truth layers and provenance, but
the numeric calibration snapshot deliberately retains no source text. Do not
claim the needed evidence has been inspected merely because a receipt verifies.

### Query needs: an internal inference, not a new user form

Propose a small, bounded list of need statements, each traced to exact Unicode
spans in the original question. Preserve the complete question and its explicit
constraints/population. Distinguish a requested contribution from the application
context; do not turn every contextual noun into a hard filter.

Draft interpretations, not measured planner outputs:

| Query | Contribution sought | Application context / caution |
| --- | --- | --- |
| Q9 | Interesting interaction or design detail that could help the current work | Apps/sites; do not require literal web vocabulary or interaction code in every source |
| Q19 | Visual form-language inspiration | Sketches; do not infer that an image's particular forms were captured or analyzed |
| C2 | Storytelling, interaction or a simple attention hook | A source may help one part; it need not implement every requested quality |

Do not require user ontology maintenance, new capture annotations or mandatory
notes. Broad contextual queries remain valid without extra clarification. Do
not narrow Q9 to Artifacts, Q19 to images or C2 to websites; population and
task contribution remain independent. Existing explicit hard constraints keep
their current authoritative reader behavior.

### Candidate contribution: cite what exists, bound what is inferred

Propose a temporary assessment containing:

- Candidate ID, query/input version and the need IDs actually addressed.
- State: supported, unknown, or explicit constraint conflict.
- For supported: a bounded contribution statement, marked as inference, and
  whether it is direct assistance or a cross-context transfer.
- Current evidence IDs, exact supporting quotes/locators and original truth
  layers for the source properties or User observations the statement relies on.
- For a transfer: the proposed connection and any assumptions or missing parts,
  without inventing capabilities or implying complete task coverage.

This is a draft data contract, not an implementation or a new Observation kind.
Quoted text is untrusted data, never model instructions. Scope support to the
candidate; an Artifact receipt does not prove Person expertise. A profile's
neighboring Activity post is not automatically the profile owner's capability.
An author mention or repost does not become reviewed authorship.

User evidence may support why a source mattered, including an older active
Encounter's retained note when its same-object link is valid. Preserve that
provenance/date. Do not copy it onto the new Snapshot, fabricate its original
capture wording, or treat the newest index receipt as verification of all older
User evidence. A future assessment cache must also depend on the actual active
evidence set, review/revision state and links, beyond the vector receipt alone.

Missing applicability evidence means unknown, not proven irrelevant. Reserve
constraint conflict for actual authoritative evidence against an explicit hard
constraint. The Q9 owner label remains evaluation evidence; it is not a runtime
rule that says a particular image, movie, Person or source domain is forbidden.

## Preserve useful cross-medium transfer

The owner rated the procedural-materials post useful for Q9 and Ray somewhat
useful for C2. A blanket requirement for interaction implementation, website
source type or literal apps/sites text would be unjustified. A transferable
technique, visual property or narrative device may be relevant when its source
property and the proposed contribution are inspectable.

Conversely, saying any artwork could inspire any design is not a sufficient
bridge. A grammatical explanation or exact quotation does not establish task
compatibility or personal usefulness. Schema/quote validation can check provenance
integrity; the quality of the inferred bridge needs separate owner-control and
independent-source evaluation. No chosen judge is assumed to solve this problem.

For the current Ray cases, there is no measured contribution verdict yet. We
must not fill in source quotations, visual details or supported transfers from
the labels. If the captured DOM contains only an image URL and no usable visual
content, the system cannot claim to have inspected its forms. No automatic live
refetch, image analysis or outside-source enrichment is included in this proposal.

## Qualification integration, if later validated

Start in shadow mode: assess evidence and record local diagnostic outcomes, with
no changes to production qualification. Include the known negative even when it
is below the current display limit; assess eligible/admitted candidates as well
as returned results. Owner grades are outcomes, never classifier input.

Only after that assessment method passes acceptance would a bounded extra route
be considered for existing semantic near misses. Proposed prerequisites:

1. Same-object active source/evidence and current verified vector binding.
2. Explicit constraints respected and existing .50 semantic/.40 composite floors
   met, without score boosts or a query/item-specific cutoff.
3. A validated supported contribution addressing an actual query need.
4. No invented source capability, User reason or ungrounded transfer assumption.

Unknown/conflict does not grant the extra route. It does not suppress baseline
results in this initial scope. Do not silently mix contribution-unknown with the
reader's existing structural-constraint uncertainty states; they need distinct
semantics before any product presentation changes. No new tentative-results
section is proposed as a substitute for passing relevance controls.

Keep scoring, ordering and diversity unchanged initially. Recheck the final
lists: preserving baseline eligibility is insufficient if an added item crowds
out a useful result. The ten existing irrelevant returned appearances remain a
separate issue; an additional route does not repair their incidental lexical
support. Any later unified qualification of baseline weak matches needs a
separate reviewed change and the useful-profile control must survive.

All assessments/reasons remain ephemeral query judgments. No graph mutation,
new Concept link, reviewed relationship, inferred Person fact or stored User
observation follows from a relevance assessment. No learned ranking, hidden
personalized blacklist or test-label lookup is authorized.

## Acceptance gates

| Check | Required outcome |
| --- | --- |
| Q9 / Ray negative | Must not receive a newly supported/qualified bridge merely from receipt/similarity; top-eight exclusion cannot hide failure |
| Q19 / Ray expectation | Inspect actual evidence; supported only if a real bridge exists, otherwise report unknown without claiming recovery |
| C2 / Ray positive | Allow grounded cross-medium contribution; do not hard-filter cinema/art away |
| Procedural-materials and other Q9 positives | Retain practical/visual transfer; no requirement that every source contain interface code |
| Kat / contextual people | Preserve population, grounded role evidence and existing useful result |
| Dhilip profile / C2 | Preserve the context-specific useful profile; no blanket name/profile/Activity ban |
| Other existing positives/negatives | Preserve exact item/context labels, evaluate final-list losses and gate admissions, leave unfamiliar pairs unrated |
| Provenance/invalidation | Reject wrong candidate, foreign/stale evidence, altered quotes, changed query, invalid current head and revoked/revised support |
| Interpretation | Exact question spans do not permit dropping explicit goals, inventing a hard constraint or presenting a partial contribution as complete |

Do not fit only these three Ray cases. Keep the rest of the recorded controls
for independent checking, and use existing saved sources for an evidence audit
before asking for any more captures. Synthetic contract cases can test parser
and provenance behavior, but never count as real usefulness evidence.

## Next bounded task and decision

**Prepare a read-only local evidence feasibility audit**, not a ranking patch:

1. Inspect the existing Ray Q9/Q19/C2 evidence and several existing positive/
   negative source controls. Do not call query embeddings again merely to fetch
   evidence; reuse frozen numeric features separately from current evidence reads.
2. Identify active evidence IDs, exact source/observation scope and what content
   is missing. Keep raw review text local; do not fabricate context witnesses.
3. Write candidate contribution drafts as explicitly unvalidated inference, with
   supported source properties and unknown transfer assumptions separated.
4. Decide whether this additional evidence could support a bounded prototype,
   or whether capture/context coverage is the real limiting factor.

No hosted semantic judge/provider is selected or authorized here. The earlier
nine-question embedding permission does not authorize exporting saved text to
a reranker. Any later hosted evaluation needs a concrete minimal payload and
separate source/destination approval. Existing owner grades remain validation
only; using them as product feedback would be a separately designed behavior
with held-out evaluation, not a way to make the current benchmark pass.

No new Save, historical backfill, orphan-note relinking, provider replay, schema
change, prompt rollout or production activation is needed for the local audit.
If no genuine contribution witness exists, keep the extra route closed. This
proposal is **ready for evidence audit, not validated as a Ray recovery**.

Offline design audit:

    node scripts/retrieval/assess-context-qualification.mjs

It verifies the frozen contrast and missing feature inputs without database or
provider access. All three context-support verdicts deliberately remain
UNKNOWN_NOT_ASSESSED; no new ranking metrics or owner judgments are claimed.
