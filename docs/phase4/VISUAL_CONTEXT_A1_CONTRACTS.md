# A1 selected-image preservation contracts

Subsequent implementation, 2026-11-09:
[disabled store/export slice](VISUAL_CONTEXT_STORE_EXPORT.md) is implemented with
578 passing scoped tests, typecheck and Next build. The earlier proposed
service/handler/export interfaces below now have unregistered implementations;
draft SQL remains unexecuted and outside normal migrations. Decoder isolation,
owner-byte inspection and extension activation remain later gates.

2026-11-09. **Preparation completed; live implementation is not enabled.**
Companions: [design](VISUAL_CONTEXT_CAPTURE_DESIGN.md),
[A0 results](VISUAL_CONTEXT_A0_RESULTS.md), [A1 validation](VISUAL_CONTEXT_A1_VALIDATION.md).
No migration number/DDL, route, manifest permission, provider integration or
production feature flag is introduced by this document.

## Repository findings and decisions

| Existing boundary | A1 decision |
| --- | --- |
| V2 commits request/Snapshot/Encounter/reason/job atomically | Keep parent envelope and acknowledgment unchanged; separate child operation after parent acknowledgment |
| Capture authenticates x-capture-secret; dashboard uses revocable owner sessions | Place proposed extension write/status operations under /api/capture; owner media read/withdraw/erase uses existing session/origin guards |
| Snapshot holds exact gzip HTML and SHA-256 content hash | Re-resolve selected node from those exact bytes; do not trust a caller-supplied Snapshot or Artifact |
| Server captureFingerprint hashes canonical validated payload; A0 hashes JSON serialization | Distinct hash domains. A0 parentHash is laboratory-local, not the server payload_hash. The future bridge must share and test the canonical payload contract |
| Current export scans all public tables and rejects unreviewed catalogs | Ship reviewed export catalog/version support with media schema; adding tables alone would break current exports |
| Export builder defaults to 64 MiB, hosted download explicitly caps at 4 MiB | Count actual serialized bytes, including bytea hex expansion; explicit over-limit failure, no omitted media |
| Person archive invalidates dependencies; it does not erase media | Add media-specific lifecycle/fences; parent archive suppresses use but keeps source history |

Source files: [save](../../lib/capture/v2-save.ts),
[store](../../lib/capture/v2-postgres.ts), [capture guard](../../lib/capture/auth.ts),
[session guard](../../lib/session/dashboard-guard.ts),
[export catalog](../../lib/export/v2.ts), [export reader](../../lib/export/postgres-v2.ts),
[download limit](../../lib/export/download.ts),
[dependency transactions](../../lib/processing/postgres-dependencies.ts).

**Storage choice for the first controlled local trial: PostgreSQL bytea**, one
logical attachment per intentional Save, no physical dedup or external bucket.
This allows original bytes and receipt to commit in one transaction. It is a
bounded trial choice, not a measured long-term cost/capacity recommendation.
Proposed trial circuit: at most 10 stored images/20,000,000 original encoded bytes,
including withdrawn-but-retained images. Check capacity under transaction lock;
erased payloads free live capacity. This gate does not count as historical backfill.
No production capacity setting is created now.

## Registration and immutable binding

Proposed POST `/api/capture/v2/media/intents`, draft JSON version 1:

| Input | Validation contract before any write |
| --- | --- |
| intentId, captureRequestId | UUIDs; one intent per parent Save; same intent survives all retries |
| parentPayloadHash | Lowercase SHA-256 equals stored capture_request.payload_hash using existing canonical server contract |
| snapshotContentHash | Lowercase SHA-256 equals verified decompressed stored HTML hash |
| selection | Versioned element-index path, bounded depth/indices, frozen absolute src and resolved resource URL; exact keys and string bounds |
| selectedAt | Recorded client assertion, explicitly clock-unverified; not proof of resource acquisition or permission |

Server derives Snapshot and Encounter through capture_request. Caller supplies no
Artifact/Person/author assignment. Initial live support is only an absolute HTTPS
src, no srcset/picture, in the exact selected LinkedIn post root. Re-parse the
stored HTML; check path resolves to IMG and src equals the frozen selected URL;
reject ambiguity/removed/unsupported nodes. Parsing must be inert: no DOM resource
loads. URLs remain private and are never fetched by this server.

Keep an immutable media-registration digest over the versioned canonical request,
parent request/payload hash, Snapshot/content hash and descriptor. Hash domains
include their contract/version. Do not reuse the text-index receipt digest.
Exact URL query values participate privately; logs/reporting contain an origin
and digest, not signed parameters.

Parent must carry a future server-written controlled-media enrollment marker
from its new Save, be within the explicit registration window and remain eligible.
No retroactive attachment to arbitrary historical Snapshots. Proposed registration
window: 30 minutes from server parent receipt. This marker would be metadata outside
the unchanged V2 body, following the existing one-capture enrollment pattern.
No marker/window is installed or activated in this step.

