# People context evidence diagnosis

## Original Kat contextual control now passes

2026-11-01: after one fresh owner-confirmed grouped-v3 capture, six explicit
grouped titles plus Instructional Aide reach Person retrieval with exact current
locators. The original natural query returns Kat only, with newly supported
product-role text and unchanged similarity/ranking. Old snapshot preserved;
no historical backfill. Earlier no_match findings below remain historical.
See [live acceptance](GROUPED_ROLE_CORRECTION.md).

## Independent recurrence update

2026-10-30: the owner-selected Edoardo saved profile independently reproduces
company-linked title suppression in a local-only current-extractor replay.
This issue is now CONFIRMED RECURRING across two people; grouped-role omission
remains observed only on Kat. A narrow single-role wrapper correction is
justified; no patch or historical writes yet.
See [evidence and bounded correction](EXPERIENCE_ROLE_RECURRENCE.md).

## Confirmed identity acceptance: product-role extraction limits reproduced

2026-10-30 follow-up. The owner replied confirmed. A read-only check still
found no persisted identity decision, so that explicit chat confirmation was
recorded through the existing guarded, idempotent confirmProfileIdentity /
postgresIdentityStore path. Proof `f63ae461-52c2-8f84-98cb-bc1e57c88234` associates
only this Snapshot with the existing Kat Person. No new Person was created.
The new noticed link and associated review state were verified afterward.

A second finite worker pass processed only this new capture's changed identity
fingerprint: parse, index and enrich each succeeded once. The initial and updated
job generations remain in history; six succeeded jobs do not mean six Saves.
The existing provider approval covers this same new capture. Normalized text
is unchanged and reuses its immutable representation. No historical profile
was replayed, and no legacy Person embedding refresh was invoked.

The subject now resolves correctly and exact source-backed Person extraction
produces one field: Instructional Aide, offsets 3828–3846. The authoritative
reader returns that verified role with its Snapshot/locator provenance. It does
not return the product roles as structured evidence. Thus identity confirmation
and field projection work; the remaining loss occurs inside field extraction.

Local inspection of the captured Experience DOM establishes:

| Captured Experience item | DOM condition | Existing extraction behavior |
| --- | --- | --- |
| Google DeepMind | Grouped item containing nested ul; product titles present | Entire item skipped by nested-list guard |
| Blaze | Grouped item containing nested ul; product titles present | Same guard skips item |
| Microsoft | Grouped item containing nested ul | Same guard skips item |
| GitHub / Product Manager III | No nested ul; title paragraph inside company anchor | Role suppressed by closest-company-link guard |
| Instructional Aide | No nested ul; title outside company anchor | Exact role extracted |

The code explicitly documents grouped roles as deliberately unsupported until
row-specific attribution is implemented. This is a confirmed implementation
limit on one independent fresh profile, not a new claim that it recurred on
multiple independent captures. Three groups on one page are not three sources.
Classify observed product-role loss as **ISOLATED, IMPORTANT** for this expected
positive control; broader recurrence remains unmeasured. No corrupted role or
fabricated employer was produced: omission and failed retrieval are the losses.

The actual natural question was rerun with the current planner and read-only
reader. It routes Resurface, Person-only, no factual filters, evaluates 17 people
and returns no_match. Kat remains similarity 0.645926, lexical component 0,
Concept component 0, note-presence component 0.15, composite 0.537556 and rejected
at the unchanged 0.65 zero-overlap gate. The newly extracted Instructional Aide
field does not match this context. Query-only planning/embedding calls sent no
source/history; answer synthesis was disabled. No mode override was used.

### Narrow correction to prepare before another acceptance Save

Target `lib/retrieval/fields.ts` and its extraction contract, not scoring:

1. Identify explicit Experience row boundaries and distinguish a role-title
   element from the organization/logo anchor by structure. A company-linked
   wrapper alone must not turn a genuine title into an organization label.
2. For grouped roles, attribute each title to its own child row. Bind employer
   only where its group/row relationship is unambiguous; do not infer chronology,
   current employment or title-employer pairs merely from co-occurrence.
3. Preserve exact normalized-source codepoint locators and current identity /
   derivation checks. Repeated titles such as Senior Product Manager cannot be
   fixed by choosing the first matching string. Require an unambiguous mapping
   from the row to the representation; otherwise omit with a diagnostic reason.
4. Cover ordinary single roles, company-linked title wrappers, grouped roles,
   repeated titles, hidden/recommended/media content and ambiguous boundaries
   with meaningful regression cases. Preserve the fail-closed cases.
