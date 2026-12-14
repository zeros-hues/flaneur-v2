# Owner guard integration and fresh-enrollment audit

2026-11-09. Disabled owner-auth integration complete. **635 scoped tests and both
typechecks pass.** No production route imports the new factory.

`lib/media/owner-composition.ts` composes the existing default-off media boundary
with the same pure `dashboardRequestGuard` used by dashboard routes. A supplied
owner runtime performs revocable-session authorization bound to the configured
owner principal. The factory does not import the application environment, database
pool, live session runtime or a login issuer.

The existing `x-capture-secret` contract is adapted only to capture write/status
operations. Neither that header nor an Authorization bearer value can authorize
an owner original download or erasure. Owner reads require read permission; owner
mutations require write permission and the existing trusted HTTPS origin checks.
The factory supplies distinct read/write guard callbacks to the media composition.
Independent capture and owner feature gates still default off.

Seven new checks use the actual session issuer, owner runtime and dashboard guard
with synthetic grants/in-memory stores. They verify capture credential isolation,
read-only download versus erasure denial, rejection of another principal, missing/
wrong/cross-site mutation origin checks before session lookup, per-request revocation,
private session-store failure responses, exact capture-header adaptation and default-
off/no media storage access. No password login was performed. Password configuration
is a canonical synthetic record; no real password, hash or cookie was read or printed.
Stored media in these auth tests is synthetic service-fixture data, not native/live
capture provenance. Native upload integrity is covered separately by composition tests.

The prepared Linux command now also includes these owner-boundary tests: its selected
package/composition/owner/trace-policy set currently contains **27 checks**, followed
by the five generated Next deployment checks. Linux/Vercel qualification remains
unexecuted; Windows success is not substituted for target evidence.

## Fresh-capture enrollment: audited gap, not implemented here

The current `postgresMediaStore` requires both:

- `encounter.source_context.mediaEnrollment.contract` equal to the selected-image
  preservation contract.
- `encounter.source_context.mediaEnrollment.id` equal to the server-supplied enrollment
  UUID used when composing that store.

The current capture adapter writes no such marker. It only has the separate semantic
index receipt enrollment path. That index enrollment uses a SHA-256 window identifier;
media enrollment requires a UUID. They differ in contract, purpose and identifier
shape, so the existing receipt path cannot be reused as implicit media approval.
Ordinary new captures and historical captures therefore remain unenrolled for media.
An enabled handler by itself would not make them eligible.

The next implementation should prepare a server-only, default-disabled, one-save
enrollment policy and transaction integration. It must:

1. Bind a reviewed canonical LinkedIn post and a bounded fresh-save window to an
   explicit server enrollment UUID. Client clocks remain unverified assertions.
2. Consume that enrollment once under the graph transaction lock, atomically with
   creation of the new Encounter. A failed transaction must not consume it.
3. Leave request replays bound to their existing Encounter; do not retrofit a marker
   onto a previously stored request or historical Snapshot.
4. Keep the strict V2 request body, local queue hash and server capture fingerprint
   unchanged. No client field may self-enroll a capture.
5. Preserve text Save when media enrollment is disabled, expired, mismatched or
   already consumed; subsequent image registration must truthfully fail eligibility.
6. Validate ordinary saves, matching/nonmatching sources, replay, rollback and competing
   claims with synthetic fixtures before any live enrollment or acquisition.

This audit makes no database changes and creates no enrollment window. The historical
corpus is untouched. Actual profile/source identity rules remain authoritative; media
preservation cannot infer identity, authorship or reviewed relationships.

Next: prepare the narrow enrollment policy/transaction tests while the Linux/runtime
gate is pending. Actual hosting packaging, production sender/gesture routing and
resource acquisition, permanent media schema approval and controlled real-image
acceptance remain open. No provider, SQL, real Save, route registration, extension
reload, deployment or ranking change occurred in this slice. Existing browser and
Next build checks were not repeated because those paths were unchanged.
