# A0 selected-image synthetic prototype

2026-11-08. **15 browser checks passed, 0 failed**, in HeadlessChrome/156.0.0.0
on Windows with a fresh temporary profile. This laboratory is not an enabled
extension feature.

Run from the repository root:

```powershell
node scripts/visual-context/run.mjs
```

The runner bundles the existing serializer and strict capture validator into a
standalone page, serves an ephemeral loopback port and starts headless Chrome/Edge.
It accepts no source/live URL arguments, loads no environment file and imports no
application runtime/database code. Canvas generates the PNG. CSP blocks external
image/script requests; results return to the local runner. Policy tests use reserved
`.invalid` strings without fetching them. The runner closes its browser and removes
only its own temporary profile.

## Executed checks

| Group | Observed result |
| --- | --- |
| Cleaned locator | Removing preceding script/tracking subtrees changes positions; locator calculated from actual cleaned HTML resolves intended image; temporary annotation absent from live/stored DOM |
| Parent compatibility | Existing strict V2 validator accepts frozen parent with unchanged envelope keys |
| Selection exclusions | Fixture linked avatar, hidden, outside-root and serializer-removed image rejected |
| Responsive selection | srcset explicitly rejected, with no guessed candidate association |
| Replacement/unmount | Live image replacement/card removal leaves frozen binding unchanged; altering the selected stored node fails resolution |
| Resource policy | Exact synthetic HTTPS origin/resource/query required; changed path/query/origin, userinfo, fragment, non-HTTPS/local-address cases rejected |
| Byte proof | Browser decodes generated PNG; exact original hash, size and 12-by-8 dimensions match |
| Invalid bytes | HTML, MIME mismatch, corrupt/truncated and oversized encoded inputs fail |
| Structural limits | Injected APNG marker and excessive PNG dimensions rejected before decode |
| Initial journal | Parent/intent stored in one IndexedDB transaction; duplicate intent insertion cannot replace original |
| Parent ack loss | Connection reopen recovers identical parent bytes and same request UUID |
| Blob durability | Connection reopen retains Blob/hash after simulated parent acknowledgment; image remains pending |
| Wrong child ack | Each mismatched binding field aborts transaction and retains Blob |
| Retry/release | Lost ack leaves identical intent/bytes available; matching ack releases Blob |
| Cancellation | Cancelled intent rejects delayed ack without revival |

Source: [browser cases](../../scripts/visual-context/browser.mjs),
[laboratory contracts](../../scripts/visual-context/contracts.mjs),
[runner](../../scripts/visual-context/run.mjs).

## Limits and decision

- This uses actual browser DOM/decoder/IndexedDB in a normal page. It is not an
  installed extension/service worker. Connection reopen is tested; browser crash,
  worker suspension, OS restart and quota/eviction durability are unverified.
- No fetch handler or trusted-sender one-use token registry exists. No permission
  changes. The `.invalid` policy is laboratory-only. Redirects, deadlines,
  credentials/referrer and streamed byte limits need implementation and testing.
- Visibility/avatar checks cover explicit fixture shapes, not all LinkedIn layouts.
  Only simple src binding is demonstrated; responsive/picture support is withheld.
- Browser decode does not certify safe server decoding. PNG dimensions are checked
  before decode; JPEG dimensions currently follow decode. Production needs bounded
  allocation, container/animation/malformed-input coverage and metadata/orientation
  decisions. No JPEG success corpus or production resource budget is certified.
- Parent delivery and child receipts are simulations. There is no chrome.storage
  bridge, real server receipt, production state machine or storage API. The generic
  laboratory mutation helper is not a transition authorization layer.
- No real source download, Save, provider call, application DB access, ranking change
  or historical backfill occurred. No semantic qualification is established. Restore
  verification remains deferred.

**Proceed to A1 preservation preparation, not live acquisition.** Cleaned-node
binding and independent local byte durability are feasible within the tested
scope. Settle server decoder/resource budget, storage choice, authenticated intent/
receipt contracts, lifecycle fencing, complete export and deletion before live
rollout. Extension crash/restart and concrete resource-policy checks remain gates.

No visual migration has been prepared/applied. A2 still requires concrete host,
schema and one-capture review in the [design](VISUAL_CONTEXT_CAPTURE_DESIGN.md).
Optional interpretation and retrieval qualification remain later stages.
