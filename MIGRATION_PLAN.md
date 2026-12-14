# Flaneur migration plan

Linux gate completed, 2026-11-12:
[isolated Actions run](docs/phase4/VISUAL_CONTEXT_LINUX_QUALIFICATION.md) passes 37
selected contract tests and five deployment checks on Linux/Node 22.23.4. Approved
public source-only qualification branch; main unchanged, no app deployment observed.
Actual Vercel adapter/production integration and controlled media rollout remain open.

Linux runner preparation, 2026-11-12:
[manual Actions workflow](docs/phase4/VISUAL_CONTEXT_LINUX_CI.md) prepared locally;
user selected GitHub Actions and will authenticate. Not published or run. Remote
publication scope and default-branch workflow prerequisite need review after login;
no deployment/system install performed. Actual Linux qualification still pending.

Enrollment validation complete, 2026-11-12:
[implementation/results](docs/phase4/VISUAL_CONTEXT_ENROLLMENT.md): default-disabled
new-save marker in capture transaction; no replay/historical retrofits. 645 scoped
tests, both typechecks, production/extension build and 79 rollback-only Neon checks
pass. Baseline preserved; no live activation/permanent changes. Linux/hosting,
shipping acquisition integration and controlled media rollout remain pending.

Owner media guard integration, 2026-11-09:
[results/enrollment audit](docs/phase4/VISUAL_CONTEXT_OWNER_AUTH.md). Existing owner
session/origin guard composed without live runtime/route creation; 635 scoped tests
and both typechecks pass. Next: narrow default-off fresh-enrollment policy and
transaction tests. No historical marker, SQL, provider or live media activation.

Default-off media composition, 2026-11-09:
[results and Linux instructions](docs/phase4/VISUAL_CONTEXT_COMPOSITION.md).
Packaged decoder/handlers/owner originals composed without route registration;
independent capture and owner gates. 628 scoped tests and both typechecks pass.
Linux qualification command prepared, not executed on Linux. No DB/live activation.

Deployment trace preparation, 2026-11-09:
[results](docs/phase4/VISUAL_CONTEXT_DEPLOYMENT_TRACE.md): five synthetic Turbopack
deployment checks and 618 scoped tests/typechecks pass. Overinclusive raw Windows
trace is handled by an explicit test deployment manifest; production/Vercel pipeline
is unchanged. Target Linux/runtime smoke remains open. No media activation or SQL.

Native decoder packaging, 2026-11-09:
[artifact and validation](docs/phase4/VISUAL_CONTEXT_DECODER_PACKAGING.md): exact
Sharp direct dependency, target-specific native closure, verified absolute worker
factory. Nine package checks/614 scoped tests/typechecks/Next build pass. Local
Windows evidence only. Next: deployment trace/layout and target-runtime smoke;
no live media activation or database changes.

Synthetic trusted selection/wire integration, 2026-11-09:
[results](docs/phase4/VISUAL_CONTEXT_WIRE_INTEGRATION.md): 17 new and 23 existing
Chrome checks pass, plus 605 scoped tests and both typechecks. Unconnected DOM
boundary and test-only durable coordinator implemented. No schema/provider/live
activation. Next: native decoder worker asset/dependency packaging.

Disabled media wire preparation, 2026-11-09:
[contract bridge](docs/phase4/VISUAL_CONTEXT_WIRE_BRIDGE.md) matches server hash and
receipt domains with six synthetic integration checks. 605 scoped tests and both
typechecks pass. Unconnected module only; no DB/provider/live capture changes.
Next: trusted gesture/cleaned-node and durable coordinator integration, then worker packaging.

Current queue compatibility correction, 2026-11-09:
[shared hash-order fix](docs/phase4/EXTENSION_QUEUE_HASH_CORRECTION.md).
Recognized legacy receipts preserved; new local digest tagged; conflicting pending
source retained. Lab workaround removed. 599 scoped tests, 23 Chrome checks,
typechecks and extension build pass. Local extension 0.3.1 package ready, not
installed/deployed. Next disabled media wire/trusted-resource bridge and decoder
packaging; no new schema/provider/real capture authorization used.

Latest synthetic MV3 work, 2026-11-09:
[17 browser recovery checks passed](docs/phase4/VISUAL_CONTEXT_MV3_RECOVERY.md).
Real worker/full-browser restart exercised in isolated lab; no live extension
or database changes. IMPORTANT blocker: current local queue raw-JSON hashing can
conflict after Chrome dictionary key reordering. Next fix must preserve legacy
receipts/IDs and reject changed payloads; lab-only normalization is not shipment.
No new database/provider permissions or real Saves are needed for that correction.

Latest decoder/inspection work, 2026-11-09:
[results](docs/phase4/VISUAL_CONTEXT_DECODER_INSPECTION.md).
Disabled decoder subprocess + owner-byte download implemented; 592 tests/typecheck/
Next build pass. Expanded same-scope rollback SQL validation: 63 checks passed,
all temporary schema/fixtures rolled back. Draft remains unjournaled/uninstalled.
Next: synthetic extension coordination/recovery and packaging. Permanent schema,
actual media permissions/Save and deployment verification are later gates.

Latest media SQL validation, 2026-11-09:
[32 rollback-only checks passed](docs/phase4/VISUAL_CONTEXT_SQL_RESULTS.md) using
the real adapter/guards/export reader. Temporary DDL and fixtures rolled back;
0018 remains latest, no draft tables installed. Lifecycle CASE syntax corrected.
Next: remaining local decoder/inspection and SQL boundary gates before migration
promotion/live release. No new permanent database authorization was granted.

Current disabled media implementation, 2026-11-09:
[store/export slice](docs/phase4/VISUAL_CONTEXT_STORE_EXPORT.md).
Service, injected SQL adapter/handlers, source binding and complete v5 local
export path implemented; 578 tests/typecheck/Next build pass. No live activation.
Four-table SQL draft stays outside db/migrations/journal. Next: separately approve
[rollback-only SQL validation](docs/database/MEDIA_PRESERVATION_SQL_VALIDATION.md),
then resolve findings before migration promotion/permanent application. No Neon
access, real media/provider calls or ranking changes in this slice.

Current A1 preparation, 2026-11-09: [media preservation contracts](docs/phase4/VISUAL_CONTEXT_A1_CONTRACTS.md),
[25 isolated checks passed](docs/phase4/VISUAL_CONTEXT_A1_VALIDATION.md).
Trial storage: bounded bytea with independent intent/state/receipt/payload concerns;
media schema must ship with reviewed export catalog/version support. No migration
number/DDL or live route. Next: disabled store/handler + export/migration preparation,
then separately authorized SQL validation. Live acquisition remains NO-GO.

Latest visual A0, 2026-11-08: [15 synthetic browser checks passed](docs/phase4/VISUAL_CONTEXT_A0_RESULTS.md).
Isolated selection/parent/Blob journal prototype; no real sources/live integration.
Next: A1 preservation contracts, decoder/storage feasibility and export/deletion
preparation. Worker crash/resource-fetch gates remain; no visual migration or
provider/ranking activation yet.

Current visual-context design, 2026-11-08: [selected-image preservation design](docs/phase4/VISUAL_CONTEXT_CAPTURE_DESIGN.md)
separates binary capture from optional inferred interpretation. One selected
image, explicit origin/resource scope, unchanged V2 parent, separate durable
child intent/upload and complete deletion/export gates proposed. No migration
number, decoder/provider choice or runtime activation. [Acceptance matrix](docs/phase4/VISUAL_CONTEXT_ACCEPTANCE.md).
Next A0 uses synthetic data only; no real downloads/Saves or ranking changes.

Current evidence audit, 2026-11-08: [11-object local audit](docs/phase4/CONTEXT_EVIDENCE_FEASIBILITY_AUDIT.md)
inspected 92 records, validated 11 quote references, made zero provider calls or
DB writes. Source-property witnesses exist, but no automatic relevance verdict
is validated. Ray's form details are absent from inspected text/metadata; other
useful controls also have sparse evidence. No automatic context gate yet. Next
priority: bounded visual-context preservation design for selected image posts,
not another ranking cutoff or capture/provider/schema activation.

Current design, 2026-11-08: [context qualification proposal](docs/phase4/CONTEXT_QUALIFICATION_PROPOSAL.md)
prepared offline after .50 route rejection. Proposed transient task needs and
candidate contribution witnesses preserve cross-medium inspiration and exact
evidence scope. No implementation or recovery claim: frozen numeric features
cannot validate these judgments. Next is read-only local evidence feasibility
on existing cases, not more Saves/providers, label memorization or scalar tuning.

Current qualification decision, 2026-11-08: explicitly approved nine-query
comparison completed using actual current Ray receipt, not old vector features.
Top lists gain expected Ray Q19/rank 7 and already-SU C2/rank 7, with zero known
positive losses/new negative returns. Gate-level Q9 nevertheless newly admits
owner-IRRELEVANT Ray; its score exceeds the desired Q19 case. Proposed .50 rule
is NO-GO; no ranking change. [Evidence/reproduction](docs/phase4/D1_VERIFIED_RECEIPT_QUALIFICATION.md).
Next is a bounded context-sensitive qualification proposal on existing labels;
no additional captures/provider replay or threshold tuning to rescue this rule.

Current live acceptance, 2026-11-08: one approved fresh Ray Save processed with
all three jobs successful; current input/output receipt verified true, zero
other Snapshot runs. Old Ray Snapshot retained and Artifact reused. Approval
consumed; no more Save requests or provider replay. [Evidence/next payload](docs/phase4/D1_VERIFIED_RECEIPT_QUALIFICATION.md).
Qualification remains NO-GO. Automatic review rejected the separate nine-question
Gemini embedding comparison for insufficient explicit payload authorization;
no query was sent. Prepared diagnostic awaits that narrowly scoped approval.

Current runtime readiness, 2026-11-07: approved replacement localhost authority
imported into current-user Root after fingerprint check. App-only HTTPS health
200/ok, broad worker paused and dev extension rebuilt. One Ray Save window ready
and unused through 11:47:01 UTC/17:17 Asia/Calcutta. [Acceptance](docs/phase4/D1_RAY_RECEIPT_ACCEPTANCE.md).
No new real capture/provider or ranking change. Next is the owner-operated Save
and exact-request processing under existing fresh-Ray approval, never broad replay.

Current acceptance preparation, 2026-11-07: owner approved one fresh Ray Gunn
Save/provider run. [Preparation](docs/phase4/D1_RAY_RECEIPT_ACCEPTANCE.md) found
expired localhost TLS and no running app. Replacement CA is name-constrained,
six checks pass, fingerprint pinned; trust not installed. App-only launcher
generates a 25-minute source window at startup, with broad worker paused. Added
client Save-time gate against old outbox enrollment; 562 tests, TypeScript,
75 rollback-only SQL checks and build/package pass. No env edit, real capture
or provider call. New current-user TLS trust approval precedes launch/Save.

