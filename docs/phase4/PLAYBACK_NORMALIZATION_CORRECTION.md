# Playback UI normalization correction

2026-10-21. Owner authorized the next D.1 correction priority after
independent P3 and L2-2 captures produced video-player/live-stream Concepts.
Scope: structural normalization of new LinkedIn posts. Implementation,
automated checks, production build, local readiness and **fresh owner-operated
live acceptance PASS**. Ordinary calibration stays paused.

## Diagnosis and change

Both failing stored cards retain Video.js data-vjs-player regions. Generic
text walking traversed the loading status, time/stream indicators, subtitle
settings and accessibility announcements along with post prose. Both also
retain a distinct caption-display region with translate=yes, aria-live=off
and aria-atomic=true. These are DOM observations, not inferred video content.
L2-2 additionally has a sibling timer/mute overlay: role=button with the
accessible name Video player controls, beside a Video.js player.

The new post normalizer excludes the structural player subtree, retaining
visible figcaption, itemprop=transcript and the observed caption-display
region. Hidden/inert regions and dialogs remain excluded. Nested caption
markers are emitted once. The sibling control overlay is excluded only
when its UI role/name and player association match. This is not a global
word filter: genuine post prose about live streams, video players or
playback controls is preserved. No Concept label blacklist or prompt change.

Scope limits: reaction counts, author/header text and neighboring project
extraction are unchanged. Unknown player structures are not guessed away.
Unmarked transcripts/captions inside an otherwise recognized player cannot
be recovered reliably; explicit supported content markers are required.
The affected real captures had empty observed caption displays, so caption
retention was exercised in structural regression/SQL fixtures, not claimed
as observed spoken content in those videos. No media/track download or
video understanding was added.

## New-save version pinning and old evidence

New social-post Saves pin Snapshot parser_version to
linkedin-post-captured-text-v2. That marker selects the v2 text normalizer
and parse fingerprint. The marker is set when inserting a new Snapshot;
no existing Snapshot is rewritten and no migration is required.

Legacy posts keep linkedin-captured-text-v1 and their exact prior
fingerprints, plaintext, representation IDs, locators and inferred Concepts.
Profile and generic-web normalization retain their current versions. The
processor validates the pinned version against its leased fingerprint;
readers and semantic input select the corresponding representation version.
Old evidence is not hidden merely because a new normalizer exists. Semantic
model/prompt versions and ranking weights remain unchanged.

No job is enqueued to update an older Snapshot. Existing worker sweeps
continue finding their already-completed inputs. A future deliberate Save
of an existing source can update that Artifact's current display/semantic
head normally; it preserves the previous Snapshot/Encounter/observations.
That is new-save processing, not historical backfill or reconciliation.

## Automated validation

- **463 tests pass**, including 14 new structural/version/evidence checks.
- Application and extension TypeScript checks pass.
- **58 rollback SQL assertions pass**, with mock providers only. The actual
  new-save/parse/index/enrich/reader path receives clean text, preserves raw
  gzip HTML and meaningful captions, reuses one Artifact with separate Saves,
  and performs four jobs for two near-simultaneous Saves (two parse, newest
  index/enrich). Replay and a repeated worker cycle cause no extra work.
- The SQL check confirms 19 existing captured-source evidence entries
  remain readable with identical text, IDs and provenance. All test records
  are rolled back and confirmed absent afterward.
- Read-only local replay of five independent real stored post HTMLs:

| Source | Legacy characters | New characters | Legacy representation / raw hash |
| --- | --- | --- | --- |
| P1 Rive City | 1031 | 777 | Unchanged / verified |
| P2 vehicle cluster | 850 | 596 | Unchanged / verified |
| P3 audience game | 468 | 213 | Unchanged / verified |
| L2-1 Obeny AI | 1372 | 1117 | Unchanged / verified |
| L2-2 handcrafted pixel | 375 | 107 | Unchanged / verified |

Player loading/stream/timer/mute UI is removed in local v2 replay; post prose
remains. These new strings are diagnostic cache only, not stored replacement
representations. The normalizer does not rewrite HTML or source identity.
Before rebuild: 19 real receipts, 55 jobs, all succeeded; no pending work.
Private replay/checkpoint/test/build artifacts are in the ignored local
real-use-calibration-d1 cache.

## Provider evaluation boundary

Automatic approval review rejected a proposed diagnostic-only external
Concept-provider call on five previously saved captures: old-content
reprocessing/egress was outside the current authorization. It did not run.
The replacement validation stayed local/read-only and used mock providers
inside rollback SQL. Therefore no new live Concept quality result is claimed
for those stored captures. Existing erroneous labels remain as history.

A fresh deliberate acceptance Save, using the ordinary authorized capture
workflow, can validate actual provider Concepts on the new version. It must
not be simulated by resubmitting stored HTML or silently rerunning old jobs.

