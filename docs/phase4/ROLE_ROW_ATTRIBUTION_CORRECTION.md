# Exact row attribution for repeated single-role titles

## Live v2 acceptance passed

2026-11-01: the owner confirmed this fresh capture belongs to existing Edoardo
Person `5e7ef8e6-d72e-4dd3-8fb0-477dd74e921f`. The guarded identity writer
recorded proof `fa17b555-03ca-8a54-be63-67c8b675a251` on Snapshot
`8e0bd082-53d1-4a36-a1ae-19c577a0e55c`. Read-only review confirms associated
state and the noticed-Person link. No Person was created.

Exactly one new Snapshot was selected by the finite approved worker. The
identity-bound parse, index and enrich each succeeded on their first attempt.
The original identity-free parse was superseded without being attempted.
One v2 representation contains 10,527 characters; the source Artifact has a
768-dimensional embedding from this processing. Automatic processing remains
paused after the finite pass. No historical capture was reprocessed.

All five new role observations reach the authoritative Person reader with
extractor/evidence version linkedin-field-evidence-v2 and representation version
linkedin-profile-row-text-v2:profile_page:

| Exact role quote | Codepoint offsets |
| --- | --- |
| Jury Member (design + dev) | 9902–9928 |
| Design Engineer | 9978–9993 |
| Senior Frontend Developer | 10161–10186 |
| Frontend Developer, first distinct row | 10325–10343 |
| Frontend Developer, second distinct row | 10416–10434 |

Checks assert quote = excerpt = role value, exact codepoint slicing, current
derivation fingerprint and presence in Person facts. The two Frontend Developer
observations have different IDs/offsets, rather than collapsing into one
value-only observation or borrowing another occurrence. Diagnostic Person-only
Recall for Design Engineer returns Edoardo and explicitly includes the new v2
observation among its supporting evidence. This check uses the actual
reader/retriever, no planner/answer provider and no semantic override. It is
role retrieval acceptance, not a new usefulness judgment or employment claim.

The fresh capture says Design Engineer where the older replay source said
Creative Web Engineer. An initial private acceptance assertion assumed the old
title and failed. It was corrected against the inspected fresh source; all
exact-locator/version/duplicate assertions were retained. Application code did
not change to accommodate the new wording, and the old capture was not rewritten.

The earlier v1 Snapshot's parser marker, content hash, representation ID/version/
text hash, and parse jobs/currentness exactly match the pre-processing baseline.
This scoped comparison does not claim all database tables are unchanged: the
authorized new capture adds evidence, and its shared Artifact receives the
newest embedding/inferred Concepts as designed. New Artifact inferred Concepts
are design engineering, content architecture and local-first pwa; no inferred
Person facts, employer/date associations or reviewed Concept edges were created.

Live acceptance for version pinning, identity-bound requeue, v2 evidence
persistence, repeated-title locators, new-evidence Recall and v1 preservation
is complete. Existing 515-test/build results remain applicable; no application
code changed during this acceptance. Owner grades and ranking thresholds remain
unchanged. Grouped roles and within-row duplicate titles, including Kat's
unresolved product-role coverage, are separate remaining limits.

Private evidence: edoardo-v2-owner-confirmation-result.json,
edoardo-row-v2-acceptance.json, edoardo-v2-live-reader-acceptance.json,
edoardo-v2-old-profile-before.json and edoardo-v2-old-profile-after.json in the
ignored calibration cache. Pending sections below are historical staging notes
superseded by this acceptance result.

## New v2 receipt delivered; identity confirmation pending

2026-11-01: the local app had stopped between sessions. No new receipt initially
appeared, so the verified app-only runtime was restored with the same trusted
certificate/settings and processing paused. HTTPS health is 200. The queued Save
then arrived without another Save being requested.

New receipt 53fff96f-37a5-4bf2-8337-3eaaac915591 stores Snapshot
8e0bd082-53d1-4a36-a1ae-19c577a0e55c and Encounter
37711110-848a-4575-80e7-3b2355984e12. It correctly pins
linkedin-profile-row-text-v2 and reuses the prior profile Artifact
78ccf595-3397-494d-b2d4-dd097af4cf6d. This is a separate Save with separate
Snapshot/Encounter, not another Person or duplicate source Artifact.

Read-only inspection finds 10,527 normalized characters, content hash present,
parse queued at zero attempts, no persisted new representation and no Person
identity assertion. Existing Edoardo is available for confirmation without
conflict; that capture-specific owner decision has been requested. The existing
Artifact embedding is from prior processing, not proof that the new v2 capture
has been indexed. Provider approval remains valid for this new capture, but
processing is deferred until identity confirmation to avoid an unnecessary
identity-free processing generation.

A read-only baseline of the old v1 Snapshot's marker/hash, representation and
parse jobs was recorded for post-processing comparison. No historical state
was changed. Exact v2 field/evidence and repeated-title verification is prepared;
no live v2 success is claimed yet.

## Fresh v2 live acceptance prepared

2026-10-31: the owner approved processing one additional fresh Edoardo profile
capture with configured Groq/Gemini services. This is distinct from the prior
single-role acceptance capture; it does not authorize historical replay or
unlimited future captures.

