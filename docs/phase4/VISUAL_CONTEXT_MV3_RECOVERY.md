# Synthetic MV3 coordination and restart recovery

Subsequent correction, 2026-11-09:
[shared queue fix](EXTENSION_QUEUE_HASH_CORRECTION.md) now passes 23 Chrome checks
without the normalization adapter, with legacy receipt compatibility. The original
17-check workaround and blocker analysis below are historical evidence. The media
workflow remains synthetic/disabled; local extension 0.3.1 was built, not deployed.

2026-11-09. **17 installed-extension checks passed, 0 failed**, in
Chrome/156.0.8078.80 on Windows. Extension typecheck and new script syntax checks
also pass. [Recorded metadata-only evidence](fixtures/mv3-media-recovery-v1.json).

The interrupted slice is complete. **Live media remains NO-GO**, including an
identified existing outbox hash-order compatibility issue described below.
No production extension rebuild/update, real capture, CDN permission, application
database access, provider call, ranking change or historical processing occurred.
Only the disposable browser profile's synthetic IndexedDB/chrome.storage changed.

## Executable lab and boundaries

```powershell
node scripts/visual-context/mv3/run.mjs
```

The runner accepts no source/profile/live arguments. It builds a separate extension
under ignored `node_modules/.cache/flaneur/mv3-media-lab`, starts its own temporary
Chrome profile, and loads that unpacked package through local DevTools automation.
Its manifest requests storage only, no host permissions/content scripts or app
endpoint. CSP permits its own packaged content only. It fetches one generated
12-by-8 packaged PNG; it cannot fetch an arbitrary page-provided image URL.
The user's Chrome profile and installed Flaneur 0.3.0 package are not used.

The laboratory uses actual extension pages, an actual MV3 background service worker,
IndexedDB Blob persistence and chrome.storage.local. Existing capture queue/storage
code is imported into the lab bundle; app/capture endpoints are not. Mock parent
and image receipts live in separate stores in the same disposable IndexedDB.
They are not PostgreSQL receipts, real remote persistence or successful real Saves.

