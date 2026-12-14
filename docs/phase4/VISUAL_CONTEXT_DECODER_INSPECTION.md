# Decoder process, owner inspection and SQL boundaries

2026-11-09. Completed disabled implementation slice. **592 scoped tests, typecheck,
production Next build and 63 rollback-only Neon SQL checks pass.** No permanent
schema/migration, real image capture, media-host permission, provider or ranking
activation. Earlier rollback-only SQL approval was reused for the same scope.

## Decoder execution boundary

[Process runner](../../lib/media/decoder-process.ts) accepts bounded bytes and MIME,
plus a trusted worker file URL from server composition. A request cannot select
that worker path. The runner never imports Sharp/native image code in its parent.
[Worker](../../lib/media/decoder-worker.mjs) loads the
[native byte validator](../../lib/media/decoder-bytes.mjs) inside a fresh Node process.

| Control | Implemented and observed |
| --- | --- |
| Wall deadline | Maximum/default 5 seconds includes spawn/initialization; termination sends SIGKILL and waits for actual process/stdio close before rejecting/releasing its slot |
| Concurrency | One active decode per module/Node process, shared across factory instances; immediate busy response instead of an unbounded queue |
| Input/output | Input <=2,000,000 bytes, supported MIME only; output <=4 KiB strict JSON; parent verifies original byte hash, length, MIME and bounded metadata |
| Environment | Worker receives a small OS-environment allowlist, constant production mode/UTC; app credentials and NODE_OPTIONS are omitted; synthetic sentinel test confirms this |
| Memory | 64 MiB V8 old-space setting; 384 MiB default/maximum sampled RSS threshold, sampled every 10 ms and checked at completion/high-water report |
| Failure privacy | Only fixed failure codes leave worker; native error text and source bytes are not logged; worker stderr is not forwarded |

Node documents `kill()` as sending a signal, so the implementation waits for close,
not just a successful kill request.
[Node 20 child-process reference](https://nodejs.org/download/release/v20.16.0/docs/api/child_process.html#subprocesskillsignal).
The V8 old-space option does not cap native allocations; RSS is the process-level
measurement. These are separate controls, not interchangeable memory guarantees.
[Node 20 CLI](https://nodejs.org/download/release/v20.16.0/docs/api/cli.html#--max-old-space-sizesize-in-megabytes),
[process memory reference](https://nodejs.org/download/release/v20.16.0/docs/api/process.html#processmemoryusage).

**The RSS monitor is sampled, not a hard OS memory quota or security sandbox.**
Transient overshoot is possible. Worker processes retain the OS permissions of
their parent. Concurrency is per module/process, not fleet-wide. Deployment worker
packaging, explicit reviewed Sharp dependency, OS resource isolation and realistic
adversarial/cold-start benchmarks remain release work. No live factory composition
or automatic environment flag enables this code.

Native validation now checks PNG chunk framing/checksums/one header, rejects APNG
and sixteen-bit PNG, and performs full decode after bounded metadata. JPEG framing
rejects truncation, trailing/appended images and MPF containers while accepting the
generated progressive-JPEG fixture. Original bytes/hash remain distinct from decoded
pixels. These cases are not a claim to support every container/color/profile variant.

## Measured synthetic checks

Nine new decoder tests include actual process timeout/termination and recovery,
shared-slot busy rejection, sampled-memory failure using a deliberately tiny budget,
environment isolation, PNG/progressive JPEG, forged MIME, size excess, JPEG framing
and PNG checksum failures. The earlier 11 native candidate tests use the same byte
validator through a compatibility entry and continue to pass.

A generated 4000-by-4000 constant-color PNG (16,000,000 pixels, 224,440 encoded bytes)
passed both observed runs. Reported child peak RSS was 133,386,240 and 144,384,000
bytes; child elapsed time was about 203 and 199 ms respectively. This excludes
parent image generation and Node bootstrap before worker code starts; the separate
parent deadline covers spawn through close. These are local Windows feasibility
measurements, not worst-case or deployed performance guarantees.

## Owner original-byte inspection

[Download factory](../../lib/media/download.ts) defaults disabled and is unregistered.
Owner authorization precedes storage reads; no capture-credential fallback. Before
returning bytes it validates the immutable receipt, exact intent/request/Snapshot/
selection binding, original byte hash/length and MIME. Responses are attachments
with a UUID-only filename, private/no-store, nosniff and explicit content length.

Registered/no-original is 404; cancelled/erased is 410; missing/corrupt bytes or
altered receipt is a generic 503 without source data. Withdrawn media/archived
parent history remains owner-readable without becoming retrieval-eligible. The
PostgreSQL transaction port now supplies a bounded payload read.

Five new unit tests cover these outcomes and auth/default-off behavior. The real
adapter's download path was also exercised inside SQL rollback fixtures. Authorization
in that harness is an explicit stub, not a real session/login end-to-end test.
No image viewer UI or HTTP route was installed, and no owner's real media was read.

## Expanded Neon rollback validation

`node scripts/database/validate-media.mjs --rollback-sql` passed **63 checks** after
adding boundary coverage to the earlier 32. Rejections now require expected SQLSTATE
constraint codes instead of treating any exception as a passing SQL guard.

New cases exercise deferred rejection of state-only/receipt-only commits, payload
without receipt, byte digest mismatch, zero/fractional dimensions, unsupported
method, oversized receipt length, wrong parent/registration binding, deadline
mutation and cancellation without descriptor removal. A 2,000,000-byte synthetic
payload commits/downloads exactly; withdrawal retains it in capacity accounting,
then erasure returns capacity. Ten subsequent synthetic images commit; the service
and direct SQL guard both reject image 11. Deferred constraints pass for the complete
valid final fixture state.

All fixtures are synthetic and decoder output is a labelled stub. SQL checks do
not certify those fixture bytes as genuine PNGs; native decoding is tested separately.
No existing source, image URL or notebook data went to any provider. Temporary DDL
and fixtures rolled back. Ledger, table/function inventories and selected counts
matched baseline afterward. Draft SHA-256 remains
`dceb7766dd6e92a8de261572fcf99390358a63f26f7694ebd2b21bfb71bcc119`.
0018 remains latest; the media draft is not installed or journaled.

## Next bounded slice

Prepare installed-extension selected-image coordination and worker-asset packaging
using synthetic data only: trusted selection tokens, exact resource policy,
IndexedDB/parent outbox reconciliation, suspension/restart recovery and honest image
states. Do not register live media routes, grant a real CDN origin, enroll a real
Save, call providers or apply permanent DDL yet. Multi-connection database contention,
deployment resource verification, complete live notebook export and restore remain
unverified. Backup restoration is still deferred; no historical backfill is started.
