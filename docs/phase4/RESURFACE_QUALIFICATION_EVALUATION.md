# Frozen Resurface qualification comparison

Safety follow-up, 2026-10-30: the earlier best-count length candidate is withheld
after a source-only length sensitivity risk check. A length-free source-keyword
shortcut loses known positives and is rejected. Threshold-only recovery is a
separate proposal awaiting judgments on new people admissions. The original
counts below remain historical comparison results, not production approval.
See [safety review](RANKING_SAFETY_REVIEW.md).

Coverage follow-up, 2026-10-22: [positive-control audit](RESURFACE_CONTROL_COVERAGE.md)
confirms zero positively judged Person/profile controls and zero captured
non-profile Artifacts above the 500-token reference length. The length adjustment
is exercised by one repeatedly captured profile family. This is a material
generalization limit; no production rule is selected. Genuine owner queries for
the missing controls have been requested.

## Judgment revision 2

2026-10-22: owner explicitly rated both new offline admissions SOMEWHAT USEFUL:
Obeny AI / Rune Labs for Q13 unique design language, and Rive City for Q15
highly detailed UI/motion. These are stored in the additive
[revision 2 overlay](fixtures/resurface-judgments-v2.json); original candidate
features and all revision 1 labels remain unchanged. No cross-context transfer.

The default offline command now applies revision 2. Reproduce the initial
comparison below with --judgment-revision=1. There are now 47 judgments: 29
USEFUL, nine SOMEWHAT USEFUL, eight IRRELEVANT, one EXPECTED BUT MISSING.

| Revision 2 comparison | Known positives returned / 38 | Judged irrelevant returned | Unrated returned | Baseline-visible positives lost | Ray Gunn sketch rank |
| --- | ---: | ---: | ---: | ---: | ---: |
| Current baseline | 31 | 8 | 7 | 0 | absent |
| Combined long-source/gate candidate | 35 | 5 | 7 | 0 | 5 |

The two additional positive labels account for the increase from 33 to 35
observed positive appearances in the candidate rule. Rankings and scores did
not change; this is additional owner evidence, not another tuning iteration.
Ray Gunn recovery remains separately counted as EXPECTED BUT MISSING. All
seven alternatives were rerun; the combined candidate remains promising,
with the same three profile-context mismatches and no positive people-query
controls. No production rule selected or deployed. Steps 2–4 of the original
next gate below remain open; step 1 is complete.

## Initial comparison, judgment revision 1

2026-10-22. The next diagnostic evaluation step is complete. No application
scoring/configuration, reader, source extraction, stored embedding, database
record or deployed runtime was changed. Candidate rules remain offline.

## Reproducible evidence

[Frozen feature fixture](fixtures/resurface-qualification-v1.json) contains the
six reviewed requests, 80 candidates per request, scoring features and 45 explicit
item/context judgments. It contains no raw captured source, embedding vectors
or credentials. Source URLs omit query strings/fragments. Candidate scores and
evidence-derived features come from the frozen 2026-10-22 diagnosis. Missing
author metadata was read from Neon in a read-only transaction; this is ranking
metadata used by existing diversity, not a new reviewed authorship claim.

Run entirely offline from the repository root:

    node scripts/retrieval/evaluate-qualification.mjs

An optional output path writes the full per-context report. The evaluation does
not read .env, connect to a database or call providers. It verifies feature
scores/qualification against the actual production scorer for all 480 rows and
reproduces all six recorded baseline top-eight lists using actual production
diversity and ranking metadata. This improves on the earlier pre-diversity
threshold-only sketch experiment.

Labels remain scoped to the exact item/context. There are 29 USEFUL, seven
SOMEWHAT USEFUL, eight IRRELEVANT and one EXPECTED BUT MISSING judgments.
The owner's Q7 wording not much useful has no standardized grade and remains
unrated; silence and scores are never converted into ratings. The latest
instrument-cluster/sketch judgment is SOMEWHAT USEFUL. Ray Gunn's expected
omission is measured separately, not relabeled USEFUL.

These are historical owner judgments applied to a frozen current corpus; they
are not new owner reviews of every rerun. Six related contexts from one owner
are a diagnostic set, not a held-out generalization benchmark. Historical
fragments remain separate rows, including both owner-rated Obeny rows in Q15.

## Alternatives and results

Counts below are item/context appearances across six returned lists, not unique
sources. Known positive means explicitly USEFUL or SOMEWHAT USEFUL. Baseline
already omits five of the 36 known positives in this frozen corpus. No precision
estimate is made for unrated results or the entire unjudged population.