Same ID/same canonical binding returns its existing registration; changed binding
is 409. A new ID for an already-used parent is 409 even after cancellation/erasure.
Unknown parent is 404; unavailable/unenrolled/unsupported source is rejected.
Terminal tombstones return 410, never a new intent. No image failure rolls back a
previously acknowledged text Save.

## Binary delivery, acknowledgment and authentication

Proposed PUT `/api/capture/v2/media/intents/{id}/bytes`: separate raw JPEG/PNG
body, no base64, multipart URL fetch, arbitrary storage key or replacement Snapshot.
Authenticate capture credential and explicit activation/enrollment before body
processing. Independently stream-count to 2,000,000 bytes; Content-Length is only
an early check. Bind an expected generation and a frozen acquisition assertion
(method and client acquiredAt). That assertion must be journaled before first
upload and remain unchanged on retry. Client time is not trusted server time.
Server records its own received/stored times separately.

Registration fixes an upload deadline, proposed 24 hours from server registration
for already acquired bytes. Acquisition itself is bounded separately in the
extension; neither timestamp proves which bytes a CDN displayed earlier. Reject
new late commits; allow read-only exact receipt lookup after deadlines. Expiration
requires an explicit terminal state transition rather than replacing an intent.
Deadline/retry counts are pending production implementation tests.

Decoder runs outside the DB transaction with bounded concurrency. Before commit,
recheck exact parent, intent generation, status, deadline and trial capacity. Then
store original bytea and immutable receipt atomically. Receipt binds intent,
registration digest, parent request/Snapshot, actual byte hash/length, sniffed MIME,
dimensions, decoder/validation contract, acquisition assertion and server times.
It certifies receipt/decoding/binding, **not CDN authenticity, creator identity,
semantic usefulness or exact equivalence to previously rendered pixels**.

Same successful bytes and frozen metadata returns the same receipt without another
attachment. Any changed successful payload is 409. A failed atomic commit leaves
no successful receipt or payload. Generation changed/withdrawn is 409; erased or
cancelled is 410. The extension releases its local Blob only after an exact matching
successful receipt or an authenticated terminal response that explicitly directs
discard. Status lookup alone never invents an image-save acknowledgment.

Proposed status GET stays capture-scoped and exposes binding/state/receipt metadata,
not bytes, source HTML or general notebook data. Owner-only GET original download
uses revocable session read authorization, attachment disposition, no-store,
nosniff, bounded length and verified MIME. Owner withdraw/erase requires write
authorization and trusted origin. Capture credential must not authorize notebook
export, owner media reads or erasure. No cookie/secret is ever forwarded to an
image CDN. Route auth, strict wire schemas and body readers remain unimplemented.

