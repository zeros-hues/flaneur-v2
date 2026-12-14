# Owner-selected positive controls

Routing follow-up, 2026-10-30: Kat's natural-query routing is corrected and checked
without a mode override. It now uses Person-only Resurface but still fails the
unchanged 0.65 ranking gate. Her legacy User-note-only evidence limitation remains.
The original C1 failure/C1R frozen diagnostic below are retained as historical
controls. See [routing correction](PEOPLE_QUERY_ROUTING_CORRECTION.md).

QX follow-up: the owner has now saved QX. Stable identity, three successful jobs,
Recall QX-only, contextual Resurface third. Text is 310 tokens, still not a
long-source control. Actual C3 ratings pending; [capture and frozen control](QX_CONTROL_CAPTURE.md).

## Control judgment revision 2 and QX selection

2026-10-22: owner rated all seven actual C2 results. Gianluca, Dhilip's captured
profile Artifact and Bombas are USEFUL; handcrafted pixels, Ray Gunn, vehicle
cluster and WIP/archive are SOMEWHAT USEFUL. These labels are stored in an
additive [control judgment overlay](fixtures/resurface-control-judgments-v2.json).
The original frozen feature fixture remains unchanged. Dhilip's USEFUL label
belongs to this storytelling context; earlier IRRELEVANT labels in six other
contexts remain valid. No global profile exclusion is supported.

All seven alternatives were rerun. The combined candidate retains all seven
positive C2 items: Gianluca first and the useful profile fourth (baseline second).
The stricter-anchor rule loses the useful profile, handcrafted pixels and Bombas;
owner-keywords-only loses the useful profile. Six-context design metrics remain
separate and unchanged. Across the seven graded contexts, baseline returns 38/45
known positive appearances; combined candidate 42/45, with no baseline-visible
positive loss. Kat's ungraded C1R expected target is excluded from those counts,
and the actual C1 planner failure remains open.

The owner also selected https://andwalsh.com/work/all/qx/ with context
**highly unique deesign language and visual storytelling, establishing an apt
visual identity for the brand**. Read-only Neon lookup finds no QX Artifact,
Snapshot or capture receipt. Public page preview confirms an accessible project
page but is not a browser capture or saved evidence. Its eventual text length
and boundaries must be measured after an intentional owner Save, not inferred
from its visual richness. No long-source-control pass is claimed.

andwalsh.com is already in the controlled local host allowlist. Next is one
bounded owner-operated control Save, with optional genuine note, followed by
identity/text/processing/Recall/Resurface inspection. No source was captured by
this diagnostic, host list expanded, owner note inserted or database altered.
Ordinary calibration and backfill remain paused.

## Original control inspection

2026-10-22. Owner supplied Kat Kampf's LinkedIn profile and Gianluca Boccia's
portfolio as genuine desired results. Both exist in Neon dev. This work reads
existing saves; no capture, identity decision, historical processing, schema or
application ranking change occurred.

## C1: product management at the deep-tech frontier

Owner source: https://www.linkedin.com/in/kkampf/?isSelfProfile=false

Owner description: An interesting product manager in a deep tech company working
on new frontier exciting projects. Lookup matches saved Kat Kampf Person
5f82b2ab-8269-4f8e-a649-ce40e2f62041 and the stored profile URL /in/kkampf/.
The link's navigation parameter does not require a new source registration.
No current-employment claim or identifier alias was added.

Agent-worded query derived from that description:

> Who have I saved who could inspire product management in a deep tech company
> working on exciting new-frontier projects?

The actual planner chose **Recall**, Person-only population, no constraints,
terms product management / deep tech / new-frontier / projects. Result:
**no_match**. This is a new observed contextual people-query routing miss,
ISOLATED pending independent recurrence. Do not relabel the original request
Resurface or claim end-to-end success from the counterfactual below.

### C1R: mode-only ranking diagnostic

