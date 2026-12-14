# Context qualification: local evidence feasibility audit

2026-11-08. **Read-only audit complete; no qualification change approved.**
No provider calls, query embeddings, new Saves, database writes, image downloads,
HTML execution, historical replay or environment changes. Raw review text stays
in ignored local cache. Public manifests retain IDs, layers, scopes, lengths and
hashes rather than copying source text into the repository.

## Method and inspected population

Used the authoritative reader in Recall mode with no terms or constraints to
inspect evidence only, not to produce a new Recall ranking. Resurface/semantic
generation was not invoked. Outbound fetch was disabled; attempted provider
calls were zero. DIRECT_URL transactions were checked read-only/repeatable-read.

Selected Ray, Kat and the eight current Q9 returned controls, then added the
existing procedural-materials control, which was outside that current top eight.
This is 11 existing objects and 92 evidence records:

| Truth layer | Records |
| --- | ---: |
| User | 24 |
| Source | 18 |
| Extracted | 28 |
| Inferred | 22 |

These are not 92 independent observations of usefulness. Repeated historical
profile/post snapshots contribute duplicate text. Encounter clocks, identity
proofs and inferred topic labels do not independently establish task relevance.

Manifests:

- [Main 10-object audit](fixtures/context-evidence-audit-v1.json)
- [Materials supplement](fixtures/context-materials-evidence-v1.json)
- [Stored Ray image metadata](fixtures/ray-media-audit-v1.json)
- [Eleven exact witness references](fixtures/context-witness-feasibility-v1.json)

The current Ray receipt still verifies. No other receipt is fabricated or
borrowed for these controls. Witness availability does not mean the other
objects satisfy the proposed vector-binding prerequisite.

## Ray: useful caption property, missing visual detail

The fresh 490-character source caption discusses a contributor's weapon designs
and mentions vehicle designs for Ray Gunn. A short, exact caption reference is
available on the fresh representation 61a548c7-3935-8045-96c8-a102f7c31a7d.
Retained owner notes are generic attention/reminder text; the new capture has
no owner note. The three inferred topics are not additional source verification.

Inspected the already-stored HTML of Snapshot
6217deb0-dcaa-46b4-bf33-ed9b05add8f5 after verifying its original content hash.
Parsed only its unique captured post root; no rendering, scripts, image/network
requests or external page access:

- Four IMG elements: two profile-link labels, one generic image label, one empty
  alternative label. No titles or aria-label descriptions.
- No figcaption/itemprop-caption/description nodes in the inspected root.
- No video or canvas elements in that root.

This establishes a lack of descriptive visual semantics in the inspected text
and metadata. It does **not** establish whether every possible asset is retained
elsewhere or what the actual pictured shapes look like. The audit did not inspect
pixels; no external URLs were fetched. Do not call it visual understanding.

| Context | Available property / missing bridge | Audit conclusion |
| --- | --- | --- |
| Q19: form language for sketches | Caption says design examples are shown; no shape, proportions or form-language description | A limited concept-design-reference draft is possible; specific visual contribution remains unobserved, not a validated supported verdict |
| Q9: interactions/details for apps/sites | Caption gives no interaction mechanism or task-specific interface contribution | No supported bridge established; absence is unknown, not source-proven conflict; owner IRRELEVANT label stays evaluation-only |
| C2: storytelling/interaction/simple hook | Film collaboration context, without a captured storytelling technique or hook description | Unknown bridge despite existing SOMEWHAT USEFUL grade; do not invent a narrative explanation from film association alone |

The old unresolved note about form language was not copied or relinked. The
expected-missing label is not used as production support. A real caption witness
can explain that a source claims to show design work; it cannot describe the
unobserved geometry or make the entire contextual relevance claim true.

## Other controls: support varies by source and scope