The proposed 2 MB binary bound fits below Vercel's documented function payload
limit; this is a design comparison, not a deployment test. Streamed response
behavior does not remove upload limits.
[Vercel function limitations](https://vercel.com/docs/functions/limitations).

## Decoder candidate and resource gates

Locally available Sharp 0.35.4 / libvips 8.18.6 is the candidate exercised by A1.
It is transitive in the lockfile, not an explicitly declared application dependency.
No package installation, update or production dependency change occurred.

Candidate configuration: encoded bytes <=2,000,000, <=16,000,000 input pixels,
static PNG/JPEG, eight-bit channels <=4; fail on warnings; retain native safety
limits; reject APNG control chunks, unsupported MIME and corrupt containers.
Header metadata is followed by full pixel decode; metadata success alone is not
validation. Preserve exact original byte hash rather than output of normalization.
EXIF orientation stays recorded separately from original width/height. A future
display derivative must bind original hash, output hash and transformation version.

Sharp documents metadata as a header read without pixel decoding, and its input
pixel limit relies on declared dimensions. Those are useful checks, not a hard
process memory/CPU sandbox.
[Metadata documentation](https://sharp.pixelplumbing.com/api-input/),
[constructor limits](https://sharp.pixelplumbing.com/api-constructor/).

At 16 million pixels, one RGBA buffer alone is 64,000,000 bytes; native allocations,
concurrent requests and copies add overhead. Before live acceptance: bound decoder
concurrency; enforce a real terminating deadline in a suitable execution boundary;
measure peak RSS/time on deployed OS/runtime; test maximum dimensions, progressive
JPEG, ICC/EXIF, palettes, sixteen-bit rejection, multipart/MPO/trailing JPEG data,
malformed inputs and animations. Promise.race alone must not be described as killing
native decoding. Pin an explicit reviewed dependency before production imports.
The laboratory decoder is not ready to accept arbitrary uploads.

## Proposed records and transaction guards

Draft record names are design identifiers, not migration/catalog entries:

| Record | Fields and invariants |
| --- | --- |
| snapshot_media_intent | Intent PK; capture request UNIQUE FK; Snapshot/Encounter bindings, parent/content/selection/registration hashes and registration time immutable; cannot rebind to another Save |
| snapshot_media_state | Intent PK/FK; lifecycle status, monotonic generation, deadlines/server event times; private descriptor JSON bound to immutable selection hash; may clear sensitive descriptor on terminal erasure, not replace it |
| snapshot_media_receipt | Intent UNIQUE FK; immutable successful original hash/length/MIME/dimensions/validation/acquisition assertion; one successful commit per intent |
| snapshot_media_payload | Intent PK/FK to successful receipt; original bytea, length/hash guards; no update; explicit erasure deletes payload while keeping a tombstone/receipt |

Future migration must enforce actual bytes length/digest at DB boundary, consistent
Snapshot/request FKs, monotonic terminal transitions and deferred consistency:
stored/withdrawn with receipt requires exactly one payload; registered/cancelled/
erased has none. Once a successful receipt exists, the state cannot return to
registered. Explicit erasure is the only allowed removal of a committed payload.
Unresolved identity can retain a Snapshot attachment without creating graph facts.

Follow the dependency transaction order: plan/lock processing scopes in stable
order before the graph lock; then media-parent lock/rows and recheck the plan.
Do not hold a media row/advisory lock and then wait for processing/graph locks.
Initial preservation has no visual processing scopes; later descriptions/indexes
must extend dependency planning rather than invent a parallel unfenced worker.
No acquisition/decoder work while holding SQL locks. Real SQL deadlock, constraint,
atomic rollback and concurrency checks are still required; the model's serial
in-memory transaction adapter is not a SQL validation result.

## Withdrawal, cancellation and erasure

| Transition | Effect |
| --- | --- |
| registered -> stored | Atomic original payload + successful receipt; local image acknowledgment becomes possible |
| registered -> cancelled | No bytes stored; terminal fence; pending local acquisition/upload cannot revive it |
| registered/stored -> withdrawn | Increment generation; no further upload; suppress image use; retain already-stored original for owner export |
| stored/withdrawn -> erased | Increment generation, delete payload, clear media-private descriptor, retain minimal binding/receipt tombstone |
| erased/cancelled retry | Terminal response, never registration/byte recreation or a new intent for that same parent |

No automatic unwithdraw/reactivate path initially. Stored media cannot be disguised
as an unstored cancellation; erasure is explicit. Parent archival suppresses use,
not binary deletion. Future derivatives/descriptions/indexes must be invalidated
and erased according to their dependencies in the same fenced lifecycle contract.
There are none in this slice.

Owner erasure applies to the live server payload and known local retry copies.
Offline devices learn terminal state when reconnecting; do not claim immediate
remote erasure. Original Snapshot HTML remains unless separately erased and can
itself contain image URLs. Tombstone hashes are retained; database WAL/backups
are not physically overwritten by a row deletion. Restore remains deferred.

## Complete export contract

Prepare a **new reviewed notebook export version, provisionally v5**, with all
media catalogs, active/withdrawn/cancelled/erased metadata, receipt dependencies
and actual retained bytea cells. Current v4 and schema tag 0018 are not silently
redefined. No future migration/schema tag number is allocated here.

One checked repeatable-read read-only transaction covers the entire notebook,
including media. Verify each retained payload's digest/length; missing/corrupt
bytes fail the entire export. Terminal erasure is explicit absence, not export
damage. Do not export authentication/session tables or capture credentials.
Private source URLs already retained as source evidence remain private export
content; no URL is dereferenced during export.

Hosted buffered download retains its 4 MiB ceiling and explicit over-limit error.
Two million original bytes become about four million hex characters before JSON,
catalog and notebook overhead: capacity cannot be judged from input bytes alone.
No partial export, media omission or fallback to v4 on schema/size failure.

**Before A2, provide a usable complete local export path** for this controlled
local workflow: same reviewed v5 catalog and one read-only snapshot, bounded at
64 MiB initially, write a clearly incomplete temporary file, validate all bindings/
digests and exact byte counts, then publish/rename only after full success. Any
size/transaction/disk error leaves no file labelled complete. Preflight the actual
trial notebook size before enabling media; over-limit requires an export-capacity
decision, not omission. This exporter is specified, not implemented or run here.
Neither export model tests nor a successful file build verify a restore/import.

## A1 conclusion and next work

Preparation is reviewable; [25 isolated tests pass](VISUAL_CONTEXT_A1_VALIDATION.md).
**Live rollout remains NO-GO.** Next is the disabled preservation-store/export
implementation slice: strict schemas and injected handlers, exact stored-HTML
validator, migration draft/guards, export-v5 fixtures and local complete-export
tool, decoder isolation/budget. Keep routes unregistered and flags off. Then obtain
authorization for any rollback-only Neon SQL validation; permanent application and
one actual image capture remain separate later actions. No providers, new Saves,
query embeddings, ranking changes or historical processing are needed for this work.
