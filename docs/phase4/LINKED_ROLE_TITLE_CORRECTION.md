# Company-linked single-role title correction

## Live acceptance passed

2026-10-31: the owner explicitly confirmed the new capture belongs to the
existing Edoardo Person. The guarded confirmation writer recorded proof
`ca8d7e7d-4d40-89d5-9353-c8e109dc6a54` for Snapshot
`3dc9a540-d1e4-4ec8-ac94-9c77f91f4cc7` and Person
`5e7ef8e6-d72e-4dd3-8fb0-477dd74e921f`. Read-only inspection verifies the
associated identity state, source link and noticed-Person link. No new Person
was created. The original identity-free parse job was superseded without an
attempt; the identity-bound parse is current.

The approved finite worker processed exactly one new snapshot. Current parse,
index and enrich jobs each succeeded on their first attempt. One normalized
representation (12,082 characters) and a 768-dimensional Artifact embedding
were persisted. No historical capture was selected for processing. The worker
ended after this pass; automatic processing remains paused.

Two recovered role observations were verified through the authoritative
read-only reader, not merely a local extractor return:

| Role quoted from this capture | Codepoint offsets | Observation |
| --- | --- | --- |
| Jury Member (design + dev) | 11457–11483 | 7f0b9b3e-d6b2-854b-8d47-fa9694aecc46 |
| Senior Frontend Developer | 11716–11741 | 990729f0-3b59-8771-8832-ed93390d8e26 |

Checks assert quote = excerpt = role value, exact codepoint slicing of the
persisted representation, derivation fingerprint = current parse head, and
both role facts present on the canonical Person candidate. A diagnostic
Person-only Recall for Senior Frontend Developer returns Edoardo (matched).
The check calls the actual reader/retriever with no semantic or answer provider.
It is a deterministic role retrieval acceptance, not a new natural-language
planner test, owner usefulness grade, current-employment claim or Resurface
ranking acceptance.

Two ambiguous role quotes remain omitted. Artifact inferred Concepts from the
new capture are content architecture, react three fiber and local-first pwa;
they were not promoted into Person facts or reviewed relationships. No employer,
employment date or chronology was asserted by the title correction. The old
deep-tech-context IRRELEVANT grade and all frozen ranking fixtures are retained.

This closes live acceptance for the narrow single-role company-link correction.
Grouped roles and duplicate-title source attribution remain separate limits;
Kat's contextual retrieval failure is not declared resolved. Ranking thresholds
are unchanged. No schema change, historical backfill or legacy Person embedding
refresh was performed. Application tests/build were already passing and no
application code changed during this acceptance pass.

Private evidence: edoardo-owner-confirmation-result.json,
edoardo-fresh-acceptance.json and edoardo-live-reader-acceptance.json in the
ignored calibration cache. Earlier pending sections below record the staged
acceptance history and are superseded by this result.

## Fresh Edoardo receipt found; identity decision pending

2026-10-31: new request `1a41dbd3-ecda-445a-a2f4-c43310640b41` stores Snapshot
`3dc9a540-d1e4-4ec8-ac94-9c77f91f4cc7`, Encounter
`d7be7b2a-a179-4764-a5e9-e3fc38218b13` and profile Artifact
`78ccf595-3397-494d-b2d4-dd097af4cf6d`. Read-only inspection verifies a recorded
content hash, 12,082 normalized characters, and parse queued with zero attempts.
No representation, embedding or field observation has been persisted yet.

The existing source review finds Edoardo Person
`5e7ef8e6-d72e-4dd3-8fb0-477dd74e921f` with confirmation enabled and no conflicts.
Identity is unresolved: the source link exists, but no noticed-Person link or
identity proof. Explicit association confirmation has been requested separately
from the already received Groq/Gemini approval. Prepared processing/confirmation
helpers have not been executed. Provider processing remains paused; no duplicate
Person or historical change has been made, and no live extraction success is
claimed. Await the identity decision before recording the association and
processing this new capture.

## Controlled live acceptance prepared

2026-10-31: the owner explicitly approved configured Groq/Gemini processing for
one fresh Edoardo profile capture only. His historical stored profile remains
excluded from provider export and processing. The rebuilt app was started at
https://localhost:3443 with the existing host allowlist, original activation
window and existing trusted certificate; normal HTTPS health returns 200.
No certificate trust or credential changes were made.

