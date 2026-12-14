# Ranking candidate safety review

Latest safety evidence, 2026-11-04: current baseline returned results fully
owner-graded (51 positive, 11 irrelevant, no unrated appearances). Generic gate
.60 still adds three irrelevant people; alternatives lose known positives or
retain unvalidated length risk. No rule becomes approved from grading completion.
See [current revision 4](CURRENT_QUALIFICATION_COMPARISON.md).

Current follow-up, 2026-11-03: Kat's source-evidence control passed on November
1 without changing ranking. Generic-memory population drift is now corrected,
and current full-scope sketch retrieval still excludes Ray at the existing gate.
Old feature comparisons below remain frozen, not current-corpus re-evaluations.
Threshold/length proposals remain withheld. See [current checkpoint](D1_CURRENT_CHECKPOINT.md).

## Completed people judgments, revision 4

2026-10-30: the owner rated Nivedha Nirmal, Shreya Mathur and Edoardo Lunardi
IRRELEVANT for the deep-tech product-management context. Together with revision
3, the proposed C1R list now has one USEFUL result (Kat), one SOMEWHAT USEFUL
result (Karthikeyan), three IRRELEVANT results and no unrated results.
The additive [revision 4](fixtures/resurface-control-judgments-v4.json) preserves
earlier judgments and qualitative comments without changing notebook facts.

The offline comparison reproduces all nine baseline lists and score assertions.
The threshold-only 0.60 rule recovers both C1R positives but admits all three
judged irrelevant people; the baseline returns no C1R results. Across the nine
contexts, known positive appearances rise from 45/54 to 48/54, while judged
irrelevant appearances rise from 9 to 12. Ray Gunn's EXPECTED BUT MISSING recovery
is counted separately. These are frozen, context-specific results, not a live
end-to-end acceptance or evidence of general ranking quality.

**Decision: withhold the global 0.60 threshold change.** Recovery alone does not
validate contextual precision. Next investigate how the relevant role/context
is represented in supported candidate evidence before proposing a narrow fix.
Do not infer verified roles from these ratings, impose a new hard role filter,
blacklist people, or choose another threshold simply to fit this five-item list.
The existing length adjustment remains withheld and source-keyword halving
remains rejected. Application ranking, database and historical captures are
unchanged.

Reproduce the latest comparison:

    node scripts/retrieval/evaluate-qualification.mjs --with-controls --with-qx-control

The default control judgment revision is now 4. Explicit revisions 1, 2 and 3
remain available to reproduce earlier feedback states.

## Historical partial people judgments, revision 3

2026-10-30: owner explicitly rates Kat Kampf USEFUL and Karthikeyan Selvan
SOMEWHAT USEFUL for the deep-tech product-management context. Exact explanation
for Karthikeyan: works in deep tech but he's a designer. Owner comments for
Nivedha (designer working with founders), Shreya (designer, not product manager)
and Edoardo (design engineer) do not provide standardized relevance grades.
Those three remain UNRATED pending a concise follow-up; no grade is inferred.

The additive [control judgment revision 3](fixtures/resurface-control-judgments-v3.json)
stores two grades and separately marked qualitative comments. It does not edit
Person roles, verified facts, concepts, relationships or notebook observations.
The offline rerun recovers both graded positives with gate 0.60, while three
people admissions remain ungraded. No production threshold is selected on this
partial feedback. Original candidate features and earlier labels are unchanged.

The default --with-controls comparison applies revisions 2 and 3. Use
--control-judgment-revision=2 to reproduce the prior C2-only grades. Mode-only
C1R remains a historical diagnostic fixture; the application's routing was
subsequently corrected without changing its ranking features.

## Original safety comparison

2026-10-30. Offline validation follow-up. No application ranking/configuration,
database, source, embedding, capture or provider change was made.

## Decision: withhold the length-based candidate

The earlier combined rule had promising observed counts but no useful long-source
control. Existing non-profile representations reach 310 tokens (QX), below the
500-token adjustment reference. The only long captured source family remains
the repeatedly saved profile and related Encounters. A rule's generic formula
does not establish generalization when it is exercised by one source family.

