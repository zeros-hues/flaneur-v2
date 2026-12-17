# Selected-image acceptance plan

Owner inspection UI, options craft, export/route matrix & Gate 4 runbook prepared, 2026-12-15:
added default-off archival Snapshot media inspector (`components/inspection/SnapshotMediaInspector.tsx`
+ `lib/media/inspection-view.ts`), paper-and-ink extension options media queue status
(`extension/lib/media-options.ts`, hidden while disabled), v5 binary/tombstone export
round-trip tests (`scripts/visual-context/media-export-roundtrip.test.mjs`), 7-route auth/CSRF/
lifecycle matrix tests (`scripts/visual-context/media-routes-matrix.test.mjs`), Gate 4
runbook (`docs/phase4/VISUAL_CONTEXT_GATE4_TRIAL_RUNBOOK.md`), and local verifier
(`scripts/visual-context/verify-local-gates.ps1`). Live media, CDN permissions, permanent
`0019` Neon application, and real image acquisition remain off until executed/authorized.

Extension coordinator & lock-order update, 2026-12-15:
default-off production extension journal (`extension/lib/media-journal.ts`), HTTPS
delivery (`extension/lib/media-delivery.ts`), and coordinator (`extension/lib/media-coordinator.ts`)
are implemented alongside a fail-closed `MEDIA_PRESERVATION_ENABLED = false` guard in
`extension/background.ts` and 10 synthetic unit tests (`scripts/visual-context/media-coordinator.test.mjs`).
Four rollback-only two-connection `(1790703955, 1)` -> `(1790703955, 3)` lock-order checks
were added to `scripts/database/validate-media-enrollment.ts`. Manifest CDN permissions,
permanent media DDL, live media routes, and real image acquisition remain disabled.

Hosting and production trace update, 2026-11-13:
[isolated Vercel decoder probe](VISUAL_CONTEXT_VERCEL_PROBE.md) passed with fixed
synthetic images. The [production trace review](VISUAL_CONTEXT_PRODUCTION_TRACE_REVIEW.md)
confirms that the app does not yet package or register the decoder. The real
media-enabled application trace and hosting enforcement remain open.

Linux gate update, 2026-11-12:
[successful isolated Actions qualification](VISUAL_CONTEXT_LINUX_QUALIFICATION.md)
passes 37 selected contract tests plus five deployment checks on Linux/Node 22.23.4.
This closes the Linux native/explicit-manifest execution gate, not actual Vercel
adapter validation, real image acquisition or production activation. Main unchanged.

Enrollment gate update, 2026-11-12:
[default-off fresh-save enrollment](VISUAL_CONTEXT_ENROLLMENT.md) passes 645 scoped
tests, both typechecks, production/extension build and 79 rollback-only SQL checks,
including actual lock/rollback handoff. No committed-concurrent-winner test claimed.
Live route has no media window; Linux/hosting and real acquisition gates stay open.

Owner guard update, 2026-11-09:
[seven new owner-boundary checks pass](VISUAL_CONTEXT_OWNER_AUTH.md), scoped total
635 plus both typechecks. Actual dashboard guard/session logic used with synthetic
stores; no live auth/route creation. Fresh enrollment writer remains missing and
is next; historical sources remain ineligible. Linux/runtime gate still open.

Disabled composition update, 2026-11-09:
[seven native handler/owner checks and three qualification checks](VISUAL_CONTEXT_COMPOSITION.md)
pass; scoped total 628 plus both typechecks. Capture shutdown can leave separately
authorized owner history/erasure available. Linux command is prepared, not Linux/
Vercel validation. No production routes, schema promotion or acquisition enabled.

Deployment layout update, 2026-11-09:
[five synthetic Turbopack/relocation checks pass](VISUAL_CONTEXT_DEPLOYMENT_TRACE.md),
plus 618 scoped tests and both typechecks. Raw Windows trace is overinclusive; a
test-only explicit manifest excludes unrelated project/private files. Production
packaging and Linux/Vercel runtime validation remain open; live media stays off.

Native package update, 2026-11-09:
[relocated Windows artifact validated](VISUAL_CONTEXT_DECODER_PACKAGING.md): nine
checks plus 614 scoped tests/typechecks/Next build pass. Native files and hashes are
explicit; no implicit worker path. Linux/Vercel execution and deployment tracing
are not yet certified. No live route/enrollment or real acquisition enabled.

Synthetic wire/gesture update, 2026-11-09:
[17 new Chrome checks pass](VISUAL_CONTEXT_WIRE_INTEGRATION.md), plus 23 original
Chrome checks rerun, 605 scoped tests and both typechecks. This validates the
unconnected DOM boundary and synthetic durable wire coordinator. Human/LinkedIn
gestures, real CDN acquisition, native worker packaging and live enrollment remain
open. No real Save requested; live media stays off.

Wire update, 2026-11-09:
[disabled contract bridge](VISUAL_CONTEXT_WIRE_BRIDGE.md) passes six new synthetic
server-handler integration cases; 605 scoped tests and both typechecks pass.
Trusted gesture/DOM/resource acquisition, durable wire integration and worker
packaging gates remain open. Live capture stays off.

Queue gate update, 2026-11-09:
[shared hash-order correction](EXTENSION_QUEUE_HASH_CORRECTION.md) passes 23 actual
Chrome checks without lab normalization, preserving legacy proofs and conflicting
pending data. 599 scoped tests/typechecks/extension build pass. This fixes the
identified compatibility gate, not the remaining live media/wire/deployment gates.

