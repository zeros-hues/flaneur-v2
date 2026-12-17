# Milestone D.1 current checkpoint

Updated Design Brief Overhaul (Phases 1–6) implemented across app & extension, 2026-12-15:
aligned Flaneur with `docs/Flaneur_Design_Brief_Updated.md` (ink-led editorial modernism:
`--paper: #F8F7F4`, `--paper-raised: #FFFFFF`, `--ink: #141413`, `--ink-quiet: #5C5A55`,
`--margin-text: #66635D`, `--ink-faint: #D6D3CC`, `--ink-blue: #1B3B6F`, `--signal-red: #B82925`)
and `docs/micro-interactions.md`:
- Phase 1: Added `lib/motion/tokens.ts`, `lib/provenance/descriptor.ts`,
  `components/provenance/ProvenanceMark.tsx` & `provenance.css`, updated `app/globals.css`
  (WCAG AA/AAA contrast, `::selection`, `caret-color`, pointer-gated growing link underlines,
  1.8% tactile micro-grain), `app/frame.css`, `components/ink/InkLine.tsx` (`blue`/`red` tones),
  and `components/sheet/sheet.css`.
- Phase 2: Elevated Street (`/`) (`components/query/QuerySurface.tsx`, `query.css`, `MemoryBlock.tsx`,
  `AnswerBlock.tsx`, `BlockRenderer.tsx`) — GPU `translateY` lift replacing layout height animation,
  `clip-path` focus extent, 4-layer `<ProvenanceBlock>` with zero inline styles, ink-blue synthesis cues,
  and contemporary observational copy.
- Phase 3: Elevated Walk (`/walk`) (`components/walk/Walk.tsx`, `walk.css`) — composed hairline start
  form, `<ProvenanceBlock>` stop evidence, `--ink-blue` selection reasons, `:has()` pointer-gated
  sibling recede (`0.55`), and zero `grid-template-rows` layout animation.
- Phase 4: Elevated Person & Inspection (`components/person/Notes.tsx`, `person.css`,
  `app/person/[id]/page.tsx`, `ObservationInspector.tsx`, `components/inspection/MemoryDetail.tsx`,
  `ObservationEvidence.tsx`, `SourceIdentityReview.tsx`, `SourceAuthorshipReview.tsx`,
  `inspection.css`) — `--signal-red` user note provenance, reserved-slot 1200ms `"kept"` fade,
  hairline review inputs, and architectural `--paper`/`--paper-raised` Snapshot contact-print plates
  with zero warm-parchment remnants.
- Phase 5: Unified City (`CityView.tsx`, `city.css` with `--ink-blue` hover/focus edge & neighbor
  emphasis), Atlas (`app/atlas/page.tsx`, `atlas.css` with 300ms staggered contemporary cold start),
  Settings (`Settings.tsx`, `settings.css`, `NotebookExport.tsx` with `--signal-red` new-results
  cue and inline `"thinking..."` export state), Login (`OwnerLogin.tsx`, `auth.css`), and Extension
  UI (`extension/lib/ui/host.ts`, `extension/options.html`).
- Phase 6: Added `scripts/phase3/design-system.test.mjs` verifying WCAG AA/AAA palette contrast math,
  CSS custom-property resolution across all 12 stylesheets, absence of banned layout animations &
  retired tokens, 4-layer provenance invariants, motion token ordering, and extension DOM/manifest
  contracts (`host_permissions: []`).
Local verification (`.\scripts\visual-context\verify-local-gates.ps1`) passed end-to-end:
694/694 unit tests (93 files), app + extension TypeScript typechecks, read-only media preflight,
default-off production build + trace check, staged decoder build + trace check, and clean
default-off restoration rebuild + trace check. No Neon mutation, live media activation, CDN host
permission, or `git push` performed.

Owner Snapshot inspector UI, Extension Options craft, v5/matrix tests & Gate 4 runbook prepared (default-off), 2026-12-15:
implemented Workstreams A–E:
- Snapshot archival contact-print inspector (`lib/media/inspection-view.ts`,
  `components/inspection/SnapshotMediaInspector.tsx`, `components/inspection/inspection.css`,
  mounted in `app/snapshot/[id]/page.tsx`) — silent (`null`) while disabled or absent, with
  museum-mount aspect-ratio frame, photographic develop-in, `InkLine` colophon rule, calm
  warm-paper lightbox, focus-safe 2-step inline erasure, and dignified tombstones.
- Refined paper-and-ink Extension Options (`extension/lib/media-options.ts`,
  `extension/options.html`, `extension/options.ts`, plus options-only default-off `media-list`
  guard in `extension/lib/messages.ts` and `extension/background.ts`), keeping `#media-section`
  hidden while disabled.
- Added v5 media export round-trip tests (`scripts/visual-context/media-export-roundtrip.test.mjs`)
  and 7-route auth/CSRF/lifecycle + UI view-model tests (`scripts/visual-context/media-routes-matrix.test.mjs`).
- Added Gate 4 operator trial runbook (`docs/phase4/VISUAL_CONTEXT_GATE4_TRIAL_RUNBOOK.md`)
  and single-command non-destructive local verification script (`scripts/visual-context/verify-local-gates.ps1`).
Local shell execution pending (`.\scripts\visual-context\verify-local-gates.ps1`); no Neon
mutation, live media activation, CDN host permission, or `git push` performed.