Current integration, 2026-11-07: [receipt worker and finite operator path](docs/phase4/D1_RECEIPT_WORKER_INTEGRATION.md)
implemented locally; opt-in defaults off and marks at most one new Save of one
canonical URL in a bounded window. Existing index/enrich contracts preserved.
All 561 tests, TypeScript, build/package and 75 rollback-only SQL checks pass.
No .env/provider/historical/ranking change. Fresh source/provider approval and
HTTPS/window readiness precede live receipt acceptance; qualification stays NO-GO.

Current application, 2026-11-07: explicitly authorized migration 0018 is installed
on Neon dev through DIRECT_URL. Exactly one migration applied; postflight shows
19 matching entries, 42 public tables and none pending. Installed-schema SQL
validation passes 48 rollback-only assertions; idempotency applies zero. No
real capture, receipt, provider processing, historical replay or ranking change.
Next is scoped worker integration before separately approved fresh acceptance.
See [application report](docs/database/INDEX_RECEIPT_MIGRATION_0018.md).

Current validation, 2026-11-07: [0018 rollback-only validation](docs/database/INDEX_RECEIPT_MIGRATION_0018.md)
passes 48 SQL assertions under explicit user approval. Fixtures and pending DDL
rolled back; ledger/schema presence and ten row counts unchanged. Postflight:
18 applied entries, 41 public tables, only 0018 pending. Migration and adapter
unchanged; fixture marker/constraint timing corrected. TypeScript passes.
Permanent 0018 application needs separate approval; ranking/providers unchanged.

Current preparation, 2026-11-04: [receipt storage migration 0018](docs/database/INDEX_RECEIPT_MIGRATION_0018.md)
and disconnected adapter/readback are ready for review with complete v4 export
compatibility. All 550 synthetic tests and TypeScript pass; read-only preflight
shows exactly 0018 pending, 18 applied entries and 41 public tables. Explicit
rollback-only SQL validation awaits authorization, followed by a separate
permanent migration decision. Ranking/worker activation and history unchanged.

Current validation, 2026-11-04: [D.1 receipt contract and decision](docs/phase4/D1_INDEX_RECEIPT_VALIDATION.md)
prepared without connecting worker/retrieval. All 548 synthetic tests and
TypeScript pass; 19 read-only SQL assertions validate vector digest formatting.
No application-table access in SQL, migration or live ranking change. Production
qualification remains NO-GO until real bindings, SQL adapter validation and
independent relevance controls exist; optimistic rank-5 Ray is not live recovery.

Current proposal, 2026-11-04: [source-bound qualification](docs/phase4/PROVENANCE_AWARE_QUALIFICATION_PROPOSAL.md)
has offline feasibility evidence only. Nineteen matched index receipts provide
zero verified vector-output bindings; the strict rule is a no-op. Optimistic
assumptions recover Ray at sketch rank 5 with no baseline-positive losses or
new judged irrelevant results, plus one unrated result. No ranking change is
approved. Next bounded work is the prospective receipt contract/storage design
and atomic writer/readback tests, before any schema or live ranking change.

Current update, 2026-11-04: current judgment revision 4 completes all 62
returned baseline appearances: 51 positive, 11 irrelevant, zero unrated. Full
set has 77 preserved/additive labels. Scores/ranks unchanged; no tested rule
approved. Next qualification proposal must protect these completed controls;
no further baseline-rating round needed for this snapshot.
See [comparison](docs/phase4/CURRENT_QUALIFICATION_COMPARISON.md).

Current update, 2026-11-04: current judgment revision 3 records Ray IRRELEVANT
for interactions, Figma USEFUL (explicit clarification), Zumtobel USEFUL for
simple design language. Baseline 50/60 positives, 9 irrelevant, 3 unrated;
scores/ranks unchanged. Ray sketch expectation preserved separately. No rule
deployed; last three baseline grades requested.
See [comparison](docs/phase4/CURRENT_QUALIFICATION_COMPARISON.md).

Current update, 2026-11-04: four Q7 grades explicitly USEFUL recorded in an
additive current-corpus revision 2. Baseline 48/58 known positives, 8 irrelevant,
6 unrated; scores/ranks unchanged across all variants. Gate .60 still adds three
judged irrelevant people; no rule deployed. Next three exact-context grades
requested. See [comparison](docs/phase4/CURRENT_QUALIFICATION_COMPARISON.md).

Current update, 2026-11-03: nine-context current-corpus feature snapshot frozen
read-only (746 rows, 67 preserved grades). Both current/historical baseline and
actual-scorer checks pass. Gate .60 recovers Ray but adds three judged irrelevant
people; other rules lose positives or retain unvalidated length risk. No rule
deployed. Four missing exact-context Q7 grades requested.
See [comparison](docs/phase4/CURRENT_QUALIFICATION_COMPARISON.md).

Current checkpoint, 2026-11-03: [D.1 current state](docs/phase4/D1_CURRENT_CHECKPOINT.md)
supersedes historical readiness notes below. Generic saved-memory population
drift corrected; 19/19 live planner controls, 527 tests and build pass. Actual
sketch retrieval restores full scope but Ray remains below the unchanged gate.
Next: bounded qualification analysis, no threshold deployment/backfill.
See [correction](docs/phase4/GENERIC_MEMORY_POPULATION_CORRECTION.md).

Current update, 2026-11-01: grouped v3 live acceptance passed on one fresh
owner-confirmed Kat capture. Seven exact roles (six grouped) reach Person
retrieval. Original natural product-management query now returns Kat only,
with four new product-role observations cited and unchanged similarity/ranking.
Old Kat snapshot baseline unchanged; no historical replay.
See [acceptance](docs/phase4/GROUPED_ROLE_CORRECTION.md).

Validation update, 2026-11-01: full production build passes for the grouped-title correction.

Current update, 2026-11-01: bounded grouped-title extraction implemented for
new v3 profile captures only. All 527 tests pass; local Kat roles 1->7, Rachel
3->6, ungrouped controls unchanged. Old v1/v2 pins retained, v2 reader check
passes. No database writes, provider export or ranking change in this task.
Live v3 acceptance remains pending. See [correction](docs/phase4/GROUPED_ROLE_CORRECTION.md).

Current update, 2026-11-01: owner-approved Rachel creation/association and
fresh v2 processing complete. Three exact single-role Person facts and Design
Lead Recall verified; grouped Epic Games roles remain omitted. Grouped omission
confirmed on Kat/Rachel and ready for bounded versioned implementation.
People now 18; frozen controls/grades unchanged. No app/ranking patch in baseline.
See [baseline](docs/phase4/GROUPED_ROLE_DIAGNOSIS.md).

Current update, 2026-11-01: grouped-role omission now CONFIRMED RECURRING
on Kat plus fresh owner-selected Rachel capture. Current local v2 extraction
recovers Rachel's three single-role titles but skips all three Epic Games child
roles. Narrow versioned grouped-title correction justified; no patch yet.
Rachel Person creation/association requires pending explicit owner decision.
See [recurrence](docs/phase4/GROUPED_ROLE_DIAGNOSIS.md).

Current update, 2026-11-01: profile row-attribution v2 live acceptance passed.
One owner-confirmed fresh Edoardo capture processed; five exact role facts,
two independent Frontend Developer locators, and Design Engineer Recall with
new v2 evidence verified. Old v1 snapshot baseline unchanged. No ranking or
owner-grade changes; grouped/within-row duplicates remain unresolved.
See [acceptance](docs/phase4/ROLE_ROW_ATTRIBUTION_CORRECTION.md).

Current update, 2026-10-31: repeated single-role titles now use exact unique
row plus within-row attribution, pinned to new profile captures only. Old
fingerprints/evidence retained. 515 tests pass; local replay expands Edoardo
and Karthikeyan roles 2 to 5 each, Kat unchanged. No DB writes/ranking change.
Live v2 acceptance remains pending. See [correction](docs/phase4/ROLE_ROW_ATTRIBUTION_CORRECTION.md).

Current update, 2026-10-31: Karthikeyan local inspection finds no grouped rows;
grouped omission remains Kat-only. Repeated title quote ambiguity is observed
on Kat/Edoardo/Karthikeyan. Next extension requires deterministic element-to-
normalized-offset attribution and version pinning, not first-match quotes.
No new app/data/provider changes. See [plan](docs/phase4/ROLE_ROW_ATTRIBUTION_PLAN.md).

Current update, 2026-10-31: narrow company-linked single-role correction passes
live Edoardo acceptance. Owner-confirmed identity, new snapshot processing,
two exact supported Person role facts and diagnostic role Recall verified.
No historical replay or ranking change. Grouped/duplicate role support remains
separate; Kat retrieval unresolved. See [result](docs/phase4/LINKED_ROLE_TITLE_CORRECTION.md).

Validation update, 2026-10-31: full production build also passes for the single-role correction.

Current update, 2026-10-31: recurring company-link single-role guard corrected
with bounded row/header checks and exact quote safeguards. 502 tests and app
typecheck pass. Local Edoardo replay recovers two exact roles; Kat remains
limited by grouped/ambiguous titles. No database writes or ranking changes.
See [correction](docs/phase4/LINKED_ROLE_TITLE_CORRECTION.md).

Current update, 2026-10-30: Edoardo local structural replay confirms the
company-linked role-title suppression independently of Kat. Narrow single-role
wrapper correction now meets recurrence rule; preserve unique quotes/identity
fences and keep grouped-role expansion separate. No application changes or
historical writes. See [scope](docs/phase4/EXPERIENCE_ROLE_RECURRENCE.md).

Current update, 2026-10-30: Kat identity confirmed and updated capture processing
passed. Actual query still no_match. Missing product evidence traced to grouped
Experience omission and company-link title guard; only Instructional Aide
projects to Person. One independent profile; narrow extraction proposal recorded,
implementation/ranking changes withheld pending scope/recurrence decision.
See [diagnosis](docs/phase4/PEOPLE_CONTEXT_EVIDENCE_DIAGNOSIS.md).

Current update, 2026-10-30: fresh Kat Save processed successfully (one bounded
snapshot; parse/index/enrich once each). Explicit provider approval received.
Person identity remains unconfirmed; existing review flow finds Kat. Owner
confirmation is next, followed by new-capture reparse and people-query check.
No app/ranking changes or historical processing.
See [acceptance](docs/phase4/PEOPLE_CONTEXT_EVIDENCE_DIAGNOSIS.md).

