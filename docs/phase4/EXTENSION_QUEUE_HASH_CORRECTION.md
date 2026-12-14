# Extension queue hash-order correction

2026-11-09. **Implemented and locally verified.** The Chrome storage compatibility
blocker identified by the MV3 lab is corrected in shared extension code, and the
lab normalization adapter is removed. Local extension package version is **0.3.1**.
No application database, real capture, provider, media schema, retrieval or ranking
change. No browser reload/update command or remote deployment was performed.

## Resulting behavior

An unchanged queued Save can be accepted again after Chrome storage reorders object
keys. Acknowledged legacy Saves remain acknowledged without another upload or a
fresh request ID. Changed source/note/clock/version still conflicts under that ID.
Conflicting unsaved source is retained rather than being discarded because a
different payload has a receipt with the same request ID.

| Boundary | Implementation |
| --- | --- |
| Local payload hash | [payloadHash](../../extension/lib/capture-v2.ts) validates into the existing fixed field order before JSON hashing; field values/HTML/note whitespace/clock are preserved |
| New saved receipts | Local hashVersion=validated-envelope-v1 identifies the representation; this is not a server HTTP/index/provenance contract |
| Unversioned receipts | Match the exact payload against either previously normalized JSON or Chrome's known sorted dictionary encoding; no arbitrary permutation/fallback by ID |
| Versioned receipts | Require their declared known representation; tagged legacy digest and unknown version fail closed |
| Stored pending bodies | [Outbox reader](../../extension/lib/outbox-chrome.ts) returns the validator's normalized object instead of discarding it; it does not rewrite persisted source on read |
| Queue accept/cleanup | [Queue](../../extension/lib/capture-queue.ts) checks compatible receipt hashes before acknowledgment or pending deletion; mismatched source is retained |
| Receipt storage | [Storage validation](../../extension/lib/capture-storage.ts) accepts old missing version and the new known version, rejecting unsupported versions |

Known legacy receipts keep their original digest/version absence and processing
state. Their existing interrupted-marker promotion can complete; this does not
rehash/relabel their acknowledgment. No history migration, outbox clear, new UUID,
new Save or provider replay is used to repair compatibility.

The validated envelope digest deliberately keeps the old normalized-JSON digest
for new records. It is not the server's canonical captureFingerprint, which remains
unchanged. Incoming unknown capture fields are still rejected. HTML, optional note,
source URL, URN, client clock, extension version and adapter/kind remain material
inputs; changing them cannot be acknowledged using an old receipt.

## Verification

- **599 tests passed** across Phase 2, Phase 3 and visual-context suites, including
  seven new hash/replay/legacy/conflicting-cleanup regression tests.
- **23 actual installed-Chrome MV3 checks passed**, with no lab normalization
  workaround. These include real dictionary storage, unversioned normalized and
  stored-order receipts, interrupted acknowledgment marker, rejected changed note,
  wrong version/digest, conflicting pending preservation, worker termination and
  whole-browser restart. [Recorded evidence](fixtures/mv3-media-recovery-v2.json).
- App and extension typechecks passed.
- `npm run build:ext` passed and rebuilt `extension/dist` plus the local
  `public/flaneur-extension.zip`. Manifest is 0.3.1; the background bundle contains
  the new hash contract. Package audit found the expected six files, unchanged
  ordinary permissions and the one existing API-origin permission; no lab assets.

Browser tests use a separate generated extension/profile with mock IndexedDB
receipts. They do not contact the app, Neon, real sources or providers. The actual
shared queue/storage implementation is used directly; the original 17-check lab
adapter is no longer present. This is a compatibility fix, not real image acceptance.

The local package is built from the current repository state. It was not remotely
published, installed into the user's profile or explicitly reloaded. An unpacked
extension pointing at rebuilt files picks them up when Chrome reloads it; no such
browser action was issued here. No new capture is requested for this verification.

## Next step

This removes the identified hash-order blocker. Media remains disabled and its
draft schema uninstalled. Next prepare the coordinator's real HTTPS wire-contract
bridge and trusted gesture/resource handling, plus Node decoder-worker packaging,
with synthetic fixtures and activation off. The lab's packaged URL/local mock
receipt must not be passed off as a production media receipt. Permanent schema,
actual CDN permission/Save, providers and deployment acceptance remain separate.
Historical backfill and backup restoration remain deferred.
