# QX bounded control capture

## C3 judgment revision 2

2026-10-22: all eight actual results explicitly rated. Four USEFUL (Zumtobel,
QX, Bombas, Obeny AI), three SOMEWHAT USEFUL (Brik.space, design-at-the-finish
post, moodboarding/stylescaping), one IRRELEVANT (Dhilip profile). No expected
omission was supplied; completeness is not inferred. Labels are preserved in
the additive [C3 judgment overlay](fixtures/resurface-qx-judgments-v2.json).
Dhilip's C2 storytelling USEFUL judgment remains unchanged in its own context.

All seven offline rules were rerun. The combined length/gate candidate retains
all seven C3 positive items, keeps QX third and removes the irrelevant profile
from the top eight. Its replacement at rank eight is an unrated legacy Artifact
with URL /feed/update/urn:li:activity:7510567889070989313/ and current reader note
Inspiring. Do not label this replacement useful without a context-specific owner
judgment. No positive loss, but not a fully judged improved result set.

Across eight graded contexts, descriptive totals are baseline 45/52 known positive
appearances and nine irrelevant, versus candidate 49/52 and five irrelevant;
candidate retains every baseline-visible positive. These are item/context counts,
including historical fragments, from frozen populations of different recorded
dates; not independent generalization or precision estimates. C1R Kat is an
ungraded expected target and is excluded. C3 still has only 310 captured tokens,
so long-source protection remains untested. Production ranking is unchanged.

The default --with-qx-control evaluation applies this judgment revision. Use
--qx-judgment-revision=1 to reproduce ungraded C3 without changing frozen features.

## Capture and initial acceptance

2026-10-22. Owner intentionally saved https://andwalsh.com/work/all/qx/ after
the source/host check. This is one genuine new source, so the independent D.1
source count increases from ten to eleven; it is not an acceptance repeat.
Broader ordinary collection and historical backfill remain paused.

## Receipt, identity and processing

- Receipt f36a1e72-20b3-4dfa-a71c-921dff8e4294, received 02:59:14.009Z.
- Artifact 4839c7ec-4cbc-4fd2-b453-0109a4b67aff; exact QX page URL.
- Snapshot cabe6b86-5c93-42c1-a8aa-29144177d1de.
- Encounter 6e4aa89a-a954-4e4b-b040-8531808fa0d0.
- Exact User reason: **highly unique brand langugae**. Original spelling retained.
- Parse/index/enrich succeeded once each. Gemini embedding: 768 dimensions.
- Source-grounded inferred Concepts: **brand universe**, **dynamic logo system**,
  **3d logomark**. These remain Inferred, not owner-reviewed identity/relationships.
- Corpus counts after normal capture processing: 27 receipts, 77 jobs.

No manual database writes, old-job replay, provider reprocessing of historical
sources, new host permission or application ranking change was used to validate
this Save. Normal configured providers processed the owner's new source only.

## Boundaries and control suitability

The web-captured-text-v1 representation contains **310 tokens**: QX description,
the dynamic-logo explanation, QX-related team/production credits and media
captions. Previous Project and Next Project remain generic navigation labels;
their targets are TED Countdown and Beauty Book, but those project titles are
not inserted into semantic text or inferred Concepts. Category navigation is
retained. No playback UI topic was inferred. Neighbor-title contamination is not
reproduced here; Contra remains the isolated positive case. Three negative
&Walsh pages share one template and do not establish broad-template coverage.

QX is more text-rich than the 31-token Gianluca capture, but remains below the
experimental 500-token source-length reference. It therefore does **not** test
the proposed long-source keyword adjustment. Do not reduce the reference length
to make this example qualify, or infer captured text length from page richness.

## Retrieval acceptance

Agent-worded Recall: **Find the QX branding project**. Planner chooses artifact-
scoped Recall; QX is the only result.

Agent-worded contextual query from the owner's description:

> What have I saved that could inspire a highly unique design language and visual
> storytelling for a brand identity?

Planner chooses Resurface. Actual baseline order:

| Rank | Item | Owner judgment |
| --- | --- | --- |
| 1 | Brik.space kitchen-order-printer post | SOMEWHAT USEFUL |
| 2 | Zumtobel annual report | USEFUL |
| 3 | QX project | USEFUL |
| 4 | Most of us meet design at the finish... post | SOMEWHAT USEFUL |
| 5 | Bombas project | USEFUL |
| 6 | Moodboarding/stylescaping post | SOMEWHAT USEFUL |
| 7 | Obeny AI / Rune Labs motion post | USEFUL |
| 8 | Dhilip captured profile Artifact | IRRELEVANT |

Ratings were requested explicitly and subsequently supplied for this context.
Earlier judgments of these items are not transferred. No usefulness is inferred
from score/order; QX now has an explicit USEFUL grade.
Answer synthesis was omitted; no old source text was sent to an answer provider.

## Frozen offline control C3

[QX control fixture](fixtures/resurface-qx-control-v1.json) stores 82 candidate
feature rows and an expected target, without raw source text/embedding vectors.
Its newer corpus is explicit; the original six-context/80-row-per-context
fixture and the earlier C1R/C2 controls remain unchanged.

    node scripts/retrieval/evaluate-qualification.mjs --with-controls --with-qx-control

Actual production scorer/diversity reproduce all nine frozen baseline lists.
QX stays third under both baseline and the combined long-source/gate candidate,
with unchanged QX score 0.6923. This establishes no new length-rule protection,
because QX is below its reference length. C3 pending ratings are separate from
the six-context graded metrics and C2 control grades.

Local inspection details: ignored qx-acceptance.json contains the receipt graph,
normalization, source identities, link boundaries, queries and current candidates.
No source/graph mutation followed from semantic relevance.

## Remaining gates

Retain the recorded C3 owner ratings; retain Kat's real planner routing failure separately
from her mode-only ranking diagnostic; obtain a genuinely useful captured
long-text control before validating a production length-based rule. Existing
profile-evidence limitations and three design-context profile mismatches remain.
Do not declare the candidate globally validated or D.1 complete.