5. Re-evaluate the same people question under unchanged ranking. A positive
   outcome is not promised: manager/management vocabulary, source coverage
   and the existing vector may still limit contextual matching after extraction.

This is a concrete correction proposal, not an implemented patch. The previous
calibration rule still requires independent recurrence or a sufficiently severe
trust/identity/provenance defect before implementation. This one verified
omission does not demonstrate provenance corruption. Review this deliberately
unsupported feature gap or reproduce it on another genuinely desired profile
before expanding extraction behavior. No broad capture batch or backfill begins.

Evidence: ignored kat-owner-confirmation-result.json, kat-post-process-acceptance.json,
kat-experience-dom.json and kat-confirmed-query.json. The saved offline C1R
features/owner labels remain immutable and are not overwritten by this live
acceptance state.

## Fresh Kat capture: processing complete, Person association pending

2026-10-30 acceptance update. Receipt `21a89614-b9f8-4da0-8109-7e429e25b791`
stores Snapshot `7fde724b-adf7-47b0-9bfd-b40881219b8e`, Encounter
`89cbf6d6-7c72-4811-b7c8-32f8cfc89e45` and profile Artifact
`4fece159-b6aa-4280-b146-0ff31dd0148d` from the canonical /in/kkampf/ URL.
This is a new source Artifact with no prior V2 receipt for that Artifact; it is
not evidence of a duplicate Person. No new Person was created by this worker.

The local capture worker had stopped after ECONNRESET, leaving parse queued
with zero attempts. Automatic approval review initially rejected the processing
run because provider export lacked explicit destination approval. The owner
then expressly approved this new capture only for the configured Groq/Gemini
services. A finite existing-worker pass, bounded from this receipt timestamp
and to www.linkedin.com, processed exactly one snapshot: parse, index and enrich
each succeeded on the first attempt. No historical capture was replayed and
no application code/ranking/schema was changed. This finite run ended; a
persistent worker restart is not claimed.

Verified after processing:

- One normalized representation, 4,093 characters, and a 768-dimensional
  `gemini-embedding-001@768` Artifact embedding exist.
- The captured text includes the source's Senior Product Manager wording and
  Google DeepMind Experience material. This is captured source content, not
  an independently verified current employment assertion.
- Artifact inferred Concepts are gemini 3.1 pro, ai studio and gemini 2.5 flash
  image. They are inferred from this profile capture, which includes Featured
  posts; they are not Person role facts or reviewed Concept associations.
- Only the Artifact source link exists. There is no noticed-Person link and no
  identity assertion for this Snapshot. The existing extraction reader returns
  subject null; deterministic extraction therefore returns unresolved with
  zero fields. This is an identity prerequisite, not a demonstrated selector
  failure or missing quote in the role extractor.
- The existing source review reader reports supported/available, no conflicting
  association, and finds the existing Kat Person
  `5f82b2ab-8269-4f8e-a649-ce40e2f62041` with confirmation enabled.

Next owner action: open the local captured-source page at
`/snapshot/7fde724b-adf7-47b0-9bfd-b40881219b8e`, review person association,
search Kat Kampf, select the existing person, then confirm person association
and confirm identity. This records the explicit owner identity assertion the
current flow requires; a matching URL alone does not create it automatically.
Do not create another Person. After confirmation, run only this new Snapshot's
updated parse/semantic work, inspect exact role locators and current derivations,
then repeat the original people query. The provider approval remains scoped to
this new capture. No retrieval success is claimed before those checks.

Original and post-processing private reports are retained separately as
kat-local-acceptance.json and kat-post-process-acceptance.json in the ignored
calibration cache. The local-only verification itself used read-only SQL and no
provider calls; ordinary worker processing performed the approved new writes.

## Original offline diagnosis

2026-10-30. Offline inspection of the frozen C1R control, completed owner
judgments and current retrieval code. No application code, ranking setting,
database, source, embedding or provider was changed. The diagnostic script is
new; it does not implement a retrieval correction.

## Finding

All five graded people have only legacy owner notes in the saved reader output,
no structured facts, zero query-word overlap and no qualifying Concept boost.
Each receives the same 0.15 note-presence component. Differences in composite
scores therefore come entirely from the profile-vector similarity component.
More notes do not multiply the boost: Kat's two notes receive the same boost as
the single note on each other person.

