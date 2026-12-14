# Grouped Experience role diagnosis

## Rachel owner creation and v2 baseline verified

2026-11-01: the owner expressly approved creation of Rachel Birnbaum and
association with this new capture. The guarded createPersonFromProfile /
postgresIdentityStore flow created Person
`49b2e713-8168-80f9-91ff-402f55fc059e` and identity proof
`7890ca1a-fa4e-86f5-9454-0d8b39d79972` for Snapshot
`0ff416df-6ab0-4508-a454-c55d25434230`. Associated review state, source link
and noticed-Person link are verified. This is an explicit owner-created record,
not an identity inferred from the URL or a model.

The finite worker selected exactly this fresh Snapshot. Identity-bound parse,
index and enrich each succeeded on their first attempt. The original
identity-free parse was superseded without an attempt. The stored representation
is linkedin-profile-row-text-v2:profile_page, 3,778 characters; the Artifact has
a 768-dimensional embedding. Provider export stayed within the previously
approved fresh Rachel capture. No historical capture was processed.

The authoritative read-only Person reader verifies three current role facts:

| Captured role title | Exact codepoint offsets |
| --- | --- |
| Senior Product Designer, single-role row | 1311–1334 |
| Design Lead | 2594–2605 |
| Industrial Designer | 2950–2969 |

For each, quote = excerpt = role value, the persisted codepoint slice matches,
the derivation matches the current parse head, and extractor/evidence version
is linkedin-field-evidence-v2. Diagnostic Person-only Recall for Design Lead
returns Rachel and cites its new role observation. This uses the actual reader/
retriever without planner/answer providers; it is a baseline role retrieval
check, not an owner usefulness rating or independent employment verification.

The grouped Epic Games child titles remain absent from Person role facts.
The single-role Senior Product Designer observation must not be counted as
evidence for the different grouped row with identical wording. No employer,
dates, career trajectory or current-role relationship was inferred. Artifact
inferred Concepts are product design, unreal engine and user research; they
are not Person facts or reviewed Concept relationships.