## Local readiness and live acceptance

### Final owner-operated acceptance: PASS, 2026-10-21

The owner deliberately saved L2-2 once with exact reason **highly detailed
UI**. This uses a fresh browser gesture and new captured HTML, not replayed
stored source. The corrected path was observed end to end:

| Check | Result |
| --- | --- |
| Source identity | Same stable ugcPost Artifact as earlier L2-2; source resolution matched |
| Captured evidence | New immutable Snapshot and Encounter; separate exact User reason |
| Raw HTML | Player markup retained in original gzip source |
| Version | Snapshot marker and representation both use linkedin-post-captured-text-v2 |
| Semantic text | Source post text retained; player loading/stream/time/subtitle and timer/mute overlay absent |
| Live Concepts | Only pixel, inferred/partial, bound to the new representation; no newly inferred video player or live stream |
| Source grounding | pixel is literal source vocabulary but still generic/BORDERLINE; no claim that the model understood the visual UI |
| Note boundary | highly detailed UI remains User interpretation, not silently promoted into source-only Concepts |
| Processing | Parse/index/enrich succeeded on attempt one; three runs, current heads; 768-dimensional embedding |
| Earlier representation | Exact v1 hash still matches the pre-fix inspection |
| Historical observations | Earlier observations retain exact prior values; no deletion or rewrite |
| Old processing | Checksums of all 55 pre-acceptance jobs/runs unchanged |

Read-only acceptance assertions: **25 PASS**. Exact evidence is in ignored
player-live-acceptance.json. Total receipts now 20, total jobs 58. Ordinary
D.1 independent-source count remains six; this is an acceptance repeat,
not another independent source for recurrence.

The previous erroneous observations and Artifact-level Concept links are
retained as history. The current reader's active inferred evidence for this
Artifact contains only the new pixel observation. This correction does not
claim to delete old Concept links or repair historical Concept-bridge data.
Artifact display/embedding/head updated normally from the new Save; older
Snapshot text and provenance remain immutable. Reaction counts and header
text remain in normalized input, outside this correction's scope.

One newly captured failing source now has successful live acceptance.
The other failing source P3 and the three counterexamples were checked by
local normalization replay, not external old-record re-enrichment or new
live captures. No cross-template universal guarantee is claimed.

**Correction complete for new-save behavior. Stop here:** no automatic
continuation of the remaining calibration batch, historical reprocessing,
ranking tuning, portfolio extraction change or deployment.

### Readiness and original acceptance procedure (completed above)

Production build and extension packaging passed; the rebuilt controlled
runtime returns trusted HTTPS 200. The existing activation window
(2026-10-19T16:55:41.321Z) and four exact hosts are preserved. Background
launcher PID is recorded in the ignored player-runtime.pid file. No hosted
deployment, schema change or broader capture activation is involved.

After rebuild/restart: 19 receipts and 55 jobs, all succeeded; an observed
worker cycle attempted zero parse/semantic jobs and reported historical_queue
false. Comparing all 41 public tables to the pre-rebuild checkpoint found
40 unchanged, including source representations, observations, Concepts,
jobs and runs. Only processing_head differs because its existing enqueue
routine refreshes timestamps even for completed identical inputs. That
behavior was not changed. This is not a claim of a byte-for-byte unchanged
database while the normal bounded worker is running.

Owner action requested: refresh the Alex Barashkov **Every pixel is
handcrafted** post and Save once, with an optional genuine note. Extension
source did not change for this correction. This is one bounded acceptance
Save of the failing source, not resumption of the remaining selected batch.

Inspect stable Artifact reuse; separate new Snapshot/Encounter/reason;
unchanged raw captured HTML with player controls; v2 normalized text without
those controls; version-bound index/enrich inputs; actual inferred Concepts
and uncertainty; completed job/head history; exact old immutable evidence.
Meaningful or empty Concept output is acceptable for a short source; no
visual meaning should be invented. Owner usefulness is not inferred from
scores. Do not tune ranking from this acceptance result.

## Files

- lib/retrieval/normalize.ts: structural exclusion and retained content.
- lib/processing/parse-input.ts: version constants/selection/fingerprints.
- lib/capture/v2-postgres.ts: pin new post version at Save.
- lib/processing/extraction.ts and postgres-extraction.ts: honor pinned input.
- lib/processing/apply-extraction.ts: admit the new representation version.
- lib/retrieval/captured-source.ts and postgres-reader.ts: version-bound
  source evidence with legacy compatibility.
- lib/processing/capture-semantic.ts: select the pinned source version.
- scripts/phase2/post-player-normalization.test.mjs: structural regressions.
- scripts/capture/validate-player-normalization.mjs: rollback integration.
- Model/status/calibration documentation: scope and validation evidence.

No identity resolver, extension UX, provider prompt/model, ranking, portfolio
extraction or historical data correction is included.