| Existing control | What the audit actually found | Limit on a contribution draft |
| --- | --- | --- |
| Gianluca portfolio | Explicit owner hero-interaction note; 198 characters of source copy identifying UI/interfaces and a one-line story | Can cite the owner's interest and page text, not a specific animation, gesture or full narrative sequence |
| Rive vehicle instrument cluster | Caption explicitly describes a UI example combining 3D/vector animation, including a source performance claim | A concrete UI reference is identifiable; performance is a claim in the source, not a measured browser guarantee |
| Procedural materials | Owner reason plus caption naming procedural texturing, rendering tools and fine visual detail | A real technique property supports a potential cross-medium reference; app/browser adaptation remains inference |
| Handcrafted-pixel post | Two useful owner context notes and very short source caption; old and corrected captures retained | Owner intent is stronger than text-only video understanding; do not invent the unobserved interaction sequence |
| Figma-to-Blender experiment | Caption describes timing replication and owner note identifies detailed UI interest | Temporal technique is a usable source property; exact playback/implementation quality is not independently verified |
| Rive City | Caption explicitly mentions playable minigames | Interaction property has literal support; runtime behavior and complete mechanics are not inspected |
| Folio-v2 capture | Only generic legacy User notes in the active reader projection | Known useful result lacks a current source witness here; do not suppress it merely because the audit cannot reconstruct the feature |
| WIP/archive layout | Only a short layout note in the active reader projection | Owner noticed a layout; its composition/style is not described |
| Kat Person | Verified extracted product-role titles bound to the approved captured profile | Product-role context has grounded support; titles alone do not establish current employer, deep-tech work or exciting project facts |
| Dhilip profile Artifact | Broad repeated profile captures include narrative/creative project passages in Activity | A coherent passage can be cited as content of this captured page; no transfer to verified Person expertise or reviewed authorship |

Some older post representations still contain playback UI. These are known
historical snapshots, not new independent recurrences after the new-save
normalization correction. They were not rewritten, reindexed or used as topic
witnesses. Do not blacklist words or start backfill based on this audit.

## Profile result granularity remains a separate limitation

Dhilip's captured page contains a coherent Activity passage about adapting a
remembered story into a micro-drama series. It also contains topical game/design
material and broad professional labels. The same profile Artifact is owner-rated
USEFUL for C2 and IRRELEVANT for Q9. Quoting a genuine topical passage is therefore
not enough to prove the whole result is useful for the query.

A future contribution check must keep the supporting passage coherent and its
speaker/source scope explicit. It cannot stitch a professional headline, someone
else's embedded work and a distant phrase into a Person capability. Result
granularity/presentation may matter, but this is a hypothesis, not the owner's
stated explanation. Do not create a new embedded-post Artifact or transfer the
profile's existing grade to a different result unit without review.

## Witness-draft validation

Created 11 explicitly unvalidated contribution drafts, one per inspected object.
Their underlying User/Source/Extracted quotes were located in actual active
reader evidence. Unique matches within the selected evidence were required;
Unicode code-point offsets and exact text equality were checked. Historical
duplicate copies are recorded, not counted as independent corroboration.

Every proposed relevance verdict remains UNKNOWN_NOT_ADJUDICATED. A validated
quote is a source-property witness, **not** a supported contribution verdict or
a new owner rating. Private drafts are in context-witness-drafts-private-v1.json;
the public manifest includes references/hashes and no raw draft quotes.

Offline reproducibility:

    node scripts/retrieval/draft-context-witnesses.mjs

This verifies 11 witness references against 92 local records, with zero supported
automatic verdicts and no database/provider access. It is an audit tool, not a
prototype runtime classifier. No new ranking success rate is asserted.

## Decision and next priority

**Do not implement or deploy an automatic context gate yet.** The proposed
evidence contract is mechanically feasible, and several controls have inspectable
properties. Its semantic relevance decisions are not validated. Positive controls
also expose real content gaps: some rely on visual/video experience or short
owner notes rather than captured task-specific text. A strict text-witness
requirement across baseline results would lose genuine useful items.

For Ray, the next priority is a **bounded visual-context preservation design**
for user-selected image posts, before another ranking experiment. Define what
visual evidence is actually retained, its link to the exact Snapshot, and how an
inferred description could remain inspectable and separate from Source/User
truth. This is not a promise that image understanding resolves personal relevance
or the C2 judgment. Keep the Q9 negative and cross-medium controls throughout.

Design only at the next boundary: no automatic asset fetch, multimodal API call,
new source permissions, schema or capture change is authorized by this audit.
Any implementation must review selected-media scope, durable provenance,
deletion/export implications and any concrete provider payload before activation.
Notes stay optional; do not ask the owner to manufacture benchmark keywords.

Keep current ranking and historical records unchanged. The ten existing returned
negatives, legacy attribution and broad profile content remain separate pending
work, not problems fixed by the receipt or witness validators. No new Save,
query-embedding rerun, provider export or historical backfill is needed now.