| Offline rule | Known positives returned / 36 | Judged irrelevant returned | Unrated returned | Previously visible positives lost | Ray Gunn sketch rank |
| --- | ---: | ---: | ---: | ---: | ---: |
| Current baseline | 31 | 8 | 7 | 0 | absent |
| Only lower zero-overlap gate to 0.60 | 32 | 8 | 7 | 0 | 5 |
| Require 60% keyword coverage to relax the 0.65 semantic gate | 30 | 4 | 9 | 2 | absent |
| Owner-note keyword credit only, gate 0.60 | 27 | 5 | 15 | 6 | 4 |
| Reduce long-source keyword credit, retain gate 0.65 | 32 | 5 | 9 | 0 | absent |
| Reduce long-source keyword credit, gate 0.60 | 33 | 5 | 9 | 0 | 5 |
| Remove keyword score contribution, gate 0.60 | 26 | 5 | 16 | 7 | 3 |

The long-source diagnostic formula applies generically when source coverage
accounts for all baseline keyword coverage and owner-note coverage is weaker:

    adjustedCoverage = max(ownerCoverage,
      baselineCoverage * sqrt(min(1, 500 / sourceTokenLength)))

sourceTokenLength is the longest individual source evidence token count, not a
sum over repeated Snapshots. Short sources keep their credit. No name, object
type, URL/domain, topic or source is manually excluded. The 500-token reference
and 0.60 gate are experimental constants, not calibrated product defaults. They
were fixed for this comparison; no hidden parameter search selected an optimum.
This formula can also penalize useful long documents, which needs independent
validation before production use. The stricter-anchor alternative is a separate
qualification experiment; it does not implement phrase understanding.

## Best observed candidate and remaining errors

The combined long-source/gate alternative has the strongest observed tradeoff
on these labels: it preserves all 31 baseline-visible known positives, adds one
previously rated useful source and the SOMEWHAT USEFUL vehicle cluster, and
recovers EXPECTED BUT MISSING Ray Gunn. It removes the irrelevant profile from
Q11/Q13/Q15, while retaining it in Q7/Q9/Q19. It is a candidate for further
evaluation, not a validated global correction.

| Context | Profile rank, baseline → candidate | Newly entering top-eight |
| --- | --- | --- |
| Motion/brand design, Q7 | 2 → 7 | none |
| Interactions/details, Q9 | 1 → 4 | none |
| Simple interesting design language, Q11 | 3 → absent | Brik.space kitchen-order-printer post, previously owner USEFUL in Q11 |
| Unique design language, Q13 | 7 → absent | Obeny AI / Rune Labs, UNRATED for this context |
| Highly detailed UI/motion, Q15 | 6 → absent | Rive City, UNRATED for this context |
| Sketch form language, Q19 | 2 → 3 | Ray Gunn rank 5; vehicle cluster rank 7 |

Q19 still has three owner-rated irrelevant results: the profile, WILDY RIFTIAN
and Shreya Mathur. The rule does not solve those mismatches. New admissions are
not assumed good from improved aggregate counts. Targeted owner judgments for
the Q13 Obeny and Q15 Rive City additions have been requested. No label is
transferred from the same source being useful for another question.

## Decision and next gate

Do not deploy the lower gate by itself; it does not reduce the observed
irrelevant results. Do not choose owner-only or semantic-only ranking merely
because Ray Gunn rises: both lose several known positive results. Retain the
combined candidate for bounded evaluation, with two unresolved new-result
judgments and three remaining profile-result mismatches made explicit.

Before implementing a production rule:

1. Record the two requested item/context judgments and rerun the frozen
   comparison as a separately versioned judgment revision.
2. Add genuine positive people/profile-query controls and a useful long-form
   article/project control. Current labels cannot establish that a generic
   length adjustment preserves those cases. Use owner-selected real content;
   no forced source collection or inferred ratings.
3. Inspect the remaining Q7/Q9/Q19 mismatches and compare bounded evidence
   specificity alternatives. Avoid hardcoded profile suppression or thresholds
   fitted to this single expected result.
4. Select a narrow rule only if positive retention, irrelevant admissions and
   explicit expected-result recovery are acceptable together. Then implement
   separate regression and natural-query acceptance checks before rollout.

This evaluation adds no new Saves and does not change the ten independent D.1
source count. Recall correction and repost identity/duplicate acceptance stay
complete. Ordinary collection/backfill remain stopped; historical reconciliation
and note-embedding policy are separate work.