MV3 update, 2026-11-09:
[17 installed-extension checks pass](VISUAL_CONTEXT_MV3_RECOVERY.md) for synthetic
tokens, journals, lost ACKs and actual worker/browser restart. Existing queue key-
order hashing requires a production correction; lab adapter normalization does
not satisfy that gate. Real content gestures/CDN wire/production integration remain off.

Latest decoder/inspection update, 2026-11-09:
[592 scoped tests and 63 rollback SQL checks pass](VISUAL_CONTEXT_DECODER_INSPECTION.md).
Actual process termination, sampled memory control and owner download factories
tested. These do not satisfy deployment OS-quota, packaged extension recovery or
live capture gates. No permanent DDL or media activation.

Store/export update, 2026-11-09:
[disabled implementation](VISUAL_CONTEXT_STORE_EXPORT.md) has 16 new implementation
tests; scoped total 578 passes plus typecheck/Next build. Draft DDL/real-adapter SQL
harness is prepared, not run. Rollout remains NO-GO pending SQL and remaining
decoder/extension/owner-inspection gates. No real image acquisition is activated.

A1 update, 2026-11-09: [contracts](VISUAL_CONTEXT_A1_CONTRACTS.md) and
[25 isolated passing checks](VISUAL_CONTEXT_A1_VALIDATION.md). Real native decoder
and in-memory lifecycle/export model exercised, not live SQL/routes/permissions.
Rollout matrix below remains unsatisfied; no image acquisition is activated.

A0 update, 2026-11-08: [15 synthetic browser checks pass](VISUAL_CONTEXT_A0_RESULTS.md).
Only the recorded laboratory boundaries were exercised; the rollout matrix below
is not thereby satisfied. No live feature is activated.

2026-11-08. Design acceptance matrix, not executed tests. Companion:
[capture design](VISUAL_CONTEXT_CAPTURE_DESIGN.md). No real images/models/schema
are authorized by this file. Synthetic fixtures do not count as real calibration.

| Area | Cases required before preservation rollout |
| --- | --- |
| Default compatibility | Text-only Save/ack/payload hash and old outbox unchanged; no added permission, image read or network request while disabled |
| Selection | One selected loaded image in the chosen post; reject avatar/neighbor/hidden/ambiguous nodes; no carousel pagination or automatic scroll |
| Frozen source | Node locator resolves in the stored cleaned HTML; responsive source association is exact; card unmount/URL change/navigation cannot replace the selected resource |
| Messaging | Trusted sender/tab/document/gesture; one-use token; arbitrary content-script URLs, forged Snapshot IDs and unreviewed origins fail |
| Resource request | Reviewed HTTPS origin only; redirect/auth-required/non-image/unavailable cases fail image-only; no ambient page credentials or capture secret forwarded |
| Decoder/limits | MIME mismatch, HTML/SVG, corruption, animation, oversized encoded body, excessive dimensions and slow responses rejected with bounded work |
| Journal/retry | Crash before core enqueue, parent-ack loss, worker suspension, Blob persistence, upload-ack loss and duplicate drains retain stable parent/intent IDs and exact bytes |
| Failure reporting | Parent saved/image pending or unavailable is truthful; no false image-saved acknowledgment; no model blocks durable Save |
| Identity | Unresolved Person/source remains inspectable as raw Snapshot; attachment does not create identity/author/relationship proof |
| Integrity | Request/Snapshot/intent/selection/hash mismatches reject; byte/manifest retries conflict rather than overwrite; acquisition time is not capture/publication time |
| Repeated attention | Same-byte repeated intentional Saves keep separate Encounters/attachments; retry creates neither a second capture nor second image |
| Inspection/privacy | Private authenticated image/derivative/original access; no full viewport or public source URL/token logs; original metadata policy explicit |
| Withdrawal/deletion | Parent archive, source withdrawal, attachment removal and later description rejection invalidate every dependent projection; failed retries cannot revive an erased image |
| Export | Actual binary data and history recoverable or explicit failure; no omitted images, partial successful exports or unverified restore claims |

Additional gates before optional description/index/relevance activation:

| Area | Required evidence |
| --- | --- |
| Provider boundary | Exact reviewed model, task, image derivative/caption payload and destination approval; no automatic old-source export |
| Truth/provenance | Description Inferred; exact media and derivative hashes/run/model bound; no invented text locator for pixels or automatic identity facts |
| Missing visual evidence | Generic/empty alt and missing image remain unknown; no fabricated form details to recover Ray |
| Cross-medium controls | Preserve useful materials/Rive/Gianluca cases, contextual people and useful-profile controls; never force literal source type matches |
| Negative qualification | Q9/Ray must not be newly qualified merely through provenance, visual similarity, topical labels or top-eight hiding |
| Positive coverage | Q19 expectation/C2 positive checked separately; owner judgments never runtime lookup features and unknown pairs never inferred useful |
| Lifecycle | Media/description/review changes fence stale work and recheck readback; text-only receipts do not inherit future visual proof |

A0 may implement isolated synthetic selection/journal contracts. This plan does
not authorize registering a live fetch handler, changing the manifest, creating
an endpoint/table, invoking screenshot capture, downloading an old Ray URL or
sending image bytes to a model. Those depend on concrete reviewed later slices.