A private app-only launcher keeps the automatic worker paused. After the owner
makes the fresh Save, inspect its exact receipt and Person-review state before
running a finite worker pass bounded to that new snapshot/window. Provider
approval does not itself confirm identity. Use the existing Edoardo Person if
the owner confirms the association; do not create a second Person. A queued
processing message while the worker is paused is expected, not proof of failed
receipt delivery. No fresh acceptance receipt/result is claimed yet.

2026-10-31. Implements the bounded correction justified by the
[two-profile recurrence check](EXPERIENCE_ROLE_RECURRENCE.md).

## Behavior

The old extractor rejected a role title whenever a company link was its
ancestor. LinkedIn can wrap an entire Experience header in that link, including
the title, company label and period. Such a wrapper no longer disqualifies an
otherwise supported single-role header.

The new branch requires the link to be inside the Experience row, its first
paragraph to be the selected title, a separate nonempty company paragraph, and
an explicit English month/year period paragraph in the observed header order.
All header paragraphs must belong to that same row. Media/article/aside/dialog
contexts are rejected. Period text is used only to recognize the row structure;
no dates, chronology, employment or current-role facts are inferred from it.
Unrecognized/localized header structures remain omitted conservatively.

Company-only links and arbitrary multi-paragraph content remain insufficient.
Grouped roles, hidden-content exclusions, unique exact normalized quotes,
identity proofs, locator verification and current derivation checks are retained.
Organization extraction and ranking are unchanged. No role-title/company names
or owner grades are hardcoded in application logic.

## Validation

- Nine new regression tests cover recovery, ordinary unlinked titles, company
  labels, unrelated paragraphs, grouped/nested rows, repeated quotes, hidden
  headers, media/recommendations and row/link containment.
- All 502 tests pass. Application TypeScript check and full production build pass.
- Local replay of the two owner-selected stored captures checks exact codepoint
  quotes without persisting fields, opening SQL or invoking providers.

| Profile | Before | After |
| --- | --- | --- |
| Edoardo | no fields | Jury Member (design + dev); Senior Frontend Developer |
| Kat | Instructional Aide | Instructional Aide |

Kat's GitHub title now reaches the quote check, but is not unique in the captured
representation and is therefore omitted. Her grouped Google DeepMind roles
remain deliberately unsupported. Edoardo's repeated Frontend Developer titles
and Creative Web Engineer quote also remain ambiguous. No first-occurrence
fallback or artificial locator was introduced. This is not a successful live
people-query acceptance, nor a fix for all of Kat's missing evidence.

The initial hidden-header test used an entirely hidden page, which the
normalizer correctly rejected as empty before field extraction. The fixture
was corrected to retain an ordinary visible profile paragraph; hidden role
content is still rejected. All final tests pass.

## Delivery and next boundary

Changes are in lib/retrieval/fields.ts and
scripts/phase3/linked-role-title.test.mjs. No database writes, queue replay,
legacy embedding refresh, historical backfill, owner-label changes, schema
changes or runtime restart were performed for this correction. Existing
fingerprints and immutable evidence remain untouched; no automatic replay or
invalidation of earlier extraction is scheduled. Do not run old jobs simply
to populate the newly supported fields.

Use a fresh intentional Save for live acceptance when the owner next wants
one of these profiles. Identity confirmation and the existing controlled
worker still apply. The owner-approved provider processing scope so far is
the new Kat capture only; Edoardo's historical source was inspected locally,
not sent to providers. No additional Save is necessary to substantiate the
already completed local correction.

The remaining separate priority is row-specific grouped-role extraction and
duplicate-title attribution. Its design must map an explicit role row to exact
normalized offsets and avoid inferred employer/chronology associations.
Lowering the global similarity gate remains withheld. No production retrieval
improvement is claimed until an actual reader acceptance demonstrates it.

Private validation logs and local source replay are retained under the ignored
real-use-calibration-d1 cache: linked-role-tests.log, linked-role-full-tests.log,
linked-role-typecheck.log, linked-role-build.log and linked-role-local-replay.json.