Person population is now 18 (13 indexed under the reader's evidence definition),
reflecting this authorized creation. Existing frozen 17-person evaluation
fixtures and owner grades were not rewritten. Application code, ranking and
schema did not change in this acceptance pass. Automatic processing is paused
after the finite run.

This completes the authorized creation and current-v2 baseline. The independently
recurring grouped-title omission is now ready for its separately versioned,
bounded implementation; no grouped extraction patch has been applied yet.
Private evidence: rachel-owner-creation-result.json, rachel-fresh-acceptance.json
and rachel-baseline-v2-live-reader-acceptance.json in the ignored calibration
cache. Earlier pending creation notes below are superseded by this result.

## Independent recurrence confirmed on Rachel

2026-11-01: fresh request `592ae23b-70c6-4498-ad4f-e2b3c551a476` stores
Snapshot `0ff416df-6ab0-4508-a454-c55d25434230`, Encounter
`bab178a9-e67d-44b2-86ae-48eec575fa0c` and profile Artifact
`806abc8e-824a-46df-824b-fb71c6ab3f96`. The Snapshot pins the existing
linkedin-profile-row-text-v2 contract, contains a recorded hash and normalizes
to 3,778 characters. Parse is queued with zero attempts; provider processing
has not run during this diagnostic.

Local inspection finds one explicit Epic Games grouped Experience item with
three direct LI child rows: Product Design Manager, Senior Product Designer,
and Product Designer. Each child has no nested list and includes its own period
text; some contain descriptions. This independently reproduces the parent
nested-list guard that omits Kat's grouped items.

The current v2 extractor, run only as a local diagnostic with an explicitly
non-persisted subject/fingerprint, recovers Rachel's three single-role titles
(Senior Product Designer, Design Lead, Industrial Designer), while omitting the
three grouped child titles. The NVIDIA single-role Senior Product Designer and
the Epic Games child with that same wording must remain separately attributable;
a value-only match is insufficient to claim the grouped child was recovered.

Classification is now **CONFIRMED RECURRING / IMPORTANT** across two independent
people, Kat and Rachel. This satisfies the owner's recurrence rule for a narrow
grouped-title correction. It remains a coverage omission, not observed false
provenance or a population-wide frequency estimate. Employer labels and period
text are structural/source context here, not persisted employment assertions.

The existing source-review reader found no Person by the name Rachel. The
capture has no identity proof/noticed-Person link and is eligible for explicit
owner creation. The source heading is Rachel Birnbaum; permission to create that
Person and associate this capture has been requested. No creation or inferred
identity has occurred. Provider approval is already scoped to this fresh capture,
but the worker stays paused while the separate identity decision is pending.

### Justified next correction scope

Recognize direct role children of an unambiguous Experience group and extract
their exact titles only. Validate the title/header and period within the child;
do not treat arbitrary UL/media lists as career groups. Attribute each child
through its unique normalized row anchor and within-child title span, preserving
existing single-role behavior. Do not infer employer pairing, dates, current
employment, promotion or trajectory. Reject nested/ambiguous child ownership,
duplicated entire rows and repeated title occurrences within one child.

Any extension must explicitly pin its new extraction contract for new captures,
leaving existing v1/v2 snapshots and evidence unchanged. Do not simply remove
the current UL guard or nearest-component ownership check, change all old
fingerprints, or replay historical jobs. Regression cases should cover the
observed optional employment-type paragraph, linked child headers, repeated
titles across groups and single/group rows, hidden/media/recommendation content,
ambiguous lists and exact Unicode offsets. Kat's contextual query remains an
independent acceptance check, not a promised consequence of title extraction.

Private diagnostic reports: rachel-fresh-acceptance.json and
rachel-experience-dom.json. Private markup is cached for offline tests. No
application code, database data, source embedding or owner grade changed during
this recurrence diagnosis. Pending/isolated notes below are historical and are
superseded by this independent recurrence finding.

## Owner-selected independent profile: fresh Save pending

2026-11-01: the owner selected
https://www.linkedin.com/in/rachelbirnbaumdesign/ as the second desired grouped
profile. Read-only lookup found no stored profile Snapshot at that exact URL
(after query/fragment normalization). No independent grouped recurrence is
claimed yet, and this lookup alone does not prove there is no existing Person
record or capture under another URL.

The owner explicitly approved configured Groq/Gemini processing for one fresh
Rachel capture only. HTTPS health is 200 and the automatic worker is paused.
Next: the owner refreshes that selected profile and Saves once, with an optional
genuine note. Inspect the new receipt, exact source boundaries, grouped rows and
identity-review choices before processing or proposing an extraction patch.
Do not infer a Person identity, create a duplicate Person, or attach employer/
career assertions from the URL. Prior source-specific approvals and grades
remain separate. No new capture or provider processing has happened yet.

2026-11-01. Next diagnostic after the completed single-role v2 live acceptance.
Application code, database data, provider configuration and ranking are unchanged.

## What the stored Kat source establishes

Local inspection of cached Snapshot `7fde724b-adf7-47b0-9bfd-b40881219b8e`
finds three grouped Experience items. Each has a parent header and a nested
list with two direct LI children:

| Parent header in capture | Child title paragraphs |
| --- | --- |
| Google DeepMind | Senior Product Manager; Product Manager |
| Blaze | Product Lead; Senior Product Manager |
| Microsoft | Program Manager II; Program Manager |

The inspected children have no nested role list and no componentkey attribute.
Their first paragraph is a title; period text and optional employment-type text
follow in varying positions. A company link may wrap each child header. Child
rows can also contain descriptions and media captions.

These are DOM/source observations only. The table is not a verified employer,
date, current-role, promotion or chronology assertion. Three parent items on
Kat's profile are still one independent source. Karthikeyan and Edoardo's
inspected rows were ungrouped. Classification remains ISOLATED / IMPORTANT;
independent recurrence has not yet been demonstrated.

## Separate implementation boundary

The completed single-role extractor deliberately rejects a parent item with a
nested list. Its locator also binds title ownership to an entity-collection-item
row. Passing a child LI directly would not satisfy that existing ownership
contract; removing either check broadly would weaken provenance safeguards.

If independent recurrence justifies an extension, it must recognize a specific
group's direct role children, distinguish child title/header from parent company
heading and nested descriptions/media, and locate each title within its own
uniquely anchored child representation. Repeated titles across different groups
must not be assigned by string order. Ambiguous child ownership, duplicated
whole child rows and multiple possible lists remain fail-closed.

Begin with exact title quotations only. Do not add inferred employer pairing,
current employment, dates or career trajectories. Preserve existing single-role
pins and evidence; any grouped extension needs its own explicit version decision
and acceptance cases rather than silently changing already pinned captures.

## Next evidence needed

The owner has been asked for one genuinely desired LinkedIn profile showing
multiple roles under one company. Existing saves are acceptable; no fresh Save
was requested yet. Inspect its stored capture locally if available. Do not
export historical source content, run old jobs, or alter owner grades. Establish
which grouping/child boundaries actually reproduce before proposing a patch.

No additional provider approval or identity decision is required for this
local-only structural check. A later intentional Save and provider processing
would have their own source/capture scope. Do not start broad calibration or
historical backfill while this diagnosis is pending.

Private structural evidence is in grouped-role-kat-structure.json in the ignored
calibration cache. No new capture, SQL access, provider call or application patch
was made during this inspection.
