# Resurface qualification and evidence-scope diagnosis

2026-10-22. Diagnosis only. No application ranking/configuration, source text,
embedding, graph, schema or database record was changed. Ordinary D.1 collection
and historical backfill remain stopped.

## Confirmed path for the missing Ray Gunn result

The latest resolved Ray Gunn Artifact reaches semantic candidate generation and
the authoritative evidence reader. It has current captured text, owner notes,
completed parse/index/enrich jobs and an embedding. It is not lost by identity
resolution, the top-25 semantic cutoff, reader provenance validation, diversity
or the eight-result display limit for the sketch query.

For the recorded query What have I saved that could inspire a unique form
language for sketches?, current scores are:

| Signal | Ray Gunn | Dhilip profile Artifact |
| --- | ---: | ---: |
| Semantic similarity | 0.6427 | 0.6283 |
| Lexical coverage | 0 | 1/5, word form |
| Semantic score contribution | 0.3856 | 0.3770 |
| Lexical contribution | 0 | 0.0500 |
| User salience contribution | 0.1500 | 0.1500 |
| Concept boost | 0 | 0 |
| Composite | 0.5356 | 0.5770 |
| Qualification / final rank | rejected / absent | accepted / 2 |

Both composites exceed the 0.40 qualification floor. Ray Gunn fails the
additional 0.65 minimum semantic similarity for zero lexical overlap. The
profile's one-word hit avoids that additional gate. weakLexicalFloor is declared
in configuration but is not used by the scoring implementation; the effective
nonzero-overlap qualification is weaker than a phrase-level contextual anchor.
This is a diagnosed scoring asymmetry, not evidence that a particular numerical
threshold will generalize.

Owner explicitly classified Ray Gunn EXPECTED BUT MISSING. The six actual
returned items were three SOMEWHAT USEFUL and three IRRELEVANT. That remains an
owner judgment; the numbers above are diagnostics, not usefulness labels.

Earlier Ray Gunn diagnostic similarity was 0.6068 before the second acceptance
Save. This report uses the current stored embedding after the second Save.
No old source was re-embedded to infer a counterfactual note effect.

## Profile mismatch and source scope

The owner-rated irrelevant Dhilip captured-profile Artifact still appears in
all six recorded contexts:

| Context | Current rank | Semantic | Lexical contribution |
| --- | ---: | ---: | ---: |
| Motion and brand design | 2 | 0.6722 | 0.2500 |
| Cool interactions/details for apps/sites | 1 | 0.6832 | 0.1000 |
| Simple interesting design language | 3 | 0.6664 | 0.1000 |
| Unique design language | 7 | 0.6611 | 0.0625 |
| Highly detailed UI and motion | 6 | 0.6421 | 0.1000 |
| Unique form language for sketches | 2 | 0.6283 | 0.0500 |

These are reruns of the six previously owner-rated contexts, not six new ratings
or six independent profile sources. Relevance friction is CONFIRMED RECURRING.
Its exact extraction/ranking remedy remains under evaluation.

The sketch-query hit form is in this source passage:
"Transparent glass, frosted materials, exposed structure, metal, colour and form."
That passage belongs to a watch-design post embedded in the profile's Activity
section. The reader retains eight captured profile representations, each about
12.5k characters, with Activity posts inside them. Other contexts match words
such as motion, brand, design, details, apps and ui across this broad document.
This establishes scope of the lexical evidence. It does not establish that all
profile Activity content should be discarded, or authorize attributing those
posts to a Person without reviewed authorship. No automatic Person association.

Duplicate snapshots do not multiply lexical coverage (a set of words) or user
salience (a Boolean). Eight notes still contribute the same 0.15 as Ray Gunn's
notes. Removing duplicate snapshots alone would not fix the shown score. The
current source-scope concern is supported by one repeatedly saved profile;
independent-profile extraction recurrence has not been established.

## Owner-note provenance

Both resolved Ray Gunn encounters expose their exact notes to the reader:
ray gun - again! and saved. The original note unique gun, form language remains
on the earlier unresolved Snapshot/Encounter, with no Artifact link. It cannot
be transferred to the new Artifact by a ranking fix or guessed historical merge.

The current embedding worker uses the newest Snapshot and only that Encounter's
notes. Its present owner note input is saved. Earlier resolved notes remain
available as User evidence, but are not all included in the newest document
embedding. This is a separate design limitation worth evaluating against the
PRD's evolving-reasons model; it is not proved to cause this omission. Neither
resolved note includes form language, so aggregating those two notes alone does
not restore the original cue. Historical identity reconciliation stays separate.

## In-memory gate counterfactual

On identical frozen current candidates, changing weakSemanticFloor alone from
0.65 to 0.60 produces these newly qualified counts:

| Context | Newly qualified |
| --- | ---: |
| Motion and brand design | 13 |
| Cool interactions/details | 16 |
| Simple interesting design language | 10 |
| Unique design language | 10 |
| Highly detailed UI/motion | 11 |
| Sketch form language | 10 |

For sketches this admits Ray Gunn, but also nine other candidates. Pre-diversity
sorting puts Ray Gunn fifth and the vehicle instrument-cluster post seventh;
Dhilip stays second. The other newly qualifying sources include Rive fragments,
Obeny fragments, Figma/Blender and portfolio material. These additional admissions
are unjudged for this context; do not label them noise or useful from similarity.
This counterfactual sorts scores before diversity and is not presented as a new
live result list. No configuration was modified. The other five pre-diversity
top-eight lists do not change in this limited threshold-only comparison.

## Smallest justified next work

Do not apply a global floor change yet. Freeze this six-context candidate set
and owner judgments as a diagnostic evaluation set. Compare narrowly defined
qualification alternatives that distinguish an incidental token in broad profile
Activity content from contextual source/owner evidence. Preserve profile results
for genuinely relevant people queries; no hardcoded Person/name/domain exclusion.
Test coverage and false admissions against owner judgments before selecting a
rule. A score gain for Ray Gunn alone is not sufficient validation.

Owner follow-up: the vehicle-instrument-cluster demo is **SOMEWHAT USEFUL**
for unique form language for sketches. This is an explicitly requested judgment
of a possible offline admission, not a rating of a newly deployed result list.
Ray Gunn remains EXPECTED BUT MISSING; other newly qualifying sources remain
unrated for this context. This supports retaining the instrument-cluster item
as a partially relevant evaluation example, not adopting the whole lower-gate
candidate set. No ranking/configuration change follows automatically.

Independent profile-boundary
evidence and note-aggregation behavior should be reviewed separately, rather
than bundled into a threshold patch. Do not mutate stored provenance, reviewed
relationships or original unresolved captures to improve scores.

Local evidence: ignored resurface-diagnosis.json contains six recorded requests,
current candidate evidence, score breakdowns, hypothetical qualifications and
the three Ray Gunn capture/Encounter provenance records. Only query text was
sent to Gemini for embeddings; stored sources were read locally/through Neon,
not replayed to external enrichment or answer synthesis providers.