Current update, 2026-10-30: offline C1R evidence diagnosis confirms all five
people have only legacy notes, no structured facts, zero lexical/Concept
signals and equal note boosts. Similarity alone separates them. Next bounded
acceptance: one fresh Kat profile Save, inspect supported fields/identity before
proposing an extraction or ranking fix. No app/database changes.
See [diagnosis](docs/phase4/PEOPLE_CONTEXT_EVIDENCE_DIAGNOSIS.md).

Current update, 2026-10-30: C1R ratings complete (Kat USEFUL, Karthikeyan
SOMEWHAT USEFUL; Nivedha/Shreya/Edoardo IRRELEVANT). Revision 4 offline checks
pass. Withhold global 0.60 gate: it adds three judged irrelevant people alongside
two positive recoveries. Next diagnose supported role/context evidence before
proposing a correction. Production ranking/database unchanged.
See [review](docs/phase4/RANKING_SAFETY_REVIEW.md).

Current update, 2026-10-30: C1R partial explicit ratings recorded: Kat USEFUL,
Karthikeyan SOMEWHAT USEFUL. Other three qualitative role comments are not
standardized grades or notebook facts. Offline comparison rerun; production
ranking unchanged, three grades requested. See [review](docs/phase4/RANKING_SAFETY_REVIEW.md).

Current update, 2026-10-30: ranking safety review withholds the old length-based
candidate (unvalidated long-source risk) and rejects source-keyword halving
(six visible-positive losses). Threshold-only recovery is evaluated separately;
four additional people admissions need owner judgments. No production ranking
or database change. See [safety review](docs/phase4/RANKING_SAFETY_REVIEW.md).

Current update, 2026-10-30: contextual people routing/JSON population contract
corrected and validated (493 tests, type checks/build, 13 live planner controls).
Kat now routes Person-only Resurface but remains below unchanged ranking gate.
Trusted local HTTPS restored, data checksums unchanged, no new captures/history.
Ranking candidate still offline; see [correction](docs/phase4/PEOPLE_QUERY_ROUTING_CORRECTION.md).

Current update, 2026-10-22: explicit QX C3 ratings recorded (4 USEFUL,
3 SOMEWHAT USEFUL, profile IRRELEVANT). Candidate retains seven positives/QX
third and removes profile with one unrated replacement. Offline comparisons
pass; production unchanged. Long-source/routing/evidence gates remain open.
See [C3 revision](docs/phase4/QX_CONTROL_CAPTURE.md).

Current update, 2026-10-22: bounded QX Save passes identity/three jobs/Recall;
Resurface third, owner ratings pending. Eleven independent D.1 sources,
27 receipts/77 jobs. Captured text 310 tokens, not a long-source control.
C3 frozen separately; candidate retains QX third. No production ranking change
or historical work; see [capture](docs/phase4/QX_CONTROL_CAPTURE.md).

Current update, 2026-10-22: C2 has seven positive owner ratings, including Dhilip
profile USEFUL for this context. Combined candidate retains all seven, profile
rank 4; no global profile exclusion. QX selected but not saved; host already
allowed. Next bounded owner Save measures actual text/processing/retrieval,
without assuming long-source coverage. Production ranking unchanged.
See [controls](docs/phase4/RESURFACE_POSITIVE_CONTROLS.md).

Current update, 2026-10-22: genuine Kat/Gianluca controls inspected. Kat natural
query has a routing miss; mode-only diagnostic ranks her first under candidate.
Gianluca stays first but only 31 captured tokens, not a long-text control.
C2 owner judgments/long-source control pending, Person evidence limitations
explicit. No production ranking/routing/data change. See
[controls](docs/phase4/RESURFACE_POSITIVE_CONTROLS.md).

Current update, 2026-10-22: positive-control audit finds zero positive profile/
Person labels and no captured non-profile Artifact over 500 tokens (max 260).
Length-damping gains currently exercise one profile family; no production rule
selected. Genuine saved person/profile + query and long-source + query requested;
no new captures/database changes. See [coverage audit](docs/phase4/RESURFACE_CONTROL_COVERAGE.md).

Current update, 2026-10-22: both new offline candidate admissions explicitly
SOMEWHAT USEFUL. Judgment revision 2 rerun passes baseline assertions; combined
candidate yields 35/38 known positives, five irrelevant, Ray Gunn fifth without
losing baseline-visible positives. No production change. Positive profile/
long-source controls and remaining profile mismatches stay open.
See [evaluation revision](docs/phase4/RESURFACE_QUALIFICATION_EVALUATION.md).

Current update, 2026-10-22: frozen six-context qualification comparison complete.
Best observed offline candidate recovers Ray Gunn and lowers judged irrelevant
appearances 8→5 with no baseline-visible positive lost. Two unrated admissions
and remaining profile mismatches prevent a global validation claim. No production
ranking change; requested targeted judgments and need positive people/long-source
controls. See [evaluation](docs/phase4/RESURFACE_QUALIFICATION_EVALUATION.md).

Current update, 2026-10-22: Resurface diagnosis identifies zero-overlap semantic
gate rejection of Ray Gunn and incidental Activity-post lexical support for the
recurring irrelevant profile. Six contexts inspected; a lower gate admits
additional unjudged candidates and leaves profile mismatch. No ranking/code/data
changes. Next is a frozen-candidate qualification evaluation; D.1 stays stopped.
See [diagnosis](docs/phase4/RESURFACE_QUALIFICATION_DIAGNOSIS.md).

Current update, 2026-10-22: bounded topical Recall inflection correction
implemented; 493 tests, both type checks and ten-plan read-only real evidence
comparison pass. Both confirmed misses recovered; prior matches retained,
Resurface unchanged. Production build and natural-query planner/reader acceptance
pass; local HTTPS healthy. All 41 public-table checksums unchanged, 26 receipts/
74 jobs. No new captures,
database changes or historical processing; D.1 remains incomplete/stopped.
See [correction](docs/phase4/RECALL_INFLECTION_CORRECTION.md).

Current update, 2026-10-21: controlled Ray Gunn duplicate Save PASS: same
Artifact, separate Snapshot/Encounter/exact notes, one stable source identity,
three successful jobs. Narrow repost identity acceptance complete for this pair;
Recall inflection and Resurface omission remain open. Original unresolved
capture unchanged. Ordinary D.1 remains stopped; no ranking/historical repair.
See [acceptance](docs/phase4/REPOST_IDENTITY_CORRECTION.md).

Current update, 2026-10-21: fresh Ray Gunn repost acceptance passes stable outer
identity and all three processing jobs. Original unresolved capture unchanged.
Controlled Ray Gunn Recall passes, but natural design query fails on designs:
second independent topical inflection miss, CONFIRMED RECURRING IMPORTANT.
Sketch Resurface still omits it; owner confirms EXPECTED BUT MISSING,
three somewhat useful and three irrelevant results, no ranking change.
Live duplicate reuse pending; ordinary D.1 stays stopped. See
[acceptance](docs/phase4/REPOST_IDENTITY_CORRECTION.md).

Current update, 2026-10-21: narrow repost identity-scope correction implemented;
478 tests, both type checks, 37 rollback-only SQL checks and read-only regression
across ten independent sources pass. Historical L2-4 remains unresolved;
fresh browser Save acceptance is pending. Ordinary D.1 remains stopped,
backfill NOT READY TO PLAN. See [correction](docs/phase4/REPOST_IDENTITY_CORRECTION.md).

Current update, 2026-10-21: D.1 collection STOP at ten independent Saves.
L2-4 image repost is preserved but unresolved: two distinct activity IDs
in one card; parse succeeds, no Artifact or semantic jobs. Same structural
activity conflict observed independently on P1. Q16 Recall fails and Q17
omits the new source. Owner Q17: three somewhat useful, three irrelevant,
zero fully useful; expected omissions unspecified. Prioritize narrow repost identity-scope diagnosis;
no guessed mapping, code patch, ranking change or historical merge here.
Broader D.1 incomplete; backfill planning NOT READY TO PLAN. See the
[stop checkpoint report](docs/phase4/D1_CALIBRATION_STOP_REPORT.md).