The runner explicitly stops the extension's worker through the ServiceWorker domain,
checks its old target disappears, and wakes a replacement through runtime messages.
It also closes/relaunches the entire owned browser with the same disposable profile.
This is graceful browser restart and forced worker termination, not OS power-loss,
browser crash, eviction or cross-device recovery certification. Chrome's extension
testing guidance distinguishes installed-package tests and worker termination from
ordinary unit tests.
[Chrome extension testing](https://developer.chrome.com/docs/extensions/how-to/test/end-to-end-testing).

Source: [runner](../../scripts/visual-context/mv3/run.mjs),
[browser control](../../scripts/visual-context/mv3/chrome.mjs),
[coordinator](../../scripts/visual-context/mv3/coordinator.mjs),
[worker](../../scripts/visual-context/mv3/worker.mjs),
[synthetic source page](../../scripts/visual-context/mv3/page.mjs).

## Verified outcomes

| Area | Actual check |
| --- | --- |
| Package isolation | Installed lab has storage permission only and no host origins |
| Message sender | Different packaged page rejected; same-URL second document cannot consume another document's token |
| Selection token | Arbitrary resource/frozen mismatch rejected; token is one-use and not reconstructed after worker restart |
| Initial durability | Parent envelope and stable intent journal before delivery; actual acquired Blob persisted before parent queue publication |
| Parent binding | Browser canonical parent hash matches existing server captureFingerprint on the synthetic envelope; local queue hash remains a distinct contract |
| Storage compatibility | Real Chrome key reordering observed; explicit lab normalization makes its queue retry compatible |
| Worker restart | Forced old-worker termination followed by recovery preserves IDs and receipts without duplicate mock parent/image rows |
| Journal-only interruption | Text Save can finish; missing image bytes remain unavailable and acquisition count does not increase |
| Blob-only interruption | Recovery reconstructs the exact parent and preserves the original byte hash before confirmed cleanup |
| Parent ACK loss | Image bytes retained; explicit retry uses one mock parent and one image receipt |
| Child ACK loss | Parent remains saved/image pending; actual worker termination/replay retains byte identity and avoids duplicate mock receipts |
| Bad ACK | Mismatched image hash cannot release Blob or announce image saved |
| Late ACK/cancel | Generation fencing prevents local cancellation being overwritten; UI says remote state unknown, not remotely erased |
| Full browser restart | Stable request ID/Blob hash recovered and final matching acknowledgment clears local Blob |
| Corrupt Blob | Retained as local-error, not uploaded/declared saved, and another independent Save can proceed |

Seventeen executable groups cover these outcomes. The coordinator uses explicit
states: queued on device; post saved/image pending; image saved; post saved/image
unavailable; cancelled locally with remote state unknown. It never treats a parent
acknowledgment alone as image acknowledgment.

## Confirmed compatibility issue: raw JSON order in current queue hashing

**IMPORTANT / confirmed deterministic storage compatibility issue**, not a semantic
calibration hypothesis. The initial lab failed with CAPTURE_ID_CONFLICT on replay
of an unchanged parent. Inspection of real Chrome storage showed its dictionary
key order differed from the validated envelope's construction order.

Current [payloadHash](../../extension/lib/capture-v2.ts) hashes JSON.stringify directly.
[Queue acceptance](../../extension/lib/capture-queue.ts) normalizes the incoming body
through validateCapture, but compares it with hashes of raw stored objects.
[Outbox read](../../extension/lib/outbox-chrome.ts) calls the validator without
returning its normalized object. Consequently, equivalent values can hash differently
after the actual storage round-trip. Pumped saved receipts can also inherit the
stored object's alternative order. This can produce false local ID conflicts;
it is not evidence that the server created duplicate Saves.

The lab contains an **explicit adapter-only workaround**: normalize stored envelopes
on its list() boundary before invoking the existing queue. Its normalization counter
and the raw storage-order assertion are exercised by the installed-browser test.
This does not patch the production extension or migrate existing saved receipts.
The 17 passing checks therefore do not establish drop-in production compatibility.

**Smallest next correction:** make local queue hashing invariant to storage key
order through one validated representation, across acceptance, comparison and
receipt creation. Cover recognized existing receipt hash forms safely; a changed
reason/source/HTML must still conflict. Do not manufacture a fresh UUID, discard
outbox entries, rewrite source HTML or conflate this with the server's canonical
captureFingerprint. Test both pending records and previously acknowledged receipts
with actual Chrome storage round-trips before using the coordinator in the app.

## Remaining scope

The lab page is trusted packaged test code invoked by automation, not the real
LinkedIn content script or a proof of a human context-menu gesture. Actual DOM
selection/canonical source handling for LinkedIn still needs integration. The
packaged chrome-extension image URL and lab selection/receipt hashes intentionally
do not satisfy the production HTTPS media registration wire contract. No fake v1/v2
media provenance is minted from these local mock receipts.

Real CDN origin review, URL expiry/redirect/credential handling, complete ingress
deadlines, quota/eviction, terminal-server responses, cross-process contention,
deployed native worker packaging/OS resource controls and real session/route
composition remain unverified. MV3 worker assets are packaged/tested here; that
does not prove deployment of the separate Node native-decoder worker.
Malformed journal inputs are isolated where checked, but no comprehensive corrupt
storage/adversarial journal corpus is claimed. No production visual routes/schema
are activated. The prior 592-test suite and 63 rollback SQL checks remain earlier
evidence and were not rerun for this browser-only slice. Restore remains deferred.

Next task is the narrow queue hash-order/legacy-receipt correction and its Chrome
regression checks. Keep real image enrollment, permanent migrations, provider use,
ranking changes and historical backfill paused.