Hold the exact question, topical terms and Person population fixed; change only
mode to Resurface in a separately labeled read-only diagnostic. Current baseline
returns no matches: Kat has semantic similarity 0.6459, zero lexical overlap and
fails the 0.65 zero-overlap gate. The combined offline candidate returns Kat first.
This confirms that the candidate can retain a desired Person result in this
diagnostic, not that the live planner/query path has been corrected.

The authoritative Person candidate currently exposes only two legacy User
notes: interesting and test. Saved role records/headline exist, including product
roles associated with Google DeepMind, but those records are not surfaced as
verified role/source evidence in this candidate. Its old profile Snapshots have
no current V2 captured-text representation/Artifact. No missing source provenance
was fabricated, old profile jobs replayed or factual filters loosened. Semantic
retrieval is a relevance signal; it does not verify employment, project details
or the owner's interpretation. Answer synthesis was omitted.

## C2: storytelling, interaction and a simple hook

Owner source: https://www.gianlucaboccia.me/

Owner description: a really good storytelling and interaction, a very simple hook.
Saved Artifact 758a3f6a-be5a-467d-a7c2-09dce73cfc6e matches the exact URL.

Agent-worded query:

> What have I saved that could inspire good storytelling and interaction with
> a very simple hook?

Actual planner chooses Resurface; current baseline returns Gianluca first
(semantic 0.6774, composite 0.6064). The combined offline candidate retains rank
1. Actual returned order: Gianluca portfolio, Dhilip profile, handcrafted-pixel
post, Bombas project, Ray Gunn, vehicle instrument cluster, WIP/archive design mix.
Per-result owner ratings have been requested; prior design-context ratings are
not copied to this question. Owner selection establishes a desired target,
not an automatically standardized USEFUL grade for the entire returned list.

### Long-source limitation

The saved portfolio representation is **198 characters / 31 tokens**, containing
the introduction, UI/design-systems headline and a short read-more cue. A visual
or interactive portfolio can be useful while having little captured text.
This does not exercise the experimental 500-token length adjustment and cannot
be counted as a useful long-document control. No arbitrary page expansion or
source recapture was performed. A genuinely desired detailed article/project
with substantial written content and a search context has been requested.

## Reproducible offline comparison

[Positive-control fixture](fixtures/resurface-positive-controls-v1.json) adds C1R
and C2 without modifying the original six contexts or their 47 graded judgments.
It stores features and explicit expected target IDs, not raw source/embedding
content. C1R records the original planner failure alongside its diagnostic scope.

    node scripts/retrieval/evaluate-qualification.mjs --with-controls

Actual production scorer and diversity reproduce all eight frozen baseline lists
(six design contexts plus the two ranking controls). Expected-target coverage is
reported separately from the original six-context judged-result metrics.

| Offline rule | Kat C1R rank | Gianluca C2 rank |
| --- | ---: | ---: |
| Current baseline | absent | 1 |
| Gate 0.60 only | 1 | 1 |
| Stricter keyword anchor | absent | 1 |
| Owner-keywords + gate 0.60 | 1 | 1 |
| Length-adjusted, original gate | absent | 1 |
| Combined length/gate candidate | 1 | 1 |
| Semantic-primary + gate 0.60 | 1 | 1 |

The six-context combined-candidate results remain 35/38 known positives, five
judged irrelevant appearances, no previously visible positive lost and Ray Gunn
fifth. These figures exclude the ungraded expected-target controls.

## Remaining gates

- C2 ratings are now recorded in control judgment revision 2; retain them as
  context-specific positive regression controls.
- Obtain a genuine useful long-text control; this portfolio does not qualify.
- Diagnose C1 routing separately from qualification. Preserve explicit factual
  Recall requests and exact relationship filters; no broad who → Resurface rule.
- Keep the Person evidence/provenance limitation explicit when deciding what can
  be claimed in answers. No historical backfill authorized by this evaluation.
- Continue investigating Q7/Q9/Q19 profile mismatches before selecting a global
  production ranking rule. No production configuration changed here.