Current update, 2026-10-21: L2-3 adds ninth independent D.1 source; stable
identity, clean v2 text and three successful jobs. Grounded Figma/Blender/
timing Concepts. Natural Recall failed because required reimplemented is
absent while source says reimplement; same-candidate inflection-only
diagnostic finds it. ISOLATED IMPORTANT gap, no patch. Resurface ranks it
second; unreconciled Obeny AI fragments both appear (ranks 3/5), separately
logged without merging. Owner Q15: six useful rows, profile irrelevant,
rank 8 unrated; duplicate distraction/expected omissions unspecified.
Profile mismatch now rated in five related contexts. No application/ranking
change. See [current checkpoint](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-21: Zumtobel W2-2 inspected, eight independent
D.1 sources. Delivery/identity/three processing jobs pass; neighboring-title
Concept leakage not reproduced (B remains isolated to Contra). Source-grounded
Concepts omit explicit typography/gradients: isolated MINOR omission, no
prompt change. Recall returns only Zumtobel; Resurface ranks it first,
owner USEFUL. Q13 ratings: six useful, one somewhat useful, profile
irrelevant (fourth rated context). No expected omission specified and no
application/ranking/history change. See
[current checkpoint](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-21: Bombas W2-1 captured and inspected, bringing
D.1 to seven independent sources. Stable exact-web identity and three
successful jobs; grounded hexagon/beehive Concepts. Neighbor-title leakage
NOT REPRODUCED on this page; B remains ISOLATED overall. Recall returned
only Bombas; contextual Resurface ranked it second, rated USEFUL. Full Q11
ratings: five USEFUL, two SOMEWHAT USEFUL, profile IRRELEVANT. Profile
mismatch recurs across Q7/Q9/Q11; cause undiagnosed, no ranking change.
No code/history change. Continue the selected batch one
source at a time; [current checkpoint](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-21: owner requested the next step after playback
acceptance. Resume D.1 one source at a time with selected W2-1 Bombas to
test the still-isolated neighboring-project hypothesis. URL preflight 200,
host already allowed, same controlled runtime restarted. Six independent
sources, 20 receipts, 58 succeeded jobs; no new capture counted yet and no
code/ranking/data repair changes. See [current calibration step](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-21: new-save playback normalization COMPLETE with
live L2-2 acceptance. Exact User reason highly detailed UI retained; same
stable Artifact, new evidence, v2 clean semantic text, live Concepts pixel
only. Three successful jobs, 25 read-only acceptance checks; old source
representation, observations and 55 prior job histories unchanged. Ordinary
calibration count six, remaining sources paused. No historical cleanup,
ranking change or deployment. See [final acceptance](docs/phase4/PLAYBACK_NORMALIZATION_CORRECTION.md).

Current update, 2026-10-21: playback-normalization correction implemented
under next-priority authorization. New post Saves pin v2; old evidence and
fingerprints remain valid. 463 tests, TypeScript checks and 58 rollback SQL
checks and production build pass. Five stored HTMLs replayed locally without
writes/providers. Local HTTPS 200; 55 old jobs unchanged and no old work
replayed. New-save live acceptance pending; no ordinary
calibration resume, old-data reprocessing or ranking change. See
[normalization correction](docs/phase4/PLAYBACK_NORMALIZATION_CORRECTION.md).

Current update, 2026-10-21: owner resumed D.1 with L2-2, now six independent
sources. Identity/processing pass, but video player/live stream Concepts
repeat P3's UI-noise failure (2/5 independent videos; noisy input 5/5).
Hypothesis A is CONFIRMED RECURRING, IMPORTANT; collection paused again at
the owner stop rule. Structural source-noise correction is justified before
more calibration, but no code/ranking change made. Q8 Recall found only the
intended post; Q9 ranks it fourth and owner rates it USEFUL. Owner ratings
are IRRELEVANT for rank 1 and USEFUL for ranks 2-8; no missing item
specified and no ranking tuning performed. See the
[current calibration checkpoint](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-21: narrow LinkedIn identity correction COMPLETE.
L2-1 live duplicate reuses one stable Artifact; second affected post P2,
saved without a note, resolves stably to a different source Artifact and
completed parse/index/enrich once. All three acceptance Saves produced
seven successful jobs/runs; original capture graphs and old job histories
are unchanged. Earlier snapshot-keyed Artifacts remain fragmented; separate
reconciliation would need review/approval. STOP: no ordinary calibration,
backfill or deployment. See [final identity report](docs/phase4/LINKEDIN_POST_IDENTITY_CORRECTION.md).

Current update, 2026-10-21: first affected source live duplicate PASS. Two
owner Saves reuse one stable ugcPost Artifact with separate immutable
Snapshots/Encounters/User notes. Four processing jobs succeeded once;
old job/run histories unchanged. Second-source live check pending; do not
resume ordinary D.1 captures or reconcile old fragments yet. See the
[live identity report](docs/phase4/LINKEDIN_POST_IDENTITY_CORRECTION.md).

Current update, 2026-10-20: owner-authorized narrow post identity correction
implemented for new Saves only. Both affected card IDs resolve to verified,
distinct ugcPost URNs. Unknown/conflicting post identity now preserves
captured evidence without registering a UUID-keyed Artifact. All 449 tests,
app/extension TypeScript, production build and 18 rollback SQL checks pass.
Local runtime ready; owner-operated duplicate acceptance is pending.
No historical merge, ranking/provider/content change or calibration resume.
See [identity implementation and acceptance](docs/phase4/LINKEDIN_POST_IDENTITY_CORRECTION.md).

Current update, 2026-10-20: D.1 collection paused at the owner's early stop
condition after five real saves. P2 and L2-1 reproduce the same IMPORTANT
missing-URN /posts/ identity mechanism (2/2 inspected examples); source
keys fall back to unique Snapshot IDs. Pure read-only resolver comparison
confirms a new Save would not reuse the identity key, without creating a
duplicate row. A narrow identity correction is justified before more
calibration, pending validation of safe URL/DOM semantics. No code patch,
database write, backfill or ranking tuning performed. Playback-derived
Concept harm remains LIKELY (1/4 videos); neighboring-project contamination
ISOLATED (1 web project). Partial Q7 owner judgments are logged, including
USEFUL for the new post and IRRELEVANT for the second-ranked profile.
See the [fifth-save stop report](docs/phase4/REAL_USE_CALIBRATION.md).

Current update, 2026-10-20: Milestone D is approved READY and D.1 real-use
calibration is now in progress. The separate read-only checkpoint excludes
the ten D acceptance saves from the new 10-20-save sample. The runtime is
healthy; no application/schema/provider/weight change or new identity
decision has been made. First owner-selected sources and current context
were initially pending; the owner has now selected three LinkedIn posts
and one Contra project for an intuitive-interaction context. Only the
selected Contra hostname was added to the local allowlist. All four new
saves completed twelve jobs on their first attempts. Five live retrieval
checks yielded hypotheses about playback-UI Concept pollution,
related-project bleed and source-identity/Recall limitations; none is
classified as a confirmed recurring defect. The next 6-10 owner-selected
saves will test recurrence and collect explicit usefulness judgments.
Eight next sources are selected (six LinkedIn, two &Walsh projects);
redirects/hosts are checked and local andwalsh.com access is prepared.
They are not counted as captures yet. Prior query feedback was aggregate
SOMEWHAT USEFUL; individual result ratings remain unspecified.
Application changes and ranking tuning remain on hold; no correction or
usefulness approval is claimed. Follow the [calibration log and correction gate](docs/phase4/REAL_USE_CALIBRATION.md).
Do not start historical backfill, deployment or broad redesign.

Current update, 2026-10-20: Milestone D is READY for the controlled local
new-save workflow. The real profile, distinct-note duplicate, post and web
cases passed; queued post work survived a runtime restart. Ten actual
Save requests resolve to three Artifacts, with thirty successful jobs,
no new People/reviewed relationships and no changed historical public
rows. The post ranked fifth for the approved live 3D question. All 436
tests and both TypeScript checks pass. Hosted activation, deployment and
historical backfill remain out of scope; Phase 3 as a whole is not marked
complete. See [final acceptance and operational limits](docs/phase3/MILESTONE_D_ACCEPTANCE.md).

Current update, 2026-10-19: Milestone D controlled Capture V2 implementation is PARTIALLY READY. New-source web capture, scoped durable semantic processing, V2 owner-note participation and private local activation tooling are implemented. Real profile/post/project capture and live post-capture retrieval remain pending; activation in .env stays off. No permanent database writes, schema changes, backfill or deployment occurred. See [implementation, validation, exact local setup and acceptance gaps](docs/phase3/LIVE_WITH_IT.md).

Current update, 2026-10-19: Milestone C pattern-support qualification is READY for the scoped correction. Readable role witnesses now qualify domain candidates before independent-Person counting; irrelevant notes cannot corroborate roles. Reflect applies constraint/date qualification and current reviewed Concept proof checks. No schema or stored data changed. See [the exact live results, support, validation and deferred attribution debt](docs/phase3/PATTERN_SUPPORT_QUALIFICATION.md). This does not mark Phase 3 complete.

Current update, 2026-10-19: the approved trajectory slice is complete locally. Immutable Person Observations now distinguish directed owner-reviewed transitions from unconfirmed chronology candidates and A+B co-occurrence. Confirmation, correction, withdrawal/archive, exact Concept resolution, precision-preserving chronology, Person career/Concept composition and Street evidence/history are implemented. All 394 tests, clean TypeScript, production build/package, 246 rollback-only SQL, 161 browser and 106 HTTP checks pass. No migration/permanent database change, provider, capture activation, backfill or deployment occurred. Phase 3 remains incomplete; no subsequent task was started. See [trajectory implementation, limits and EPFL/3D/Pattern readiness](docs/phase3/TRAJECTORY.md). Earlier updates below retain their historical status.

Current update, 2026-10-18: reviewed education (`educated_at` with optional study field) and employment (`employed_by`) now support direct Person Recall and AND combinations with Person Concept associations. Exact Organisation identity, current immutable User support and dedicated review/history protect results; no relationship propagates through an Artifact. All 380 tests, clean TypeScript, production build/package, 170 rollback-only SQL, 134 browser and 96 HTTP checks pass. No migration/permanent database change, provider, activation, backfill or deployment occurred. Phase 3 remains incomplete. See [implementation and limits](docs/phase3/EDUCATION_EMPLOYMENT.md). [Trajectory is a proposal only](docs/phase3/TRAJECTORY_PROPOSAL.md), awaiting approval.

Current update, 2026-10-18: typed reviewed-Concept retrieval now supports direct Person/Artifact associations, AND combinations and Artifact-scoped author/profile combinations. Exact active Concept identity, explicit question mentions and UUID disambiguation protect target selection. Current owner support is revalidated; interpretations remain separate from source mentions/inferred topics and cannot propagate to authors. All 371 tests, clean TypeScript, build/package, 115 rollback-only SQL checks (54 focused plus 61 retrieval regressions), 117 browser and 86 HTTP checks pass. No migration/permanent data change, real query/job, AI provider, activation, backfill or deployment occurred. See [reviewed Concept retrieval](docs/phase3/REVIEWED_CONCEPT_RETRIEVAL.md).

Current update, 2026-10-18: owner-reviewed Person/Artifact Concept associations are implemented locally, with exact reasons, frozen expected meaning, withdrawal/retry history and reverse Concept inspection. Source mentions, hashtags and legacy inferred links remain separate. Renamed/reclassified/inactive targets retire support in panels, generic inspection and ordinary retrieval. All 363 tests, TypeScript, build/package, 131 rollback-only SQL checks (70 focused, 46 typed retrieval, 15 memory), 109 browser and 86 HTTP checks pass. No migration/permanent data change, real decision/job, provider, activation, backfill or deployment occurred. Typed Concept filters and other relationship policies remain open. See [reviewed Concept associations](docs/phase3/REVIEWED_CONCEPT_ASSOCIATIONS.md).

Current update, 2026-10-18: typed Artifact retrieval now supports reviewed authored_by and profile_of constraints. Exact active Person resolution, literal question mentions, explicit UUID disambiguation and clarification guard identity selection. Current managed support is revalidated; rejected, candidate, conflicting and historical links cannot satisfy filters. Cited User relationship context cannot provide missing topical text or transfer Person facts. All 355 tests, TypeScript, build/package, 61 rollback-only SQL checks (46 focused and 15 memory regressions), 85 browser and 67 HTTP checks pass. No permanent database change, migration, real query/job, provider, activation, backfill or deployment occurred. Reverse traversal, further predicates and identity reconciliation remain open. See [typed relationship retrieval](docs/phase3/TYPED_RELATIONSHIP_RETRIEVAL.md).

Current update, 2026-10-18: Person and Artifact pages now provide read-only reviewed-authorship panels. Both directions share the source-review support checks and expose reasons, withdrawal history, co-authors, current-support counts and paged edges without inferring authors or adding a mutation path. All 346 tests, application TypeScript, production build/package, 92 rollback-only authorship/panel SQL checks, 78 browser checks and 67 HTTP checks pass. No permanent database change, migration, real decision/job, provider, backfill, capture activation or deployment occurred. Typed retrieval, other relationship predicates and identity reconciliation remain open. See [authorship panels](docs/phase3/AUTHORSHIP_PANELS.md).

Current update, 2026-10-18: explicit post authorship review is implemented locally. Owners select an existing Person, preserve a reason, and confirm or withdraw an immutable per-capture User assertion. Independent co-authors and repeated-capture support are retained; profile identity never supplies authorship automatically. All 344 tests, application TypeScript, production build/package, 60 focused rollback-only authorship SQL checks, 38 profile relationship regressions, 62 browser checks and 52 isolated HTTP checks pass. No schema/permanent data change, real decision/job, provider, backfill, capture activation or deployment occurred. Direct Person/Artifact author panels, typed retrieval and other relationships remain open. See [reviewed post authorship](docs/phase3/REVIEWED_POST_AUTHORSHIP.md).

Current update, 2026-10-18: reviewed `profile_of` relationships are implemented for future explicit captured-profile identity decisions. Versioned typed edges retain per-capture User proof support, preserve rejected/legacy rows and expose supported/conflicting/historical states through owner-protected Person/Artifact inspection. Different eligible captures naming different people remain unresolved. All 336 tests, application TypeScript, production build/package, 38 focused rollback-only relationship SQL assertions, 45 browser checks and 37 HTTP checks pass. No schema/permanent data change, real decision, backfill, provider, capture activation or deployment occurred. Other relationship types, typed retrieval and duplicate/ambiguous identity reconciliation remain open. See [reviewed profile relationships](docs/phase3/REVIEWED_PROFILE_RELATIONSHIPS.md).

Relationship regression verification also passes 63 identity, 44 reassignment and 40 creation SQL assertions: 185 rollback-only checks in total, with counts unchanged. A disconnected creation fixture's idle lock cleared without terminating a session; a transaction-local idle timeout now protects that fixture and its final rerun passes.

Current update, 2026-10-18: explicit reassignment of a sole current captured-profile identity is implemented locally. Owners select an existing replacement and enter a reason; one transaction retains both decisions, corrects the Encounter's current Person link, invalidates dependencies and queues new extraction. Ambiguous/rejected histories and inactive objects remain blocked. All 331 tests, application TypeScript, production build/package, 147 rollback-only SQL assertions (44 reassignment, 63 identity, 40 creation), 37 browser checks and 28 HTTP checks pass. No real correction/job, schema/permanent data change, provider, activation, backfill or deployment occurred. Reviewed duplicate/ambiguous identity reconciliation and supported typed relationships remain open. See [reviewed reassignment](docs/phase3/IDENTITY_REASSIGNMENT.md).

Database application, 2026-10-18: the user approved migration 0017 and the administrative runner applied exactly that migration to Neon dev through `DIRECT_URL`. Read-only preflight confirms 18 matching applied entries, 41 public tables and no pending migration. The installed schema now satisfies new-Person creation readiness; capture-v2 remains disabled. No real Person, identity decision, job, provider, backfill or deployment was submitted. The preparation updates below retain their earlier state; see [application report](docs/database/PERSON_CREATION_MIGRATION_0017.md).

Application verification: 40 installed-schema creation checks, 63 identity regressions and 14 export checks pass with fixtures rolled back and counts unchanged. The migration runner's idempotency rerun applies zero migrations. No code/build/browser suite was rerun for this database-only step; the prior preparation baseline is retained below. Reviewed reassignment/source reconciliation and supported typed relationships remain next product gaps.

Current update, 2026-10-18: creating a Person from a reviewed unresolved profile is prepared, with explicit name entry, immutable User proof and atomic Person/Encounter/parse writes. New people use UUID identity and no legacy profile URL. Migration 0017 only makes `person.profile_url` nullable; it is not applied, and UI/service creation remains gated on installed schema readiness. All 324 tests, application TypeScript, build/package, 42 rollback-only proposed migration/creation SQL checks, 63 identity regressions, 14 export regressions, 26 browser checks and 25 HTTP checks pass. No permanent schema/data change, real Person/job, provider, activation or deployment occurred. Applying 0017 requires new authorization beyond the previous approvals through 0016. See [migration review](docs/database/PERSON_CREATION_MIGRATION_0017.md) and [Person creation](docs/phase3/PERSON_CREATION.md).

Current update, 2026-10-17: captured-source pages now support explicit selection and confirmation of an existing Person without a prior Person link. Shared source/Encounter eligibility also protects the writer and Person inspection from new confirmations on inactive captures; historical decisions/replays and rejection remain separate. All 317 tests, application TypeScript, production build/package, 63 rollback-only identity SQL assertions, 16 synthetic-API browser checks and 17 built-app HTTP checks pass. Capture remains disabled; no schema, permanent data, real decision/job, provider, backfill or deployment changed. New Person creation, reviewed reassignment/duplicate reconciliation and typed relationships remain open. See [source-first identity review](docs/phase3/SOURCE_FIRST_IDENTITY_REVIEW.md).

Current update, 2026-10-17: source-backed recall/resurfacing without capture notes is implemented locally. Immutable per-capture text supplies Artifact/Encounter source evidence with exact representation/Unicode provenance, current-head/version checks and archive/link withdrawal. It creates no Person facts and does not search mutable display text. All 315 tests, both TypeScript checks, production build/package, 60 rollback-only source SQL assertions and 15 memory-query regressions pass. Capture remains disabled; no schema, permanent data, provider, historical backfill or deployment changed. Next product work is reviewed source/Person reconciliation and supported relationships; worker/deployed rollout verification remains open. See [source-backed recall](docs/phase3/SOURCE_BACKED_RECALL.md).

Current update, 2026-10-17: v2 source/Artifact resolution and Snapshot/Encounter linking are implemented locally, preserving repeated attention, exact URL variants and separate unidentified sources without assigning a Person/author. Retired/conflicting source mappings preserve original captures unlinked; fenced text projections resist out-of-order completion. The destructive rebuild is retired and the legacy parser rejects v2 snapshots. All 308 tests, both TypeScript checks, production build/package, 36 source-resolution SQL checks, 37 pipeline regressions and 18 isolated HTTP checks pass. All fixtures rolled back; no activation, schema, real notebook mutation, backfill or deployment changed. Source-backed retrieval without capture notes is next. See [source resolution and remaining work](docs/phase2/SOURCE_ARTIFACT_RESOLUTION.md).

Current update, 2026-10-17: installed Chrome verification passes 34 assertions for real storage isolation, worker/alarm recovery, offline/lost-ack delivery, restart/reload persistence, explicit auth resume and quota handling. A full-quota receipt bug is fixed with an atomic acknowledged-source transition and recoverable receipt marker. All 302 tests, both TypeScript checks and production build/package pass. Normal installation/update and natural idle/sleep timing remain unverified. No activation, app database, real capture/job, backfill or deployment changed. Source/Artifact resolution and Encounter linking without guessed Person identity is the next implementation slice. See [verification report](docs/phase2/INSTALLED_EXTENSION_VERIFICATION.md).

Current update, 2026-10-17: extension v2 outbox/background/overlay integration is connected locally and packaged as 0.2.0. Trusted local persistence, bounded retries, explicit auth resume, acknowledgement receipts and truthful queued/saved feedback replace immediate success claims, repeat-save suppression and automatic profile scrolling. All 298 tests, application/extension TypeScript, production build/package and 14 actual-content-script/synthetic-runtime Chrome checks pass. No real capture, database, worker, backfill, activation or deployment changed. Installed-extension suspension/offline/quota/access-isolation checks are next, followed by coordinated worker/source-resolution rollout. See [extension integration](docs/phase2/EXTENSION_OUTBOX_INTEGRATION.md).

Current update, 2026-10-17: separate gated capture-v2 and finite parse-worker runtime entry points are connected locally. The capture gate remains off and no real worker ran. All 285 tests, application/extension TypeScript, production build, 37 rollback-only SQL pipeline checks and 18 isolated built-app HTTP checks pass. No schema, real data, provider, backfill or deployment changed. Extension background/outbox/overlay integration, source resolution and recurring worker-host verification remain open. See [runtime preparation and next steps](docs/phase2/CAPTURE_RUNTIME_PREPARATION.md).

Current update, 2026-10-17: Person/Concept pages now present recorded encounter trails, context and evidence, with legacy projections and hashtag/inferred associations explicitly labelled. Stale Concept counts and implied Person neighbourhood relationships are retired from these pages. All 278 tests, TypeScript, production build, 31 rollback-only trail SQL checks, 15 Person regression checks and 16 signed-out HTTP checks pass. No schema, real notebook mutation, backfill or deployment occurred. Supported relationship/trajectory enrichment and authenticated browser checks remain gaps. Capture-v2/outbox and durable-worker activation preparation is the next slice. See [Person/Concept presentation](docs/phase3/PERSON_CONCEPT_TRAILS.md).

Current update, 2026-10-13: owner-protected Artifact/Encounter/captured-source pages and original-byte downloads are implemented locally, with exact paginated text, context, evidence/history and archived inspection. Street/Walk link to internal inspection. All 272 tests, TypeScript, production build, 23 rollback-only inspection SQL checks, 15 Person-reader regression checks and 19 HTTP checks pass. No migration, real source download, backfill or deployment occurred. Authenticated browser/large-corpus checks remain pending; Person/Concept completion is the next local step. See [inspection integration](docs/phase3/MEMORY_INSPECTION.md).

Current update, 2026-10-13: Walk verification passed 11 two-connection rollback-only Neon contention assertions and 15 headless Chromium checks of the real component with synthetic API responses. Mobile/native keyboard, hidden-tab exposure cancellation, stable retries/lost acknowledgements and completion navigation passed. All 266 tests and TypeScript pass; production behavior was unchanged. No real owner login/Walk, migration, backfill or deployment occurred. Deployed authenticated end-to-end verification remains pending. Artifact/Encounter inspection is the next local migration gap. See [verification report](docs/phase3/WALK_VERIFICATION.md).

Current update, 2026-10-13: the local Walk page/routes now use persistent sessions, current evidence and explicit visibility-based exposure. GET does not create sessions/events; Start/Resume and stable-ID actions use owner write/origin checks. Withdrawn stops close without replacement. The old due selector/interval writer/draft generator are removed from the live path. All 266 tests, TypeScript, production build, 70 rollback-only SQL checks and ten built-route HTTP checks pass. No real Walk, new migration, backfill or deployment occurred. Browser/visibility/mobile/keyboard and contention checks remain pending. See [live Walk integration](docs/phase3/LIVE_WALK.md).

Current update, 2026-10-13: migration 0016 was explicitly authorized and committed on Neon dev through DIRECT_URL. Preflight confirms 17 matching applied entries, 41 public tables and no pending migration. Installed-schema Walk validation passed 59 rollback-only checks and export passed 14; fixtures rolled back/counts stayed unchanged. Idempotency applied zero migrations. No real action, application backfill, private export file or deployment occurred. The prior 258-test/TypeScript/build baseline stands; live session-backed Walk integration is next. See [application report](docs/database/WALK_MIGRATION_0016.md). Earlier entries retain preparation history.

Current update, 2026-10-13: migration 0016, Drizzle definitions/snapshot/journal and complete Walk export compatibility are prepared. The exact 38-table schema retains v2; the complete 41-table schema exports v3. All 258 synthetic tests, TypeScript, production build, no-change schema regeneration, 59 rollback-only migration/export checks and 14 current-schema export checks pass. Read-only preflight confirms 16 matching applied entries and only 0016 pending. No permanent migration, backfill or deployment occurred. New authorization is required for 0016 before subsequent live Walk integration. See [migration review](docs/database/WALK_MIGRATION_0016.md).

Current update, 2026-10-13: persistent Walk session/event services and a three-table SQL proposal are prepared. Membership is frozen at zero to three stops, completion survives navigation, timezone/context changes cannot refill, exposure is separate from selection, and archived stops close without replacements. Selection reasons retain evidence references. All 255 synthetic tests, TypeScript, production build and 47 rollback-only proposed-schema SQL checks pass. Proposed tables are absent after validation; no migration, backfill, real action or deployment occurred. Drizzle/export preparation precedes permanent migration approval and live Walk cutover. See [persistent Walk preparation](docs/phase3/WALK_SESSIONS.md).

Current update, 2026-10-13: contextual Walk composition and a checked read-only candidate adapter are prepared for People/Artifacts, including profile-only People and current immutable notes. The live legacy action adapter no longer fabricates contact after draft intent; clipboard outcomes are truthful. All 251 synthetic tests, TypeScript, production build, 15 rollback-only Walk SQL checks and eight HTTP checks pass. The new selector remains disconnected until persistent sessions/attention events enforce no refill and durable feedback. Legacy scheduling is still active and Phase 5 is incomplete. No migration, backfill or deployment occurred. See [Walk slice and next steps](docs/phase3/CONTEXTUAL_WALK.md).

Current update, 2026-10-13: the interrupted local v2 query integration is complete for this slice. Street queries read current observations and unmapped legacy User notes, display finite evidence matches with provenance/uncertainty, and no longer invoke the earlier answer pipeline. Query HTTP input is strictly bounded and owner/origin protected. All 243 synthetic tests, TypeScript, production build, 15 rollback-only Neon SQL checks, and nine built-route HTTP checks pass. No real query, schema migration, backfill or deployment occurred. Provider evaluation, v2 saved queries, contextual Walk and browser verification remain pending. See [live query integration](docs/phase3/LIVE_MEMORY_QUERY.md). Earlier entries retain history.

Current update, 2026-10-12: new Person notes append immutable User observations; revisions preserve original text through the correction service. Exact text and retry IDs are retained. Legacy in-place PATCH is retired, and earlier notes remain preserved/read-only until reviewed backfill. All 233 synthetic tests, TypeScript, production build and 17 rollback-only authoring SQL checks pass; built-note rejection smoke passed five HTTP assertions. No real note, schema migration, bulk backfill or deployment occurred. V2 recall/resurfacing cutover and browser verification remain pending. See [immutable authoring](docs/phase3/IMMUTABLE_NOTES.md). Earlier entries retain history.

Current update, 2026-10-12: Person archive controls now preserve inspectable history and suppress archived/aliased Persons from active legacy readers. Notes and Walk writes enforce registry locks. ORM/direct SQL pools are separated to protect timestamp/JSON codecs; restart application processes. All 228 synthetic tests, TypeScript, production build and 119 rollback-only compatibility SQL checks pass. The final built app passed 12 HTTP smoke assertions. No real Person archival, migration, backfill or deployment occurred; browser verification and remaining reader/capture migration stay pending. See [archival integration](docs/phase3/PERSON_ARCHIVE_UI.md). Earlier entries retain their history.

Current update, 2026-10-12: the Person page now has dedicated captured-profile identity inspection and explicit confirm/reject controls. Conflicting associations are not automatically resolved, and unsupported/archived captures cannot be confirmed. All 226 synthetic tests, TypeScript, production build, 20 rollback-only identity inspection/decision SQL checks, and 10 built-identity HTTP checks pass. No real identity decision, schema migration, backfill or deployment occurred; interactive browser verification and broader Person/capture migration remain pending. See [identity integration](docs/phase3/IDENTITY_INSPECTION.md). Earlier entries retain their history.

Current update, 2026-10-12: the Person page now has stored observation/evidence inspection and explicit confirm/correct/reject/archive controls under owner sessions. Historical text/truth layers and decision history are retained; identity proofs require separate review. Person metadata is now protected before name lookup. All 221 synthetic tests, TypeScript, production build, 15 rollback-only inspection SQL checks, and 11 built-inspection HTTP checks pass. No new migration, backfill, real review or deployment occurred; interactive browser verification and further Person-page migration remain pending. See [inspection integration](docs/phase3/OBSERVATION_INSPECTION.md). Older entries retain preparation history.

Current update, 2026-10-12: the local review route connects all seven prepared review/archive services to owner-session write authorization and exact HTTPS Origin checks. All 217 synthetic tests, TypeScript, production build, 131 rollback-only Neon review SQL checks, and 10 built-route HTTP rejection checks pass. No real review, new migration, backfill, or deployment was performed; inspection/review UI and HTTPS browser verification remain pending. See [review integration](docs/phase3/REVIEW_ROUTE.md). Earlier entries retain their history.

Current update, 2026-10-12: the local export route now serves the reviewed v2 notebook format under owner-session authorization. The partial legacy exporter was removed; Settings reports download failures. Buffered delivery enforces a 4 MiB cap with explicit failure rather than partial output. All 214 synthetic tests, TypeScript, production build, 14 rollback-only export SQL checks, and 13 built-route HTTP rejection checks pass. No migration, private export file, or Vercel deployment was created; restoration remains deferred. See [export integration](docs/export/MEMORY_EXPORT_V2.md). Earlier entries retain their history.

Current update, 2026-10-12: owner-password configuration passes the private readiness check. Dashboard login/logout, page authentication, and async API guards now use revocable owner sessions in the local codebase; extension capture keeps its separate credential. All 212 synthetic tests, TypeScript, the production build, and 22 built-app HTTP smoke assertions pass. No Vercel deployment or database mutation was performed; HTTPS browser login/cookie verification remains pending. The ledger remains 16 applied entries. See [dashboard integration](docs/phase3/DASHBOARD_AUTH.md). Earlier statements below retain preparation history.

Current update, 2026-10-12: owner-session server composition and private auth:status checks are prepared. All 207 synthetic tests and TypeScript pass. The selected HTTPS origin is saved locally and passes the private readiness check; owner-password configuration remains unready and the runtime database URL is configured. Live login remains disconnected, no database or Vercel deployment was changed, and the ledger remains 16 applied entries. See [server integration contract](docs/phase3/OWNER_RUNTIME.md). Older entries below retain historical counts/state.

Current update, 2026-10-12: migration 0015_shared_login_throttle was explicitly authorized and committed on Neon dev through DIRECT_URL. The ledger has 16 matching applied entries and no pending migrations; actual-schema throttle validation passed 21 rollback-only checks with state/counts unchanged, and an idempotency rerun applied zero migrations. The preparation baseline remains 200 synthetic tests and TypeScript passing. Password enrollment is unconfirmed and live login remains disconnected. See [throttle contract](docs/phase3/LOGIN_THROTTLE.md). Earlier updates below retain their historical counts and migration state.

Update, 2026-10-12: migration 0014 was explicitly authorized and committed on Neon dev through DIRECT_URL. The ledger now has 15 matching entries and no pending migrations. Actual-schema session validation passed 19 checks with fixtures rolled back and state unchanged; an idempotency rerun applied zero migrations. The preceding 211-check complete SQL baseline and 39-check pre-application session run remain separate. The synthetic baseline is 196 passing tests with TypeScript/schema-drift checks passing. Live login/routes, password enrollment, throttling, backfill, and restoration verification remain pending. See [session migration report](docs/database/SESSION_MIGRATION_0014.md).

Phase 0 evidence and open gates: [baseline](docs/phase0/BASELINE.md), [acceptance cases](docs/phase0/ACCEPTANCE.md), and [recovery procedure](docs/phase0/RECOVERY.md). Restoration verification remains explicitly deferred. The initial unchanged-database restriction was superseded for the authorized Neon dev migrations/SQL validation. That authorization did not include application backfill or production cutover. See [Phase 1 status](docs/phase1/STATUS.md). Later phase descriptions retain their preparation history; the dev validation report identifies the schema and SQL now exercised.

Continued local work is recorded in [Phase 2 status](docs/phase2/STATUS.md). Preparing later-phase modules does not assert that earlier database release gates have passed or enable production writers.

The explicit review HTTP boundary is now prepared and tested for observation/identity review and archival. It requires an injected revocable-session permission policy and configured origin; no live route is enabled. See [HTTP contract](docs/phase3/REVIEW_HTTP.md) for action payloads, private error handling, checks, and remaining integration dependencies. This step introduced no SQL changes or new database writes.

A provider-based owner login/logout boundary is now prepared with secure cookie issuance, a mandatory login throttle, single-device logout, and owner-derived all-device revocation. No provider or live route is configured; pending session migration 0014 remains unapplied. See [session HTTP contract](docs/phase3/SESSION_HTTP.md). This slice changed no SQL or database state.

The user selected private owner-password login. Its salted scrypt provider is prepared, along with a session-protected export v2 download factory. Neither loads actual credentials or activates a route. See [password setup contract](docs/phase3/OWNER_PASSWORD.md) and [export integration](docs/export/MEMORY_EXPORT_V2.md). All 189 synthetic tests and TypeScript pass; credential enrollment, throttle deployment, migration 0014 application, and live integration remain pending.

Local initial password setup is now implemented as `npm run auth:setup`, with hidden confirmed input, hash-only `.env` updates, preservation/concurrent-edit checks, and Next-compatible hash escaping. Seven synthetic enrollment tests pass; the current synthetic suite has 196 passing tests and TypeScript passes. The actual repository `.env` was not read/modified by this slice, and no database action was run. The user must enter their private password locally before credential configuration can be completed; throttling and live integration remain pending. Migration 0014's applied state is recorded in the current header/report.

This document proposes implementation order, scope, safeguards, and release gates. It does not authorize implementation, database changes, deployment, or destructive replay. The proposed domain contract is in [DATA_MODEL_V2.md](DATA_MODEL_V2.md).

## 1. Target and authority

Deliver a private memory of people and their work that preserves why they caught the user's attention and makes those discoveries useful again. Prioritize Recall and Resurface on Street, a Person memory page, inspectable evidence, and a finite contextual Walk.

The October 10 updated PRD governs product requirements; the October 10 updated design brief governs the target art direction. The September 20 documents explain legacy decisions. The approved audit supplies the repository findings. Instructions embedded in reference documents are not new execution authorization.

The existing app implements an earlier product hypothesis, not an accepted specification. Existing behavior, schema, UI contracts, and passing typechecks do not establish product correctness. Evaluate each component against the new PRD: reuse it when it demonstrably supports the target; restructure or remove it when it does not. If implementation or design guidance conflicts with product behavior, the new PRD wins.

Preserve user-authored data, source evidence, and reference continuity during migration. This does not require preserving obsolete code, algorithms, screens, database layout, generated classifications, or assumptions. Stable IDs can survive through mappings and aliases while physical storage and application boundaries change.

Repository `design-reference/DESIGN.md` and `docs/micro-interactions.md` still prescribe superseded behavior and styling. Reconcile these references before UI implementation; do not silently combine the old and new visual systems. Proposed details below are engineering recommendations, not claims that the PRD specifies an exact schema or ranking formula.

## 2. Baseline

| Area | Observed implementation, subject to validation | Migration gap |
| --- | --- | --- |
| Home | Street already renders `QuerySurface` | Updated prompt, first-save guidance, object/evidence composition |
| Storage | Postgres, Drizzle, pgvector; stable existing UUIDs | Encounter, Observation, source-neutral identity, evidence relations |
| Capture | MV3 LinkedIn extension; snapshots commit before parsing | Durable retries, immediate acknowledgment, repeated encounters, other selected sources |
| Parsing | Replaceable adapter, quarantine, health, partial coverage | Fact-level evidence and identity-preserving replay |
| Enrichment | Versioned role classification, concepts, synthesis | Input invalidation, durable jobs, reasons and provenance |
| Retrieval | Semantic + structural people search | Notes, education/organization/place constraints, context, abstention |
| Answers | Typed blocks and source snippets | Validated evidence IDs; source/inference separation |
| Person/Concept | Notes, facts, posts, shared concepts | Encounter trail, full artifacts, why-noticed, evidence-backed relationships |
| Walk | Three artifacts, diversity, ending | Profile participation, contextual selection, dismissal and history |
| Design | Whitespace, offset margins, finite lists | Ink/blue/red hierarchy, provenance cues, contrast and fast utility motion |
| Controls | Export, motion, extension download | Complete export, deletion, disclosure, sessions and source controls |

Audit validation: application and extension TypeScript checks passed with incremental writes disabled. Runtime rendering, live database state, provider calls, capture latency, deployment limits, and browser accessibility were not verified. Establish these baselines during implementation; do not treat static findings as measured production behavior.

### Disposition of the earlier hypothesis

| Existing choice | Target disposition | Required justification |
| --- | --- | --- |
| Postgres/Drizzle/pgvector; source adapter boundary | Candidate for reuse | Meets source-neutral domain, evidence, and recovery contracts |
| Snapshot storage and validation/quarantine | Reuse or restructure | Preserves originals without blocking durable Save or unresolved encounters |
| Typed Street block renderer | Reuse the composition approach; revise the contract | Supports people, artifacts, encounters, and inspectable evidence |
| People-only query planner and separate answer retrieval | Restructure | One coherent evidence population and updated Recall/Resurface/Reflect jobs |
| Population gate and citation fallback | Remove | Conflicts with first-capture recall and validated provenance |
| Due/overdue scheduler and four-action interval grammar | Replace | Contextual finite rediscovery, meaningful dismissal, no eventual-due obligation |
| LinkedIn URL as Person identity; post/request-only artifacts | Replace as domain assumptions | Source-neutral identity and authored work across supported sources |
| Topic promotion and concept dedupe thresholds | Re-evaluate; replace/remove if unsupported | Improves recall or relationships without losing provenance or useful concepts |
| Shared-secret dashboard authentication | Restructure | Revocable sessions and proportional privacy controls |
| Parchment/terracotta styling and long utility ceremony | Retire | Updated brief and accessible, immediate utility feedback |
| Placeholder Atlas and experimental City | Remove from MVP navigation unless useful; revisit later | Concrete memory job and implemented behavior, not sunk implementation effort |
| Existing generated summaries and classifications | Retain historical attribution; validate/recompute active use | Existing output is not established fact |

## 3. Scope

### Required before the migrated MVP is ready

- Preserve existing identities, snapshots, user text, and supported historical associations.
- Represent every distinct save as an Encounter, separate from deduplicated Person/Artifact objects.
- Make user reasons and observations searchable, with clearly marked inferred reasons when useful.
- Support useful recall from one captured person; remove the three-person retrieval gate.
- Apply semantic and structured constraints coherently and expose supporting evidence.
- Provide full captured artifact/source inspection and a Person encounter timeline.
- Compose a short Walk using age, salience, diversity, and dismissal; explain meaningful selection reasons.
- Use the updated visual direction, non-color provenance cues, and accessible controls.
- Complete recoverable export, deletion, provider disclosure, and essential session/source controls.

### Staged expansion

LinkedIn profile/post capture ships through the new contract first. Personal websites/portfolios and clearly authored articles/projects follow as explicit adapter releases. The updated source-neutral model must support them from the start; a LinkedIn-only release must disclose its narrower source coverage.

Basic correspondences and richer Concept pages follow reliable Recall/Resurface. A saved project table is optional later: explicit context in a query request is sufficient initially.

### Deferred

Fully visual Atlas, broad universal clipping, annual retrospective, deep low-volume correspondence synthesis, social collections, automatic outreach, complex CRM, learned ranking, and project integrations. City and the placeholder Atlas have no protected place in the migrated MVP; remove them from the active experience unless they support a concrete target job. Their existing implementation does not justify roadmap priority. Do not promise districts at a fixed collection size without implemented behavior.

## 4. Non-negotiable migration invariants

1. Preserve existing user/source references using stable UUIDs or explicit mappings/aliases when restructuring. Do not preserve erroneous entity resolution or an obsolete physical schema merely to keep a row unchanged.
2. Raw snapshots and user-authored text remain recoverable. Backfills never overwrite originals with generated text.
3. Retry of one save request creates one capture/Encounter; a new intentional save creates another Encounter even for the same artifact.
4. Every meaningful generated claim has a truth layer and validated support, or explicitly states that historical support is unavailable.
5. No invented encounter context, note revisions, contact events, published dates, or resurfacing history.
6. Replay/backfill is resumable and idempotent; running it twice preserves reference mappings and correctly recomputed results. Existing derived counts are not a correctness target.
7. Artifact deduplication never deduplicates attention history. Entity merges retain aliases and evidence.
8. User observations outrank weak inference; inference rejection does not delete source facts.
9. The graph is internal support for memory jobs. No user ontology maintenance is required.
10. No review backlog, eventual-due obligation, or dismissal action that increases resurfacing pressure.

## 5. Implementation phases

### Phase 0 — Baseline, decisions, and recovery

Scope: inspect live schema/migration state, actual capture samples and data volume; document the deployment's request/job limits; inventory schema consumers and private metadata loaders. Confirm the proposed object-reference integrity strategy and capture/source identity rules in the companion model.

For each subsystem, record reuse, restructure, replace, or remove, with a new-PRD requirement and supporting validation. Write acceptance cases from the target behavior, not snapshots of the old implementation. Audit historical merges, inferred fields, and aggregates before promoting them into v2 active data.

Prepare a versioned full-fidelity export and verified database backup/restore path before any backfill. Establish representative Recall/Resurface tasks with expected matches and absent-topic cases. Reconcile design guidance with the updated brief. Mark the current `reparse` command unsafe for v2 migration.

Deliverables: consumer inventory, reconciliation queries, recovery procedure, deterministic fixtures, query evaluation cases, and final physical-schema decisions. Relevant files: `lib/export.ts`, `scripts/reparse.ts`, `db/schema/*`, `design-reference/DESIGN.md`.

Original exit gate: restore works in an isolated environment; current identifiers and user/source data can be accounted for; migration assumptions are explicit. Restoration verification is deferred by explicit user instruction for local implementation work. This exception does not authorize database writes or establish migration readiness.

### Phase 1 — Additive domain and historical backfill

Depends on Phase 0, with the user-authorized restoration deferral described above. Prepare the v2 tables/fields and integrity constraints described in `DATA_MODEL_V2.md`, retaining legacy readers and columns. Once database execution is separately authorized, register existing object IDs, add source identities, create profile artifacts, and backfill capture Encounters and Observations using explicit migration keys. Under the current read-only constraint, prepare and validate code without executing these transformations.

Recover only supported history. Preserve snapshotless notes as Person/Artifact user observations. Tag existing generated summaries/classifications as legacy inference with unverified derivation where evidence is unavailable. Preserve legacy scheduling/contact assertions without inventing events.

Do not reset concepts or reuse cumulative edge updates after deleting links. Rebuild derived co-occurrence aggregates from the authoritative active assertion set. Add reconciliation for missing links, orphan references, multiple authors, and quarantined captures.

Deliverables: additive migrations, resumable backfill, mappings/checkpoints, dry-run report, integrity queries. Relevant files: `db/schema/*`, `db/migrations/*`, `lib/merge*.ts`, `lib/parsers/run.ts`.

Exit gate: repeated backfill produces stable mappings and correctly recomputed results; all original captures and notes are accounted for, including unresolved ones. Legacy readers remain usable only as a temporary recovery path. Their behavior is not a release acceptance criterion. Rollback preserves additive records and new capture data.

### Phase 2 — Durable capture and extraction

Depends on Phase 1. Introduce an extension outbox and a persisted idempotency key per intentional Save. Store snapshot, capture Encounter, and optional user reason atomically before acknowledgment. Parse/enrich asynchronously through leased, retryable jobs; quarantine does not erase the Encounter.

Remove same-session repeat-save suppression. Avoid blocking Save on automatic full-page scrolling; capture available content with honest coverage, and make fuller recapture explicit. Replace the confirmation ceremony with immediate state feedback and distinguish queued locally, saved durably, and failed.

Track input fingerprints so richer body text, changed roles, education, and reasons invalidate affected derived records. Resolve identity conflicts transactionally. Validate source adapter outputs and preserve excerpts/locators. No automatic aggressive profile fetching.

Deliverables: versioned capture contract, outbox/retry behavior, processing lifecycle, adapter evidence contract. Relevant files: `extension/*`, `app/api/capture/route.ts`, `lib/capture/*`, `lib/parsers/*`, `lib/merge*.ts`, `lib/enrich/*`.

Exit gate: failed delivery survives reload; retry creates no duplicate Encounter; repeated Save creates a new Encounter; parse/provider failures preserve captures; recapture refreshes stale derivations. Acknowledgment latency is measured separately from enrichment time.

### Phase 3 — Retrieval and evidence-first answers

Local progress: baseline Recall/citation fixes, disconnected planning/retrieval/structured-answer orchestration, immutable snapshot text/locator schemas (unapplied migration 0012), injectable persistence/read-only reader adapters, versioned LinkedIn normalization/field extraction, fenced processing integration, explicit identity confirmation/rejection, typed capture-field derivation references (unapplied migration 0013), and current-input derivation filtering are prepared. Rejection and parse-head invalidation share a transaction; historical retries never reset later identity choices. See `docs/phase3/STATUS.md` for validation and remaining gaps. Phase 3 remains incomplete; no database changes or provider evaluation were performed.

Depends on Phases 1–2. Plan requests as Recall, Resurface, or Reflect without requiring UI mode tabs. Remove the population gate for Recall. Index original notes/reasons, artifact text, extracted facts, and clearly typed inference; education and employer/location cues must not depend solely on generated summaries.

Add explicit school, organization, place, source, encounter-date, and relationship constraints. Preserve ambiguous dates and identities. Retrieve a coherent candidate/evidence set for mixed queries before synthesis. Add relevance thresholds and uncertain-match/abstention states; calculate coverage for the actual query population.

Use stable evidence IDs in bounded model context and validate returned claim citations. Remove fallback that treats all retrieved documents as support for unresolved citations. Generated summaries can help retrieval but cannot masquerade as source material. Reflection requires a defined population and evidence coverage; otherwise explain insufficient support.

Deliverables: planner/ranker contract, typed evidence response, evaluation report. Relevant files: `lib/search/*`, `lib/ask/*`, `lib/query/*`, `app/api/query/route.ts`.

Exit gate: first-capture recall, note-only clues, EPFL-plus-topic filtering, coherent mixed queries, absent-topic abstention, and valid citations pass. User observations have a tested ranking advantage over equally relevant weak inference.

### Phase 4 — Street, Person, Artifact, and updated design

Depends on Phase 3; design exploration may begin after Phase 0. Extend the typed block registry with Artifact, Encounter, evidence, and optional correspondence presentations. Keep concise answers and finite object lists.

Street uses the updated prompt and real first-save examples. Person shows identity → why noticed → encounters → trajectory → work/ideas → supported correspondences/relevance → source access. Provide complete Artifact reading and immutable snapshot inspection. Concept shows appearances through people/artifacts and personal observations, rather than acting primarily as a folder with counts.

Replace parchment/terracotta tokens with contrast-tested paper/ink/ink-blue/signal-red roles; exact hex values and font selection remain prototype decisions. Use visible truth labels alongside type/color. Reserve ceremony for meaningful discovery; utility feedback remains fast. Reduced motion preserves relationships and avoids unnecessary timer waits.

Deliverables: revised reference guidance, reusable provenance/evidence components, source inspection, first-save onboarding. Relevant files: `app/*`, `components/query/*`, `components/person/*`, `components/sheet/*`, `lib/views/*`, `app/globals.css`, `app/frame.css`.

Exit gate: readers can identify why a result appeared, their own words, source facts, inference, and next action. Keyboard/mobile submission, focus, dialog behavior, reading order, source access, and text contrast are verified in browsers.

### Phase 5 — Contextual finite Walk

Depends on Phases 2–4. Replace due-date selection with a transparent candidate score over age, user salience, repeated encounters, optional explicit/recent context, novelty/change, diversity, and negative feedback. Weights are an evaluation decision; do not invent a trained ranking system.

Include People, Artifacts, and later supported Correspondences. Store a bounded Walk session, selected stops, selection reasons, actual exposures, and actions. Profile-only captures participate. Dismissal reduces resurfacing; low-value objects can fade without becoming due. A completed session does not refill on navigation.

Provide open/linger, keep/useful, reduce resurfacing, and optional contact. Draft generation and clipboard actions report their actual outcomes. Only explicit user confirmation changes contact state; opening a profile or copying text does not prove contact.

Deliverables: selector, event history, session boundary, accessible controls. Relevant files: `lib/walk/*`, `components/walk/*`, `app/api/walk/*`.

Exit gate: a session ends after at most three stops, survives navigation, includes profile-only candidates, explains meaningful reasons, and decreases exposure after dismissal. No backlog/overdue signal remains.

### Phase 6 — Privacy, controls, cutover, and cleanup

Depends on Phases 1–5; authorization/metadata fixes and provider disclosure can ship earlier. Separate revocable dashboard sessions from capture credentials; protect private metadata loaders; add logout and proportionate request/login protections.

Implement deletion, inference correction/rejection, source/adapter permissions, provider disclosure, and complete versioned export. Verify deletion invalidates search, jobs, correspondences, caches, and restored-reference assumptions. Verify provider requests follow the configured controls.

Cut over readers in stages behind reversible deployment/configuration switches. Retire the legacy interval scheduler and unsafe replay path after target-PRD acceptance and recovery gates pass; reproducing old behavior is not required. Temporarily retain old storage for recovery, then remove obsolete code, routes, projections, and tables through a reviewed cleanup once reference continuity and user-data recovery are verified.

Exit gate: privacy/data controls work, full export/restore works, v2 readers account for legacy and new captures, and rollback preserves data created after cutover.

### Phase 7 — Selected sources and useful correspondences

Depends on the v2 capture/evidence contract. Add personal websites/portfolios, then clearly authored articles/projects. Resolve cross-source identities conservatively; ambiguous authors remain unresolved without blocking capture.

Add evidence-backed correspondences to Street/Person/Concept/Walk with uncertainty and dismissal. Only then evaluate Atlas, collection reflection, and trajectory clusters against concrete user questions. Reflection/Atlas may remain deferred without blocking the migrated MVP.

## 6. Historical mapping and unknowns

| Legacy data | Migration treatment |
| --- | --- |
| Person/Artifact/Concept/Organisation | Keep IDs; register references; add source identities |
| Profile snapshot without artifact | Create/reuse a profile-page Artifact; preserve original snapshot and Person IDs |
| Snapshot | One historical capture Encounter per snapshot, including quarantined/unlinked captures |
| Snapshot-linked note | Current known user text linked to that Encounter; original capture-time wording may be unknown |
| Snapshotless note | User Observation; no invented capture Encounter |
| Role/education/skill/headline history | Retain IDs/data; attach evidence only when recoverable |
| Synthesis/domain/mode | Legacy Inferred observations; preserve prompt/model metadata and support uncertainty |
| Hashtags/concept links | Preserve source terms and inferred assertions separately; flag unavailable inferred wording |
| Schedule | Preserve as legacy state; at most one last-known action record, never a fabricated full history |
| Artifact relationship status | Legacy assertion; no invented sent/replied timestamp or confirmed contact event |
| Saved query | Preserve IDs/text; version or replan routing; retain original routing for inspection |

Existing note edits have no revision timestamps. Do not label a note's current body as its original capture-time body. Artifact published dates, missing past actions, and original unsupplied motivations remain unknown.

## 7. Validation and release gates

| Gate | Required evidence |
| --- | --- |
| Identity/history | Original references resolve through stable IDs/mappings; snapshots/notes accounted for; no duplicate retry encounters |
| Replay | Two runs produce identical mappings, validated active assertions, and correctly recomputed counts |
| Recall | One-person corpus; note-only cue; school-plus-topic; transition with uncertain dates |
| Reasoning | Mixed answer/list coherence; unsupported-topic abstention; citation integrity; inference labeling |
| Capture | Offline/reload retry; repeated intentional saves; quarantine; richer recapture; concurrency |
| Walk | Profile candidate; three-stop boundary; resume; dismissal suppression; no false copied/contact state |
| Controls | Export/restore; deletion closure; inference rejection; private metadata; session revocation |
| Design | Actual-use contrast; keyboard/screen reader; mobile submission; reduced-motion equivalents |

Add meaningful assertion-based tests for these contracts. Keep the live `test-search` script as supplementary evaluation, not a regression suite. Run app/extension typechecks and an isolated production build for implementation changes; never use production mutation scripts as tests.

A passing legacy test or typecheck is insufficient when it encodes the earlier hypothesis. Update or remove such tests and validate the new PRD's outcomes. Compatibility is required for retained user data and references, not for superseded scheduling, ranking, navigation, or response composition.

Record capture acknowledgment latency, recall success on user-authored tasks, source/person/artifact opens, usefulness feedback, and incorrect inference reports with minimal necessary logging. Do not optimize streaks, review completion, or feed depth. Set numeric targets after baseline measurement rather than inventing them here.

## 8. Cutover and rollback procedure

1. Verify full backup/export and restoration in isolation; record schema version and reconciliation baseline.
2. Deploy additive schema and compatible writers before enabling new readers. Use dual-write only inside defined atomic transactions, with explicit retry keys.
3. Backfill in checkpointed batches; reconcile historical and newly arriving captures without pausing or losing them.
4. Compare old/new retrieval and views on controlled fixtures and representative captures; inspect privacy and evidence failures.
5. Enable v2 readers by surface, then enable contextual Walk. Keep the legacy data available read-only.
6. On failure, disable new readers/selectors and continue accepting captures through a compatible writer. Preserve v2-only records; do not restore an old backup over newer user data.
7. If legacy readers cannot represent newer source types, retain a compatible read-only inspection path rather than hiding or deleting those captures.
8. Perform destructive cleanup only after separate review, stable operation, and verified export/restore. Keep migration checkpoints and identity aliases.

## 9. Decisions to finalize before their dependent phase

| Decision | Proposed default | Needed by |
| --- | --- | --- |
| Object reference integrity | Shared reference registry with stable subtype UUIDs and enforced subtype contract | Phase 1 |
| Capture idempotency | Client-generated request UUID per Save; reuse only for retry | Phase 2 |
| Background execution | Durable database jobs with leases/retries; hosting worker choice after limits are inspected | Phase 2 |
| Historical evidence | Preserve unknown support explicitly; no generated reconstruction presented as fact | Phase 1 |
| Person/entity ambiguity | Keep candidates separate until deterministic evidence or user confirmation | Phase 2 |
| Ranking weights/thresholds | Transparent deterministic baseline tuned on recall fixtures | Phases 3/5 |
| Walk boundary | Persisted local-day session, up to three stops, explicit timezone | Phase 5 |
| Palette/fonts | Prototype and contrast-test updated roles; no fixed hex/font prescription yet | Phase 4 |
| Snapshot retention | Preserve by default; explicit deletion/export controls and disclosed provider handling | Phase 6 |
| Source expansion order | LinkedIn through v2 first, then personal sites/portfolios, then authored articles/projects | Phase 7 |

Phase 0 added inspection tooling, synthetic evidence tests, and documentation. Phase 1 now prepares domain schemas, unapplied migrations, and deterministic dry-run planning. Database transformation, new capture writers/readers, UI changes, hosting changes, and release actions remain future work.