A controlled synthetic check now isolates the length factor. Keep semantic
similarity 0.55, source keyword coverage 0.60 and no owner note fixed; append only
the same unmatched filler token. Actual baseline scoring remains qualified at
0.48 for all tested lengths. The offline length adjustment gives:

| Captured tokens | Baseline score | Candidate score | Candidate qualifies |
| --- | ---: | ---: | --- |
| 500 | 0.4800 | 0.4800 | yes |
| 1,500 | 0.4800 | 0.4166 | yes |
| 5,000 | 0.4800 | 0.3774 | no |
| 20,000 | 0.4800 | 0.3537 | no |

This demonstrates a false-negative risk relative to the baseline with all other
features held fixed. It is not a real capture, owner USEFUL judgment, verified
long-document regression or replacement for genuine long-text acceptance. A
strong matching owner note masks the effect; notes are optional under the PRD,
so that does not validate source-only behavior.

Reproduce offline:

    node scripts/retrieval/audit-length-adjustment.mjs

Assertions check actual baseline score invariance, equal scores at the reference
length, the source-only qualification loss at 5,000 tokens, and preservation when
owner-note coverage supplies the same cue. Synthetic text never enters the
database and is not sent to providers. Do not add a production document-length
penalty without stronger evidence; no new genuine article is being forced merely
to complete this diagnostic.

## Length-independent shortcut also fails existing controls

An eighth fixed offline alternative halves source-only keyword credit while
preserving stronger owner-note coverage, independent of source length. No name,
domain or object-type exclusion is used. It nevertheless loses five previously
visible positive appearances in the original six contexts and Bombas in C3.
C2's positive profile is retained, but that does not offset the other losses.
This shortcut is rejected as a production candidate on current evidence.

The experimental rule remains in the offline evaluator for review/reproduction;
it does not change the application's actual scoring function.

    node scripts/retrieval/evaluate-qualification.mjs --with-controls --with-qx-control

All nine frozen baseline lists and production score/qualification checks still
reproduce. Original fixtures/judgment overlays remain unchanged.

## Narrower threshold-only proposal remains separate

Across eight graded contexts (item/context appearances, including historical
fragments; not independent sources), compare:

| Rule | Known positive appearances / 52 | Judged irrelevant appearances | Previously visible positives lost |
| --- | ---: | ---: | ---: |
| Current production baseline | 45 | 9 | 0 |
| Gate 0.60 only | 46 | 9 | 0 |
| Source-only keyword credit halved + gate 0.60 | 43 | 6 | 6 |
| Earlier length/gate candidate | 49 | 5 | 0, but long-source risk unvalidated |

The threshold-only proposal is a different, narrower scope: recover zero-overlap
semantic misses without changing keyword weights or penalizing document length.
It does not solve the existing irrelevant-profile problem. The owner's EXPECTED
BUT MISSING Ray Gunn is recovered separately from graded-positive counts, and
the SOMEWHAT USEFUL vehicle cluster adds the one known positive appearance.

Kat's corrected natural query now selects Person-only Resurface. The frozen
threshold-only diagnostic would return these people:

1. Kat Kampf
2. Karthikeyan Selvan
3. Nivedha Nirmal
4. Shreya Mathur
5. Edoardo Lunardi

Only Kat is an owner-selected desired target for this context. The other four
are not assumed useful from scores, old pattern classifications or unrelated
design-query ratings. Exact context-specific judgments have been requested for
all five, with unfamiliar people left unrated. These are an offline proposed
list, not newly deployed results or verified employment/project claims.

## Next gate

Record the people-list judgments as a separate revision. Evaluate newly admitted
irrelevant/unknown results alongside recovered targets and positive retention
before selecting any production threshold change. Do not silently adopt the
old combined rule merely because it had better aggregate counts. Keep existing
profile relevance, Person source-evidence coverage and historical reconciliation
as separately named issues. Broad calibration/backfill remain paused.