| Person | Owner grade in this context | Similarity | Composite | Structured facts |
| --- | --- | ---: | ---: | ---: |
| Kat Kampf | USEFUL | 0.645926 | 0.537556 | 0 |
| Karthikeyan Selvan | SOMEWHAT USEFUL | 0.611194 | 0.516716 | 0 |
| Nivedha Nirmal | IRRELEVANT | 0.608765 | 0.515259 | 0 |
| Shreya Mathur | IRRELEVANT | 0.608739 | 0.515244 | 0 |
| Edoardo Lunardi | IRRELEVANT | 0.600819 | 0.510491 | 0 |

The unchanged zero-overlap gate rejects all five. Lowering it to 0.60 admits
all five. It changes admission, without adding any role-sensitive signal.
The frozen control has 17 people, below the semantic top-25 limit; a top-k
population cutoff does not explain Kat's absence in this diagnostic.

This confirms a lack of role/context support in the available C1R evidence.
It does not establish that the stored profile vectors are incorrect, identify
their exact historical input, or prove that role extraction failed on these
old captures. It is not a fresh inspection of the database. Kat's later actual
reader acceptance independently recorded the same notes and rejection score.

## Where the signals come from

- `postgres-semantic.ts` compares the query with `person.profile_embedding`.
  Similarity is an ephemeral discovery signal, not a quoted role assertion.
- The legacy `enrich/synthesis.ts` writer can embed a generated synthesis using
  profile material, roles and posts. Reading that code does not establish the
  exact input or freshness of any already stored vector. Do not replay it here.
- `reader.ts` builds evidence from observations, their locators, current
  derivations, Encounters and legacy notes. It does not silently turn the old
  Person headline or role projection into verified candidate facts.
- `postgres-reader.ts` joins structured role/organization values through
  observations. Existing role-table values alone do not supply that evidence.
- `scoring.ts` combines similarity, lexical coverage, note presence and Concept
  similarity. There is no separately supported role/context matching component.
  With these five candidates the latter three components cannot distinguish
  useful product-management context from an irrelevant neighboring discipline.

## Smallest next diagnostic

Use one intentional fresh Save of the owner's already selected Kat profile:
https://www.linkedin.com/in/kkampf/. An owner note is optional; do not prescribe
a product-management keyword note merely to make the control pass.

Inspect the new receipt before evaluating another ranking rule:

1. Confirm identity resolves to the existing canonical Kat Person, with a new
   Snapshot/Encounter and no invented identity or historical relinking.
2. Inspect normalized profile content and identity proof. Check whether visible
   Experience entries include the role/context the owner meant.
3. Check exact field quotes, locator offsets, derivation fingerprint and current
   processing head. Record omitted or ambiguous fields. The current extractor
   deliberately omits grouped roles; do not assume a new Save will supply them.
4. Confirm which supported role/organization observations actually reach Kat's
   candidate evidence and whether she gains lexical context support. Full
   captured-source text attaches to Artifact/Encounter, not automatically to
   Person; a new profile Artifact is not by itself Person role evidence.
5. Repeat the same natural people question through the actual planner/reader.
   Preserve owner grades for all five; any newly returned items need judgments.
   Report the observed vector/source state rather than triggering a legacy
   profile-embedding refresh. No ranking change is part of this acceptance.

Only if that fresh profile demonstrates a missing or rejected supported field
should a narrow extraction/identity/evidence-projection fix be proposed at the
observed failing layer. If adequate supported fields reach the candidate and
contextual precision is still poor, evaluate a role/context-aware ranking
proposal separately. Neither outcome is established yet.

Keep the global 0.60 gate withheld. Do not choose a new threshold around these
five names, introduce a hard product-manager filter from an inspiration query,
promote owner relevance feedback to job facts, or rewrite historical captures.
Karthikeyan's SOMEWHAT USEFUL grade also shows that job-title equality is not
the owner's sole usefulness criterion.

## Reproduction and checks

Public feature audit, using explicitly synthetic generic notes only to reconstruct
the scorer's already recorded zero-overlap/note-presence inputs:

    node scripts/retrieval/audit-people-context-evidence.mjs

Private cached-reader audit, if the ignored local diagnostic still exists:

    node scripts/retrieval/audit-people-context-evidence.mjs --evidence-cache node_modules/.cache/flaneur/real-use-calibration-d1/positive-person-diagnostic.json

Both modes check actual production score calculations, baseline rejection and
0.60 admission for all five. Cached mode additionally checks the exact frozen
similarities, zero structured facts and exclusively legacy-note evidence.
Synthetic notes never enter the database or owner judgments. Neither mode
loads environment configuration or calls SQL/providers. Both modes passed.

See [completed judgments](RANKING_SAFETY_REVIEW.md) and
[routing correction and actual reader acceptance](PEOPLE_QUERY_ROUTING_CORRECTION.md).