Gate 4 readiness, inspection & preflight slice prepared (default-off), 2026-12-15:
added `parseMediaCaptureWindow(env)` in `lib/media/runtime-config.ts`, privacy-safe
origin-redacted Snapshot media inspection (`lib/media/inspection.ts` + default-off owner
route `GET /api/media/v1/snapshots/[snapshotId]`), default-off content-script post-media
capture bridge (`extension/lib/media-post-capture.ts`), and read-only operator preflight
CLI (`scripts/visual-context/media-trial-preflight.mjs`, `npm run media:preflight`).
All live gates stay strictly off (`app/api/capture/v2/route.ts` supplies no media window,
`extension/background.ts` keeps `MEDIA_PRESERVATION_ENABLED=false`, `extension/manifest.json`
has zero CDN host permissions).

Gate 3 default-off `/api/media/v1/*` routes & runtime config prepared, 2026-12-15:
added `lib/media/runtime-config.ts`, `lib/media/runtime.ts`, and six default-off Next.js 16
routes (`register`, `intents/[id]`, `intents/[id]/upload`, `original`, `withdraw`, `cancel`)
bound to `createOwnerProtectedMedia` + `postgresMediaStore` (returning `503 media_disabled`
unless explicitly configured via env; `app/api/capture/v2/route.ts` still supplies no media
enrollment window; `extension/manifest.json` still has zero CDN permissions). Updated
`lib/media/packaging-config.mjs` (`routeTraceGlob` for `/api/media/v1/intents/[id]/upload`),
`verify-app-traces.mjs`, `app-packaging.test.mjs`, and added `media-runtime.test.mjs`.

Gate 1 passed & Gate 2 (`0019_snapshot_media`) promoted, 2026-12-15:
Step 1 (`5864495`) was pushed to `origin/main`, read-only Neon `db:check` confirmed
19 applied migrations / 42 public tables on PostgreSQL `18.7 (1a43115)`, and
`node scripts/database/validate-media.mjs --rollback-sql` passed all **83 rollback-only checks**
(`concurrencyChecks: 8`, `rollbackOnly: true`, `permanentChanges: false`, `providerCalls: false`).
With explicit owner authorization for Gate 2, `docs/database/drafts/snapshot_media_v1.sql`
was promoted verbatim into `db/migrations/0019_snapshot_media.sql` (19 `--> statement-breakpoint`
statements) + `db/migrations/meta/_journal.json` (`idx: 19`). Updated
`scripts/database/validate-media.mjs` for 19/20-entry dual mode, updated
`scripts/database/validate-export.ts` to allow the 46-table v5 catalog, and added
`scripts/visual-context/media-migration.test.mjs`. Live media routes, CDN host permissions,
and capture enrollment remain off.

Default-off extension media coordinator & lock-order checks implemented, 2026-12-15:
added production-shaped, default-off extension modules (`extension/lib/media-journal.ts`,
`extension/lib/media-delivery.ts`, `extension/lib/media-coordinator.ts`), typed `media-*`
messages in `extension/lib/messages.ts`, and a fail-closed `MEDIA_PRESERVATION_ENABLED = false`
guard in `extension/background.ts` (zero CDN `host_permissions` in `extension/manifest.json`,
unchanged V2 text Save/outbox/payload hash). Added four rollback-only two-connection
advisory-lock order checks (`validateMediaLockOrderConcurrency` for `(1790703955, 1)` ->
`(1790703955, 3)`) in `scripts/database/validate-media-enrollment.ts` and wired them into
`scripts/database/validate-media.mjs` (`--rollback-sql`), plus 10 unit tests in
`scripts/visual-context/media-coordinator.test.mjs`. Local tests, both typechecks,
`npm run build` (rebuilt `extension/dist/background.js` + `public/flaneur-extension.zip`),
and `npm run media:verify-traces` completed cleanly. Live media routes, permanent media DDL
(`0019`), CDN host permissions, and live capture enrollment remain off pending explicit approval.

Default-off production packaging boundary implemented, 2026-12-14:
root `next.config.mjs`, shared `lib/media/packaging-config.mjs`, anchored root
`.vercelignore`, `.gitignore` (`decoder-runtime/`), `npm run media:stage-app`, and
`npm run media:verify-traces` are implemented and verified. Ordinary `npm run build`
remains default-off; `npm run media:verify-traces` confirms all `37` `.nft.json` traces
(`3,978` entries) have `0` `.env`, escaping, missing, `lib/media`, or `decoder-runtime`
entries; `npm run media:validate-deployment` reuses `buildNextMediaConfig` and passes
`5/5` raw-trace checks (`228/228`). Live media routes, permanent media DDL, and shipping
extension acquisition remain off. See
[production packaging review](VISUAL_CONTEXT_PRODUCTION_TRACE_REVIEW.md).