The verified app-only runtime and its verified Next child were restarted to
load the rebuilt version. HTTPS health is 200 with normal certificate validation.
Existing host allowlist, activation window, certificate and private settings
were reused. Automatic processing remains paused. No database writes or provider
calls occurred during runtime preparation; a new receipt is still pending.

Next acceptance checks: the new profile Snapshot must pin
linkedin-profile-row-text-v2; its identity-bound parse must retain that pin and
write field/evidence version linkedin-field-evidence-v2. Verify exact row-specific
locators, including distinct occurrences of a repeated title where supported,
and current derivations through the authoritative reader. Confirm old v1
representations remain readable and unchanged. No inferred employment/date
relationships or ranking adjustments are part of this acceptance.

2026-10-31. Implements the single-role extension in
[the row-attribution plan](ROLE_ROW_ATTRIBUTION_PLAN.md). No grouped-role or
ranking change is included. Database data and historical processing were not
modified by this work.

## Source attribution rule

For an explicitly selected single-role Experience title, normalize the complete
original capture and verify that its representation exactly matches the supplied
version, ID, text and hash. Normalize the selected row and title using the same
normalizer. Require:

1. The title belongs to this row and the row contains no grouped-role list.
2. The normalized title equals the extracted field value exactly.
3. The normalized row occurs exactly once in the complete representation.
4. The title occurs exactly once inside that row.
5. Adding the row and title codepoint offsets yields an exact quote in the full
   representation.

This is a conservative refinement of the proposed element-to-output mapping:
unique exact row context supplies the occurrence identity without refactoring
the text normalizer or changing its output. Identical whole rows, repeated
titles inside one row, and row/title text that normalization cannot align stay
omitted. There is no first, last, nearest or semantic string-match fallback.
Some structurally attributable cases still remain unsupported by this bounded
method; they are not silently treated as resolved.

All v2 role fields use this ownership check, including globally unique strings.
That prevents a title whose normalized inline/line-break text differs from its
field value from borrowing a matching topcard quote elsewhere. Hidden content,
grouped headings and unrelated content remain excluded. School/organization
selection and employment/chronology interpretation are unchanged.

Two identical title values on distinct, uniquely anchored rows produce separate
exact locator observations. They do not establish title-employer associations,
employment dates or current roles. The v1 value-based behavior remains unchanged
for older representations.

## Version pinning and processing integration

New profile Saves pin parser/normalizer marker linkedin-profile-row-text-v2.
Its emitted normalized text is identical to v1, but its representation identity
and parse fingerprint are distinct. Its field/evidence contract is
linkedin-field-evidence-v2. Existing profile markers retain v1 fingerprints;
the global v1 normalizer/extractor constants were not replaced.

The capture store, extraction reader/apply checks, captured-source reader and
semantic-input reader recognize both versions. Identity confirmation, creation,
reassignment and rejection preserve the Snapshot's pinned text version when
queuing a parse. No old Snapshot marker/head is upgraded and no historical
job is automatically invalidated or replayed. Post and web version selection
remain unchanged. No schema migration is required.

## Validation

- Thirteen new regression tests; all 515 repository tests pass.
- Application TypeScript check and full production build pass.
- Processor-level test verifies actual extraction on a v2 Snapshot; identity
  confirmation test verifies its requeued fingerprint retains the pin.
- Tests cover repeated topcard text, distinct rows with identical titles,
  identical whole rows, duplicate text within one row, longer-title substrings,
  Unicode/codepoint offsets, inline whitespace, hidden/grouped rows, changed
  source/hash rejection and misleading unique topcard quotes.
- Local replay explicitly opts into v2 in memory; normalized text is unchanged
  and all prior recovered roles are preserved on the three real sources.

| Profile | v1 local roles | v2 local roles |
| --- | ---: | ---: |
| Edoardo | 2 | 5 |
| Karthikeyan | 2 | 5 |
| Kat | 1 | 1 |

Edoardo gains Creative Web Engineer plus two independently located Frontend
Developer observations. Karthikeyan gains Designer, Young Jury and User Experience
Intern. Kat's GitHub title repeats within its own row and remains ambiguous;
her grouped Google DeepMind roles remain unsupported. Her contextual query is
not declared fixed.

A read-only authoritative-reader check against Edoardo's existing live v1
capture still returns its two verified roles and passes diagnostic role Recall.
This verifies legacy compatibility, not live acceptance of the new v2 path.
No saved source text was exported to providers; the only database operations
in this task were read-only inspection and that legacy-reader check.

## Remaining acceptance boundary

The implementation is built locally. The existing running app was not restarted
and no new v2 profile Save has been made. Live v2 SQL persistence, identity
requeue and reader acceptance remain to be verified with a specifically
authorized fresh capture. Existing Groq/Gemini approvals were for particular
Kat/Edoardo captures, not an unlimited future-capture authorization.

Do not reprocess old sources to manufacture live acceptance. Preserve frozen
features and owner judgments; discovery ranking remains unchanged. The next
live check should verify the v2 marker, exact row locators and independently
attributed repeated titles, without claiming a new usefulness judgment.

Private reports are retained in the ignored calibration cache:
row-attribution-local-replay.json, row-attribution-tests.log,
row-attribution-full-tests.log, row-attribution-typecheck.log,
row-attribution-build.log and row-attribution-legacy-reader.log.
