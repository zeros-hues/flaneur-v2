# Generic saved-memory population correction

2026-11-03. Narrow planner-instruction change discovered during the resume
checkpoint. Ranking, parser/schema validation, identity rules and database data
are unchanged.

## Reproduction

The actual sketch query, What have I saved that could inspire a unique form
language for sketches?, planned as Resurface but restricted objectKinds to
Artifact. A separate motion/brand-design question reproduced the same narrowing.
Neither original question names a requested object type. A general interactions
control returned invalid; its raw failure cause was not captured and is not
guessed to be a particular null/schema error. Explicit people/posts controls
kept their correct populations in the same pre-correction run.

This establishes recurring generic-population drift across two independent
questions. The planner already had a general explicit-type rule, but it was
insufficient in these observed responses. An Artifact-only population excluded
People/Encounters before scoring, so any resulting reduction in irrelevant
people cannot be counted as a ranking improvement.

## Correction

Append a specific generic-memory instruction after the existing contextual
people instructions. Generic saved-memory discovery omits objectKinds from JSON;
topic words such as motion, sketches, apps and sites do not define a population.
Do not paraphrase a generic question into a posts/articles request and then
restrict scope based on that paraphrase. Optional objectKinds must be omitted,
not emitted as null or an empty array.

Explicit people, posts/articles, clock events and relationship-driven populations
remain governed by their existing rules. Mode and explicit factual constraints
remain independent. There is no deterministic regex scope/mode override, score
change, schema relaxation or silent repair of an invalid model response.

## Validation

All 527 regression tests and the full production build pass. Nineteen bounded
live question-only controls include the existing thirteen people/factual/
relationship/Reflect/named-title controls, three generic contexts, one additional
generic exploration context and explicit posts/articles controls. All 19/19 controls pass in the observed run; final results are recorded in
memory-population-correction-live.json.

The versioned fixture strengthens the original brand-identity context with an
unrestricted-population check rather than accepting mode alone. Generic controls
accept omitted scope or all three kinds, which are population-equivalent;
the actual corrected sketch request omitted scope. Live checks validate state,
mode, population and required constraints, not just interpretation prose.

    node scripts/retrieval/validate-memory-population.mjs --live [report-path]

Without --live the validator reports preparation and makes no provider call.
Only questions go to the planner. These bounded observations do not guarantee
that a probabilistic planner never misclassifies a future question.

## Actual sketch reader result after correction

The original natural question now plans Resurface with no objectKinds and no
factual constraints. The authoritative reader evaluates 91 active objects
(86 indexed by its evidence definition), instead of the earlier accidental
Artifact-only population of 41. Six results are returned:

| Rank | Saved item | Existing owner grade for this exact context |
| --- | --- | --- |
| 1 | Zumtobel report | SOMEWHAT USEFUL |
| 2 | Dhilip profile Artifact | IRRELEVANT |
| 3 | WIP/archive design mix | SOMEWHAT USEFUL |
| 4 | Moodboarding/stylescaping post | SOMEWHAT USEFUL |
| 5 | WILDY RIFTIAN | IRRELEVANT |
| 6 | Shreya Mathur | IRRELEVANT |

Ray Gunn is still absent despite reaching the reader. Its unchanged observed
similarity is 0.642666285665129, composite 0.5355997713990773, lexical component
0, note-presence component 0.15 and no Concept boost. It fails the unchanged
0.65 zero-overlap gate. Population correction does not fix this qualification
failure; it restores the intended search population so it can be assessed.

Grades above are preserved existing item/context judgments, not new inferences
from scores or automatic re-ratings. Ray remains EXPECTED BUT MISSING. No global
0.60 threshold, length penalty, profile suppression or keyword blacklist is
deployed. Next ranking work must protect the completed people control and other
known positives; historical feature comparisons remain separate from this
current-corpus result.

## Scope and delivery

Actual natural-query acceptance imports the updated planner/reader code directly.
Only query text is sent to planner/embedding providers; no historical source text
or notebook facts are sent, and answer synthesis is disabled. Database access
is read-only through DIRECT_URL. No capture, enrichment replay, schema change,
alias, reviewed relationship, owner-label change or historical backfill occurs.

The app runtime was not restarted or browser-tested in this task, and no hosted
deployment was performed. The original stop report remains historical; see
[the current checkpoint](D1_CURRENT_CHECKPOINT.md) for completed corrections and
remaining holds. Private pre/post query results and planner controls are retained
in the ignored calibration cache; frozen earlier fixtures remain intact.