Linux Vercel Build Output CI passed & `main` synced, 2026-12-14:
[Linux run 49338661902](https://github.com/zeros-hues/flaneur-v2/actions/runs/49338661902)
on Ubuntu 24.04 / Node `22.23.5` (`codex/media-vercel-output-20261113` at `48f3bf4`, zero
deployments) passed `12/12` verifier tests and both credential-free Vercel builds: default
`filePathMap` mode (`290` entries, `130` `decoder-runtime` assets, `0` missing, `0` `.env`,
`probeRouteFound: true`, `vercelIgnoreDecoderCollision: false`) and `--standalone` mode
(`522` unique files, `130` materialized `decoderAssets`, `0` `.env`, `0` escaping links).
`main` is pushed to `origin/main`, extension `0.3.1` (`extension/dist/` and
`public/flaneur-extension.zip`) and `next build` succeeded cleanly. Production app
packaging boundary, permanent media DDL, and live media activation remain pending. See
[Linux CI evidence](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Vercel Build Output packaging root cause resolved & repo checkpointed, 2026-12-14:
existing uncommitted D.1/0018/extension-0.3.1/visual-context work was checkpointed into
six atomic commits on `main` with `.gitattributes` (LF normalization). Inspecting
`@vercel/cli-support@65.15.0` confirmed that default `vercel build --prod` (`standalone=false`)
stores `FileFsRef` entries (compiled route and all 135 `decoder-runtime` assets) inside
`.vc-config.json`'s `filePathMap` rather than materializing them in `api/probe.func`, and
that `.vercelignore` previously collided with `decoder-runtime/` for prebuilt uploads.
`inspect-vercel-layout.mjs`, `vercel-output-gate.mjs`, `inspect-vercel-linux-output.mjs`,
`prepare-vercel-smoke.mjs`, and `decoder-deployment.mjs` now verify both `filePathMap` and
`--standalone` modes fail-closed and constrain Next.js 16.3.6 tracing with
`outputFileTracingExcludes` so the raw unfiltered Turbopack route trace passes
`assertDecoderDeploymentTrace` (`228/228` files, `0` excluded project/private files, 5/5
checks). Linux Actions rerun, production route wiring, permanent media DDL, and live media
activation remain pending. See [CI diagnosis and fix](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Paired Linux Vercel build-context comparison, 2026-11-13: both nested and
temporary-directory fixtures built, with identical output aggregates and 135
existing traced decoder paths but no resolved output decoder-runtime paths.
Location under `node_modules/.cache` did not explain the discrepancy in this
test. The retained output gate failed; no app deployment or release occurred.
See [CI evidence](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Synthetic paired build-context diagnostic prepared, 2026-11-13: compare the
same Vercel fixture inside `node_modules/.cache` and a runner temp directory.
Ten local tests pass; four-file CI update not published. Cause and final hosting
output gate remain unverified. See [CI plan](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Linux function-layout diagnostic ran, 2026-11-13: ten tests and local Vercel
build passed; its route trace listed 135 existing decoder-runtime paths, but the
generated probe function inventory showed launcher/config/Next manifests only.
No release gate passed; investigate function configuration/output packaging.
Main unchanged and no deployment. See [CI result](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Synthetic function-layout diagnostic prepared, 2026-11-13: the earlier Linux
build staged 128 decoder files but final output had no resolved decoder-runtime
path. Ten local tests pass; the four-file public test update is not published.
See [CI preparation](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Bounded Linux output-link check ran, 2026-11-13: nine tests and Vercel build
passed; 15 links resolved within the output and none were missing. The inventory
failed because no resolved file path used the `decoder-runtime` namespace.
Renamed assets and probe-function membership remain unverified. Main unchanged;
no deployment or release qualification. See [CI result](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Bounded symlink inspection prepared, 2026-11-13: four new and five existing
synthetic tests pass locally. The four-file Linux CI update is staged but not
published. Output link targets and actual final hosting files remain unverified.
See [CI preparation](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Linux output diagnostic rerun, 2026-11-13: credential-free Vercel build passed;
inventory failed with two function directories, 40 traversed files, 15 skipped
symlinks, zero traversed decoder assets and zero traversed `.env` files. These
counts do not describe skipped link targets. No release gate or deployment passed.
See [Linux CI evidence](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Linux Vercel-output job ran, 2026-11-13: 55 reviewed blobs verified, main
unchanged, zero deployment records. Linux verifier tests and credential-free
Vercel build passed, but output inventory failed without enough detail to
identify the condition. A one-file diagnostic is prepared but unpublished; see
[run result](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Linux Vercel-output workflow prepared, 2026-11-13: 55-file synthetic public
payload and branch-only deployment suppression reviewed locally, not published or
run. No account credentials are supplied; fake local settings may be insufficient.
See [CI preparation](VISUAL_CONTEXT_VERCEL_LINUX_CI.md).

Owner-approved isolated Vercel local build attempted, 2026-11-13: settings were
retrieved, but builder setup failed because Windows symlink creation was denied;
no output or deployment resulted. The downloaded local environment file was
removed. Five synthetic output verifier tests now pass, including Windows junction
rejection. See [output gate](VISUAL_CONTEXT_VERCEL_OUTPUT_GATE.md).

Synthetic final-function verifier prepared, 2026-11-13: four offline fixture
tests pass; Windows symlink test skipped. Actual Vercel output remains unchecked.
An automatic approval review rejected local Vercel build because it may pull
project environment settings without specific authorization. See
[output-gate status](VISUAL_CONTEXT_VERCEL_OUTPUT_GATE.md).

Strict trace gate prepared, 2026-11-13: six policy tests and five synthetic
relocation checks pass; the observed raw synthetic trace is rejected because it
contains excluded files. The gate is not installed in the application or Vercel.
See [evidence and limitations](VISUAL_CONTEXT_STRICT_TRACE_GATE.md).

Production trace and composition reviewed, 2026-11-13: the live capture route
does not enable media, no app route registers the media composition, and the
existing local app traces contain no decoder assets. The production packaging
boundary is still unimplemented. See [review](VISUAL_CONTEXT_PRODUCTION_TRACE_REVIEW.md).

Isolated Vercel synthetic decoder probe passed, 2026-11-13: Linux x64 / Node
22.23.4; PNG, JPEG and 16-megapixel fixtures matched expected hashes/dimensions,
invalid fixture rejected, unauthorised probe rejected. See
[hosted probe evidence and limits](VISUAL_CONTEXT_VERCEL_PROBE.md). The actual
Flaneur deployment trace, full integration and live media remain unqualified.

Vercel smoke fixture prepared, 2026-11-13: the isolated synthetic project built
locally and passed eight simulated route checks; its trace stayed within the
fixture. No Vercel project or deployment exists yet. See
[probe scope and limitations](VISUAL_CONTEXT_VERCEL_PROBE.md). Vercel validation
and production media integration remain open.

Linux qualification passed, 2026-11-12:
[GitHub Actions evidence](VISUAL_CONTEXT_LINUX_QUALIFICATION.md) validates the selected
37 contract tests and five deployment checks on Ubuntu 24.04/Node 22.23.4. Owner-
approved 50-file source-only payload published on the isolated qualification branch;
all blobs verified, remote main unchanged, zero deployment records. No app DB/provider
or real image used. Vercel adapter/production integration remains unverified; media
stays disabled. Earlier full local results remain 645 tests/build/typechecks and
79 rollback-only Neon checks, not rerun wholesale in this Linux job.

Linux runner preparation, 2026-11-12:
[manual GitHub Actions workflow](VISUAL_CONTEXT_LINUX_CI.md) prepared locally after
the user selected Actions. Static checks pass; no remote registration/run yet.
GitHub CLI is not authenticated and this host has no usable Linux runtime. Await
local authentication, then inspect/review publication scope before remote writes.
Linux/Vercel gate remains unverified. Last completed results remain 645 scoped
tests, both typechecks/build and 79 rollback-only SQL checks. No app/DB changes here.

Latest completed enrollment slice, 2026-11-12:
[server-only fresh-save enrollment](VISUAL_CONTEXT_ENROLLMENT.md) implemented with
a default-null capture-store callback. Live route supplies no media window. 645
scoped tests, both typechecks, full production/extension build and 79 rollback-only
Neon SQL checks pass, including four real two-connection lock/rollback checks.
Temporary DDL/fixtures rolled back and baseline matched. No permanent migration,
real capture/provider, installation or deployment. Linux/hosting gate remains open;
production extension/acquisition integration and controlled release are pending.

Latest owner integration, 2026-11-09:
[existing owner guard bound to media composition](VISUAL_CONTEXT_OWNER_AUTH.md).
Seven new session/origin/permission checks bring the scoped suite to 635; both
typechecks pass. Default off, no live route imports or DB/provider activity.
Enrollment audit confirms no media marker writer exists; semantic index receipts
are not media enrollment. Next: server-only one-save enrollment policy/transaction
preparation. Linux command now includes 27 contract checks; target execution pending.

Latest default-off composition, 2026-11-09:
[native handler/owner integration and Linux command](VISUAL_CONTEXT_COMPOSITION.md)
implemented. Seven composition checks + three qualification gates bring the scoped
suite to 628; both typechecks pass. Native receipts/download/erasure tested with
generated bytes and memory storage. Capture and owner management have independent
default-off gates. `npm run media:validate-linux` is prepared and refuses this Windows
host; no Linux/Vercel qualification claimed. No route/DB/provider/real Save activation.
Next: actual target Linux qualification and remaining production composition gates.

Latest deployment-trace slice, 2026-11-09:
[synthetic compiled-route deployment](VISUAL_CONTEXT_DEPLOYMENT_TRACE.md) passes five
Turbopack/relocation checks; four new policy tests bring the scoped suite to 618.
Both typechecks pass. Raw Windows trace includes an unrelated sentinel; a test-only
explicit deployment manifest excludes source/private files before copying. This
policy is not installed in Vercel or production builds. Linux/Vercel runtime remains
unverified and unavailable locally. Next: target runtime validation/final disabled
composition review. No DB/provider/real Save or live media activation.

Latest native packaging slice, 2026-11-09:
[isolated decoder artifact](VISUAL_CONTEXT_DECODER_PACKAGING.md) stages the exact
Sharp/runtime closure and verifies hashes/platform/ABI before constructing a decoder.
Nine relocated-package checks, 614 scoped tests, both typechecks and production
Next build pass. Windows artifact only; no route wiring/deployment/SQL/provider or
live capture change. Next: synthetic deployment layout/trace and target-runtime
smoke checks. Live media remains off.

Latest synthetic wire integration, 2026-11-09:
[trusted selection/durable wire lab](VISUAL_CONTEXT_WIRE_INTEGRATION.md) passes
17 new Chrome checks; existing 23 Chrome checks rerun successfully. 605 scoped Node
tests and both typechecks pass. Cleaned-DOM selection boundary is unconnected to
shipping scripts; coordinator/receipts are synthetic only. No DB/provider/real Save/
deployment changes. Next: native decoder asset/dependency packaging. Live media off.

Latest disabled wire slice, 2026-11-09:
[browser/server contract bridge](VISUAL_CONTEXT_WIRE_BRIDGE.md) implemented without
entry-point wiring. 605 scoped tests and both typechecks pass; six new synthetic
cases exercise actual server handler factories. No DB/provider/real Save/build/
deployment changes. Next: trusted gesture/cleaned-node integration and durable
generation checks in synthetic MV3, then native worker packaging. Live media off.

Latest shared queue correction, 2026-11-09:
[hash-order/legacy receipt fix](EXTENSION_QUEUE_HASH_CORRECTION.md) implemented;
599 scoped tests and 23 actual Chrome MV3 checks pass without lab normalization.
App/extension typecheck and extension build pass. Local 0.3.1 package rebuilt;
no browser installation/reload or deployment. No DB/provider/ranking changes.
Next: disabled media HTTPS wire bridge/trusted selection and native worker packaging.
Live media schema/routes/capture remain off; no real Save requested.

Latest MV3 recovery slice, 2026-11-09:
[17 installed-extension checks passed](VISUAL_CONTEXT_MV3_RECOVERY.md), including
actual worker termination and whole-browser restart with Blob/ID recovery. Uses
only a separate disposable profile, generated packaged image and mock IDB backend;
shipped extension/app DB/providers untouched. Found confirmed raw-JSON hash-order
incompatibility after Chrome storage round-trip; lab normalization is only a
workaround. Next: narrow shared queue hash/legacy-receipt correction before any
production coordinator integration. Live media remains NO-GO.

Current decoder/inspection slice, 2026-11-09:
[implementation and results](VISUAL_CONTEXT_DECODER_INSPECTION.md).
Isolated decoder with kill/close deadline, sampled RSS and single-flight control;
owner-only verified original download factory; stronger PNG/JPEG container checks.
592 scoped tests, typecheck, Next build and 63 approved rollback-only SQL checks pass.
No permanent DDL, route/permission/capture/provider/ranking activation. Sampled
memory is not an OS quota. Next: synthetic installed-extension coordinator/recovery
and worker asset packaging before any real image workflow.

Latest approved SQL validation, 2026-11-09:
[32 real rollback-only checks passed](VISUAL_CONTEXT_SQL_RESULTS.md).
Fixed lifecycle CASE syntax and added safe stage diagnostics. All temporary media
schema/fixtures rolled back; baseline ledger/inventories/selected counts match.
No permanent migration, real media/provider calls or ranking changes. Typecheck
and 16 implementation tests pass after correction. Next: remaining decoder/resource,
owner-inspection and SQL-boundary release work. Rollback-only SQL approval persists
for the same scope; permanent application/real capture remain unauthorized.

Current disabled store/export slice, 2026-11-09:
[implementation](VISUAL_CONTEXT_STORE_EXPORT.md) and
[prepared SQL validation](../database/MEDIA_PRESERVATION_SQL_VALIDATION.md).
Strict service + stored-HTML binding + injected PostgreSQL adapter/handlers and
complete v5 export/file path implemented. 578 scoped tests, typecheck and production
Next build pass. No media route/enrollment/permission activated. Draft four-table
DDL is outside normal migrations; Neon was not accessed. Next requires approval
for temporary DDL/fixtures in rollback-only SQL validation through DIRECT_URL.
Do not apply a permanent media migration or capture real images yet.

Earlier A1 preparation, 2026-11-09: [preservation contracts](VISUAL_CONTEXT_A1_CONTRACTS.md)
and [validation](VISUAL_CONTEXT_A1_VALIDATION.md). 25 isolated checks passed
(11 native decoder candidate, 14 in-memory lifecycle/export model). Bounded bytea
trial and separate media auth/receipt/export/erasure contracts prepared; no schema
or route installed. Live media remains NO-GO. Next: disabled injected store/handler,
strict stored-HTML binding, migration draft and complete-export implementation;
decoder isolation and real SQL validation still required. No new Saves, providers,
query embeddings, historical processing or ranking changes.

Latest A0 execution, 2026-11-08: [synthetic browser results](VISUAL_CONTEXT_A0_RESULTS.md).
15 checks passed in HeadlessChrome/156: cleaned-node binding, unchanged V2 parent,
byte validation and IndexedDB/ack recovery simulations. No real fetch, extension
integration, DB/provider/ranking change. Worker/browser crash and production
decoder/fetch controls remain unverified. Next: A1 storage/decoder/API/export/
deletion preparation; do not begin live media acquisition.

Latest visual-context design, 2026-11-08: [selected-image design](VISUAL_CONTEXT_CAPTURE_DESIGN.md)
and [acceptance matrix](VISUAL_CONTEXT_ACCEPTANCE.md) prepared. Proposed first
method is one explicitly selected image response in the extension, with reviewed
origin/exact-resource binding, a separate durable media journal/upload path and
Snapshot provenance. Original bytes versus derivatives and acquisition versus
capture time remain distinct. Preservation precedes any optional Inferred vision
description. No existing V2 payload/index fingerprint is expanded. New storage,
export/deletion and provider scope require later review. No implementation,
downloads, DB/model/permission changes or Saves. Next: A0 synthetic browser-only
contract/feasibility prototype; ranking remains unchanged.

Latest evidence audit, 2026-11-08: [local feasibility findings](CONTEXT_EVIDENCE_FEASIBILITY_AUDIT.md)
cover 11 existing objects/92 evidence records. Recall-only projection with fetch
disabled; zero provider calls/writes. Eleven exact quote references validated,
but all contribution judgments remain unvalidated/unknown. Ray's stored post has
four images with generic/empty descriptions and no inspected descriptive caption;
no image pixels fetched/inspected. Caption supports design-work context, not
observed form details or an interaction/storytelling bridge. Some positive controls
have only sparse notes/text, so a universal strict text gate is not ready.
Decision: no automatic qualifier implementation. Next: bounded visual-context
preservation design for selected image posts, without downloads/providers/schema
changes or more Saves. Existing source-property witnesses remain audit-only.

Latest design, 2026-11-08: [context-contribution proposal](CONTEXT_QUALIFICATION_PROPOSAL.md)
prepared offline. Query needs and an evidence-grounded candidate contribution
are proposed as additional information; receipt/scalar-only gates remain rejected.
No source-type/name blacklist, mandatory notes, owner-label runtime lookup or
claims of recovery. Offline audit confirms the Q9 negative dominates desired
Q19 on both scores and the frozen features lack contribution witnesses. All
three new verdicts UNKNOWN_NOT_ASSESSED. No app/DB/provider/capture change.
Next: read-only local evidence feasibility audit on existing controls, with no
embedding rerun, source export or new Save; then decide whether to prototype.

Latest qualification decision, 2026-11-08: user approved the exact nine Gemini
question payloads/tasks; read-only comparison completed and froze 754 current
feature rows. Local rule returns Ray at rank 7 for sketches and rank 7 for the
already-SOMEWHAT-USEFUL storytelling context, with 51→52/61 known positives,
10→10 returned negatives, no lost baseline positives and no unrated returns.
However Q9's owner-IRRELEVANT Ray newly QUALIFIES below the top-eight limit,
with higher semantic/composite scores than the desired Q19 case. Offline
reproduction verifies this contrast. Decision: NO-GO for the proposed .50 route;
ranking unchanged. [Full decision](D1_VERIFIED_RECEIPT_QUALIFICATION.md).
Next: bounded context-sensitive qualification design using existing controls,
not another Save, provider replay, cutoff hunt or owner baseline-grading loop.

Latest live acceptance, 2026-11-08: approved fresh Ray request
aa7d228b-c275-43c2-81a7-139b471aa592 completed parse/index/enrich once and its
real stored-vector receipt verifies true. Existing Artifact reused, older
Snapshot retained, zero other Snapshot runs since capture. No new note or
historical replay. One-capture approval consumed; no more Save/window requests.
[Proof and exact proposed query payload](D1_VERIFIED_RECEIPT_QUALIFICATION.md).
Ranking stays NO-GO. Automatic approval review rejected the separate nine-query
Gemini comparison for insufficient specific query-export authorization; it did
not run. Next input is approval for those listed questions/two embedding tasks,
not another capture or another baseline-grading round.

Latest acceptance resume, 2026-11-08: no enrolled or fresh unmarked Ray Save
arrived in the previous window. App was stopped; reused stale PID left untouched.
Existing approved TLS trust valid; started hidden app-only runtime, health
200/ok, broad worker paused. New unused window closes 14:45:24 UTC/20:15:24
Asia/Calcutta. No provider or database writes. [Current manual Save step](D1_RAY_RECEIPT_ACCEPTANCE.md).

Latest acceptance resume, 2026-11-07: previous window expired with no enrolled
or fresh unmarked Ray capture. Identity-verified app-only tree restarted with
new unused window closing 12:13:55 UTC/17:43:55 Asia/Calcutta. Trusted HTTPS
health 200/ok; broad worker paused, no provider processing. Existing approval
retained. Next action is the owner's one manual Save, then exact-request
inspection/processing. [Current window](D1_RAY_RECEIPT_ACCEPTANCE.md).

Latest runtime readiness, 2026-11-07: owner approved new TLS authority; exact
fingerprint imported into current-user Root only. Hidden app-only runtime starts
with normal certificate-validated HTTPS health 200/ok. Broad worker paused,
extension/dev-dist rebuilt. Ray enrollment unused; window closes 11:47:01 UTC
(17:17 Asia/Calcutta). [One-Save instructions](D1_RAY_RECEIPT_ACCEPTANCE.md).
No fresh Save, real provider, historical processing or ranking change. Next:
owner saves the exact post once; inspect/pin only its new request and process
through the finite wrapper under existing Ray/provider approval.

Latest acceptance preparation, 2026-11-07: the owner approved one fresh Ray Gunn
Save and its Groq/Gemini processing. [Preparation](D1_RAY_RECEIPT_ACCEPTANCE.md)
finds port 3443 stopped and the prior CA expired November 6. New localhost-only
authority prepared/verified (six checks), not trusted. App-only launcher and
finite operator wrapper prepared; window starts only after TLS trust readiness.
Fresh enrollment now also checks the unverified client Save clock to exclude old
outbox entries; all 562 tests and TypeScript pass. No env edit, real provider,
Save or runtime startup. Next approval concerns only the new current-user TLS
authority; existing Ray source/provider approval persists. Do not Save yet.

Final preparation checks: production build/package, 75 rollback-only SQL
assertions, TypeScript, 562 tests and whitespace checks pass. Prepared DER hash
matches the reviewed pin. Only the new TLS trust action is awaiting approval.

Latest integration, 2026-11-07: [scoped receipt worker](D1_RECEIPT_WORKER_INTEGRATION.md)
implemented locally with one-URL/one-save/30-minute maximum server opt-in and an
exact-request finite acceptance command. Unmarked index and all Concept enrich
fingerprints unchanged; dispatcher preserves the semantic batch limit. All 561
tests, TypeScript, production build/package and 75 rollback-only SQL assertions
pass. Local switch confirmed off; no env edit, real provider/capture, deployment
or ranking change. Next: approval for one genuine fresh capture/provider run,
then app-only HTTPS/window readiness before the owner is asked to Save.

Latest application, 2026-11-07: the user explicitly approved permanent 0018;
the DIRECT_URL runner applied exactly one migration. Postflight: 19 matching
entries, 42 public tables, no pending migration. Installed-schema validation
passes 48 rollback-only assertions with fixtures/counts/ledger unchanged;
idempotency applies zero migrations. No real output receipt or provider call.
Receipt worker/readback remain disconnected; ranking activation remains NO-GO.
Next: scoped new-capture worker integration, then separately approved fresh
capture/provider acceptance. [Application report](../database/INDEX_RECEIPT_MIGRATION_0018.md).

Latest validation, 2026-11-07: approved rollback-only 0018 SQL validation passed
48 assertions through DIRECT_URL. Two fixture issues corrected (article source
marker, deferred registry timing); no migration/adapter change. Table/functions,
ledger and ten fixture-related row counts match pre-run state after rollback.
Read-only preflight confirms 18 matching applied entries, 41 public tables and
only 0018 pending. TypeScript passes. No providers, historical processing or
ranking activation. Next approval: permanent 0018 application, separately from
new-capture/provider acceptance. [Evidence](../database/INDEX_RECEIPT_MIGRATION_0018.md).

Latest preparation, 2026-11-04: [0018 storage/adapter review](../database/INDEX_RECEIPT_MIGRATION_0018.md).
Migration, schema snapshot/journal, disconnected PostgreSQL store/readback,
v4 export compatibility and explicit rollback-only SQL runner prepared. All
550 synthetic tests and TypeScript pass. Read-only Neon preflight confirms
18 matching entries, 41 public tables and only 0018 pending. No schema/data
write or ranking activation. Next approval is rollback-only validation of 0018;
permanent application and fresh provider acceptance remain separate decisions.

Final local checks for this slice: production application build and extension
package pass; schema regeneration reports no changes; diff whitespace check
passes. The rollback SQL runner remains prepared/unexecuted, not a claimed pass.

Latest validation, 2026-11-04: [receipt contract and qualification decision](D1_INDEX_RECEIPT_VALIDATION.md).
Disconnected binding/verifier/atomic-orchestration interfaces prepared; 21 new
tests, 548 total and TypeScript pass. Read-only synthetic Neon float32 checks
pass 19 assertions without reading application tables. No live adapter, schema
or ranking change. Production qualification NO-GO: real verified output bindings
remain zero. Next: concrete storage adapter/export-compatible migration and SQL
validation before separately authorized schema/fresh-capture acceptance.

Latest proposal, 2026-11-04: [source-bound qualification design](PROVENANCE_AWARE_QUALIFICATION_PROPOSAL.md)
and offline comparison completed. Read-only index audit matched 19 current
Artifact processing receipts, but verified zero vector-output bindings. Strict
proposal equals baseline. An explicitly optimistic experiment returns Ray at
sketch rank 5, retains all baseline positives, adds no known irrelevant result
and adds one unrated result. This is not live recovery or deployment acceptance.
Next: specify prospective index receipt storage and atomic writer/readback tests;
application ranking remains unchanged. No database writes or source exports.

Latest owner evidence, 2026-11-04: baseline returned-result grading is complete
in current revision 4 (62 appearances: 51 positive, 11 irrelevant, zero unrated;
77 labels overall). No score/rank or database change. No tested qualification
rule is approved. Next work is a new bounded proposal against these completed
controls, not another baseline-rating loop.
See [comparison](CURRENT_QUALIFICATION_COMPARISON.md).

Latest owner evidence, 2026-11-04: current judgment revision 3 has 74 grades.
Baseline 50/60 known-positive appearances, 9 irrelevant, 3 unrated. Ray is
IRRELEVANT for interactions but EXPECTED BUT MISSING for sketches; no transfer
or blanket boost/ban. Scores/ranks unchanged, no rule deployed. Final three
baseline grades requested. See [comparison](CURRENT_QUALIFICATION_COMPARISON.md).

Latest owner evidence, 2026-11-04: four Q7 results explicitly USEFUL, recorded
in additive current judgment revision 2. Baseline 48/58 known positives and
6 unrated appearances; no score/rank change. No tested ranking rule approved.
Three next context-specific grades requested.
See [updated comparison](CURRENT_QUALIFICATION_COMPARISON.md).

Latest analysis, 2026-11-03: [current qualification comparison](CURRENT_QUALIFICATION_COMPARISON.md)
now freezes 746 rows across nine contexts with 67 unchanged item/context grades.
No tested rule is approved: global .60 adds three judged irrelevant people,
stricter alternatives lose positives, length adjustment remains unvalidated.
Current baseline judgments have ten unrated appearances; four Q7 grades requested.
Ranking and database data unchanged. Prior next-step notes below are historical.

2026-11-03. Current-state index; supersedes readiness statements in the older
[calibration stop report](D1_CALIBRATION_STOP_REPORT.md), not its historical
observations, sources or owner judgments. The updated PRD remains authoritative.

## Verified completed corrections

| Area | Current accepted result | Evidence |
| --- | --- | --- |
| LinkedIn post source identity | Guarded canonical post identity on new Saves; repeated Saves keep distinct evidence | [Identity correction](LINKEDIN_POST_IDENTITY_CORRECTION.md) |
| Playback UI contamination | Structural new-post normalization retains source captions and excludes observed player UI | [Playback correction](PLAYBACK_NORMALIZATION_CORRECTION.md) |
| Repost identity | Owned permalink scope verified on fresh Ray Gunn pair; old unresolved history retained | [Repost correction](REPOST_IDENTITY_CORRECTION.md) |
| Natural Recall inflection | Bounded topical suffix handling recovers recorded Ray/Figma cases | [Recall correction](RECALL_INFLECTION_CORRECTION.md) |
| Contextual people mode | Actual planner routes contextual people discovery to Person-only Resurface; factual controls retained | [Routing correction](PEOPLE_QUERY_ROUTING_CORRECTION.md) |
| Company-linked single-role titles | Narrow structural header fix and live Edoardo acceptance passed | [Single-role correction](LINKED_ROLE_TITLE_CORRECTION.md) |
| Repeated single-role titles | Opt-in profile v2 exact row locators; live Edoardo acceptance passed | [Row attribution](ROLE_ROW_ATTRIBUTION_CORRECTION.md) |
| Grouped role titles | Opt-in profile v3 child-title evidence; live Kat acceptance passed | [Grouped correction](GROUPED_ROLE_CORRECTION.md) |
| Original Kat contextual control | Actual natural query returns Kat only with four new product-title evidence IDs and unchanged ranking | [Grouped live acceptance](GROUPED_ROLE_CORRECTION.md) |

Kat's original control no longer fails for missing grouped-role evidence. This
does not establish broad people-search usefulness, current employer claims,
career chronology or success on all grouped/ambiguous layouts. Within-row
duplicate title quotations still fail closed. V1/v2 snapshots and earlier parse
state were preserved in scoped checks; no historical backfill was performed.

The Person corpus reached 18 after explicit owner-approved Rachel creation.
Earlier frozen 17-person/feature fixtures retain their original scope and are
not overwritten to resemble the current corpus. Profile controls and repeated
acceptance Saves are not silently counted as independent broad calibration
sources. The original broad new-source sample and its later controls remain
separately documented in the real-use log.

## Remaining issues and holds

| Item | Current evidence / decision |
| --- | --- |
| Ray Gunn for unique form language/sketches | EXPECTED BUT MISSING remains unresolved. November 3 pre-correction query reaches the Artifact but rejects similarity 0.642666 with zero keyword overlap at unchanged 0.65 gate. |
| Generic-memory population drift | Corrected in planner instructions; 19/19 live controls pass. Actual sketch reader now evaluates all 91 active objects. [Population correction](GENERIC_MEMORY_POPULATION_CORRECTION.md). |
| Irrelevant profile Activity matches | Earlier owner grades are context-specific; no blanket profile/name suppression or word blacklist is justified. |
| Portfolio neighboring-title leakage | Contra observation remains isolated; other inspected portfolio captures did not establish recurring contamination. No speculative patch. |
| Global semantic threshold 0.60 | Withheld: frozen people control adds three owner-graded irrelevant people alongside positive recoveries. |
| Document-length penalty | Withheld: no sufficient real long-source control; synthetic source-only loss demonstrated. |
| Source-keyword halving | Rejected: removes previously visible useful results, including Bombas. |
| Historical aliases/duplicate fragments | Remain preserved; no silent merging, provenance rewrite, old enrichment or queue draining. |

The threshold proposals address a different problem from the completed Kat
source-evidence recovery. Kat's successful retrieval does not validate those
proposals. Nine-context frozen scorer/baseline assertions reproduced on November
3 with current code; those are historical-feature comparisons, not a fresh
current-corpus usefulness evaluation.

## Resume verification and next boundary

Latest commit remains fcfcbdf (2026-10-20). Later calibration/correction work is
present in the existing modified/untracked working tree, not new commits.
No commit, deployment or schema operation was performed during this resume.

November 3 work rechecked the unresolved sketch query with query-only planning/
embedding calls and read-only DIRECT_URL retrieval; no saved source/history was
sent to query providers and answer generation was omitted. It also found and
bounded a separate generic-population planning issue before ranking comparison.

Generic-memory correction is now validated: 19/19 live question-only controls,
527 regression tests and the full build pass. Actual corrected sketch retrieval
evaluates 91 objects and returns the same six previously graded items (three
SOMEWHAT USEFUL, three IRRELEVANT); Ray remains EXPECTED BUT MISSING at the
unchanged gate. No new usefulness labels were inferred.

Next bounded task: qualification analysis using current-population controls
and preserved historical fixtures, before any ranking proposal. Do not compare
fewer irrelevant people from an accidentally narrowed population as improvement,
choose a cutoff around Ray alone, or silently discard positive people/profile
controls. Scores alone do not establish usefulness. No new capture is required
for these query-only/offline checks.

Backfill remains unauthorized and not ready for execution. No global ranking
change, broad new-save collection, new Person creation or provider replay of
old sources is part of this checkpoint. Runtime/HTTPS health was not checked
on November 3; earlier local readiness is not asserted as current availability.
