# Selected-image visual context: proposed capture and provenance design

Update 2026-11-09: [A1 contracts](VISUAL_CONTEXT_A1_CONTRACTS.md) make the bounded
trial bytea choice, decoder candidate, auth/receipt/lifecycle and export requirements
concrete. [25 isolated checks pass](VISUAL_CONTEXT_A1_VALIDATION.md); live activation
remains NO-GO. Earlier unresolved choices below are superseded only where A1 explicitly
resolves them. No application schema or production route changed.

Update 2026-11-08: the subsequent user instruction authorized the isolated A0
prototype. [A0 results](VISUAL_CONTEXT_A0_RESULTS.md): 15 synthetic browser checks
passed. The design-stage boundaries below remain proposals for later live work;
no production feature/schema/provider activation has occurred.

2026-11-08. **Design only; no implementation or activation authorized.** No image
downloads, external media/model calls, database/schema changes, extension
permissions, runtime flags, new Saves or ranking changes in this step. Public
Chrome documentation was consulted; no saved source was sent to that research.

## Outcome and scope

Preserve one image the owner explicitly selects within a captured LinkedIn post,
then make that saved image inspectable alongside its exact capture. Describing
or searching its visual content is a separate optional stage. A saved image is
not a relevance verdict, reviewed relationship or Person/author identity proof.

The [evidence audit](CONTEXT_EVIDENCE_FEASIBILITY_AUDIT.md) found only generic or
empty image descriptions in Ray's stored HTML. It did not inspect pixels or
establish that an original image is recoverable. No old URL is downloaded or
retrofitted into the earlier Snapshot by this design. Notes remain optional.

Initial scope: one user-selected, loaded static image inside the selected post
root. No profile avatars, neighboring cards, whole-feed capture, carousel sweep,
hidden media, video frames, animations, OCR product, universal clipping or
background re-fetch. Ambiguous/unsupported selection preserves ordinary text
Save and reports the image's actual state.

## Acquisition decision

**Proposed first method: acquire the exact frozen selected-image URL in the
extension's trusted context, preserving the received image bytes.** This is a
linked-image response acquired at a recorded time, not a guarantee that its
pixels equal a previously rendered viewport. Dynamic or replaced resources
remain distinguishable by their actual content hashes and acquisition times.

| Method | Assessment |
| --- | --- |
| Selected image response in extension | Preferred feasibility target: bounded resource, original received bytes, no feed screenshot; requires concrete image-host permission review |
| Locally cropped visible-tab screenshot | Deferred alternative: represents rendered pixels, but initial capture includes the visible viewport in memory and has focus/scroll/zoom/occlusion risks |
| Server fetch of caller-supplied URL | Excluded from initial design; server receives bytes only, with no URL-fetch endpoint |
| Canvas drawing of a cross-origin page image | Not assumed to bypass browser restrictions; failure is not a reason to relax the browser security model |

Chrome permits extension-context cross-origin requests with host permission;
content scripts remain subject to the page's origin restrictions.
[Chrome network-request documentation](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests).
The current manifest has activeTab but no image-CDN host permissions. activeTab
is temporary access following a user gesture; it must not be treated as a
grant to every third-party image host.
[Chrome activeTab documentation](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).

Host permissions operate at origin scope: their path component is ignored.
Therefore a narrow-looking image path in a manifest does not enforce exact
resource selection. Runtime binding must enforce the selected URL independently.
[Chrome match-pattern documentation](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns).
Actual origins are not guessed from a domain suffix; inspect the selected URL
locally and review the exact origin before granting anything. No all-URLs grant.

The screenshot alternative requires a separate decision: Chrome's API captures
the active tab's visible area, not a selected image element. It supports activeTab
or all-URLs permission, but that does not provide an atomic DOM-region capture.
[Chrome visible-tab capture reference](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab).
No full viewport may be persisted, uploaded or sent to a model under this design.

## Owner interaction and selection epoch

Keep normal text-only Save unchanged. Offer an optional image inclusion control
with a visible indication of the chosen image; no extra mandatory note, taxonomy
or confirmation ceremony. The first controlled prototype uses an explicitly
chosen image, not an unvalidated heuristic selecting all IMG nodes.

Bind image selection to the same capture epoch as the already-frozen post HTML:

1. Confirm the trusted extension sender, main-frame document and selected post
   root. Freeze request UUID, post HTML, source URL and selection descriptor.
2. Compute the selected node's locator in the **actual cleaned serialized HTML**,
   not a mutable class selector or an index from a different DOM tree. Verify
   it still resolves to the selected media. If cleaning removes or ambiguates
   the node, withhold the image rather than guess.
3. Freeze the exact resolved image URL, candidate source attributes, element
   role and selection time. A responsive currentSrc must be verifiably represented
   by the stored node/srcset descriptor; otherwise selection is unsupported.
4. The existing serializer snapshots a card before the note is typed. Do not
   silently select a replacement image from a later/live card after it unmounts.

The private HTML/manifest can retain necessary source details. Signed URL query
values are not logs, model input or public manifest data; inspection uses a
redacted origin and digest. No arbitrary URL is accepted from a page message.
The trusted worker resolves only a previously registered one-use selection token,
bound to document/post/request and the approved origin. This follows Chrome's
guidance to constrain extension resource fetching rather than act as an arbitrary
content-script URL proxy.
[Chrome cross-origin message guidance](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests#limit-content-script-access-to-cross-origin-requests).

## Versioning and durable delivery

The current V2 envelope is strict, its fingerprint includes exact HTML/fields,
and the ordinary outbox stores JSON in chrome.storage.local. Its request bound
is 4,000,000 bytes and HTML bound 3,000,000 bytes. Do not append base64 images,
unknown keys or a changed retry body to that existing envelope.

Propose a media coordinator for image-enabled Saves only:

- One IndexedDB journal transaction first retains the unchanged V2 parent
  envelope and stable media-intent UUID/descriptor. Later it retains the frozen
  acquired Blob bytes. No claim of cross-store atomicity with chrome.storage.
- Existing parent delivery still uses the current V2 endpoint and request UUID.
  The journal can reconstruct that exact request if it crashes before queueing,
  or retry it if its acknowledgment is lost. It never creates a second Save ID.
- After parent acknowledgment, register the media intent through a separate
  authenticated child endpoint. The server binds it to the returned Snapshot
  and original stored-node descriptor. It accepts no arbitrary Snapshot or source
  reassignment. Unknown canonical identity need not erase the capture: media can
  attach to the raw Snapshot/Encounter without inventing a Person/Artifact link.
- Acquisition and byte upload happen outside the parent transaction. Server
  stores validated bytes atomically with a child-operation receipt. Parent Save
  can be durably confirmed while image delivery is pending or unavailable.
- Only a matching child acknowledgment permits local Blob/journal cleanup.
  Retry keeps the same intent, manifest and byte hash; changed payload conflicts.

Recovery cases must cover journal-before-parent, parent-ack loss, worker suspension,
acquisition failure, server registration failure and image-upload acknowledgment
loss. Existing text-only outbox behavior is retained, not silently migrated.

UI states distinguish: queued on device; post saved/image pending; image saved;
image unavailable. A saved post is not falsely described as a saved image.
No model generation blocks either durable acknowledgment.

## Acquisition and byte-validation bounds

Engineering starting proposals, **not measured hosting limits or PRD constants**:
one image per Save, 2,000,000 encoded bytes, 16 million decoded pixels, static
JPEG/PNG only, finite download timeout and bounded retries within a short explicit
acquisition deadline. Deployment and decoder feasibility must confirm the limits.
Use a separate binary request; do not rely on Content-Length alone.

Requirements before any real acquisition:

- Exact reviewed HTTPS origin and frozen resource; reject userinfo, non-HTTPS,
  local/private-network targets and redirects in the initial scope. Do not add a
  credentialed proxy, copy page cookies or forward the capture secret to a CDN.
- Fetch with no ambient credentials/referrer where supported, fail closed if
  the selected resource requires an unsupported authenticated path. Do not scrape
  another URL or fall back to a screenshot without a new reviewed method.
- Bound streamed encoded bytes, time, decoded dimensions and frame count.
  Sniff/decode safely; MIME claims or image signatures alone are insufficient.
  Unsupported animation/SVG/HTML/corruption is image-only failure.
- Preserve original received bytes privately with their exact hash. A safe
  display/model derivative has its own hash, parent hash and transformation
  version. Do not pretend a resized/metadata-stripped derivative is the original.
- Original image metadata may be retained in the private source record; a later
  provider payload uses a reviewed derivative that excludes ancillary metadata
  and source URLs. That choice is disclosed before feature activation.
- After a stale URL/deadline, mark unavailable rather than re-fetch a changed
  live page or silently replace a media intent. Any later acquisition must record
  its own time and user action, not pretend to be pixels captured earlier.

This does not promise offline acquisition from browser image caches. If bytes
have not been obtained, an offline intent is only a pending selection. Already
obtained Blob bytes must survive a subsequent offline upload/reload.

## Proposed storage and integrity boundaries

No migration is prepared or numbered here. Minimum preservation stage proposes
two separate concerns rather than mutable state on Snapshot content:

| Proposed record | Purpose / required fields |
| --- | --- |
| Media intent | Stable intent ID, parent capture request/Snapshot, immutable selection-manifest hash and locator, selection/acquisition deadline, controlled operational state and error code |
| Snapshot media | Immutable attachment ID and intent link, Snapshot ID, original byte hash/length/MIME/dimensions, original bytes or durable private storage reference, acquisition time and method, optional derivative references |

Foreign keys and guards must bind request to Snapshot and intent to the exact
selection; receipt conflicts reject mutation. Attachments do not need Person
identity proof. URL/byte similarity cannot establish authorship or merge objects.
Same bytes may be deduplicated physically later, but every intentional Save keeps
its own logical attachment and Encounter. No physical dedup is required initially.

Use the existing lease/fencing approach when processing media. Do not overload
the Concept enrich scope or globally change existing semantic fingerprints.
An image intent/upload is not an already successful processing run.

Storage choice is not finalized. Small PostgreSQL bytea is the first schema
candidate because current snapshots/export use exact binary cells; validate
cost/limits/backup behavior before choosing it. External object storage would
require a separate durable object/DB reconciliation design and private signed
access, not an untracked URL pretending to be a recoverable capture.

## Optional interpretation is a later stage

Phase A preserves/inspects pixels only; it does not make form-language search
work automatically. Phase B would optionally produce a bounded visual description
under a separately reviewed provider/model/payload and processing contract.
No provider or vision model is selected in this design.

Any generated description stays **Inferred**, including purported OCR text or
identity. It references the exact original/derived media hash, Snapshot, optional
caption input hash, model/prompt/version and successful processing run. If regions
are cited, coordinates specify their actual image basis and transformation, not
fake text code-point locators. Source pixels and User reasons remain separate.

No automatic Person identification, creator attribution, employment claim,
Concept/relationship promotion or historical source reinterpretation. User
confirmation may be a separate deliberate action; it does not rewrite the model's
original truth layer. Do not invent precise forms, materials, purpose or behavior
not visible in the provided image. Unknown and ambiguous descriptions remain so.

If indexing later includes a visual description, use a new opt-in index contract
and bind the media/derivative/description inputs as well as text/notes. Existing
receipt v1 verifies its existing text-only input, not future visual inputs. Do not
retroactively expand it or reindex the notebook by changing a global version.

## Inspection, export, deletion and withdrawal

- Owner-protected source inspection shows the actual retained image/derivative,
  capture/acquisition distinction, optional Inferred description and provenance.
  Original downloads need authenticated access, correct content type/disposition
  and bounded decoding. No public media bucket or executable SVG/HTML rendering.
- Review/reject/archive/hard-delete semantics must be defined before rollout.
  Withdrawing media or a description invalidates dependent index heads/results
  while retaining permitted source/User history. Binary erasure requires explicit
  handling of originals, derivatives, local journal copies, cached copies and any
  external storage, not just hiding the thumbnail. Prevent duplicate retry revival.
- Parent archival/source-link withdrawal suppresses retrieval without claiming
  physical deletion. Cross-Snapshot dedup must not erase another active capture
  or retain bytes after all authorized references are explicitly erased.
- Full export must include media intent/history, actual recoverable bytes and
  derivatives/derivations or explicit lossless external-binary packaging. Current
  v4's 4 MiB buffered download cap cannot silently omit images. Prepare a reviewed
  bounded bundle/streaming path or clear over-limit failure before live rollout.
- New tables require export catalog/version review, migration and rollback-only
  validation, then separate permanent-schema authorization. Recovery/restore is
  still deferred and must not be declared verified by media export tests.

## Staged execution and decisions

| Stage | Deliverable / boundary |
| --- | --- |
| A0: browser-only feasibility | Synthetic image/post fixture; explicit-selection, descriptor binding, exact-origin resource policy, local journal and byte-validation contracts; no DB/provider/real-source fetch |
| A1: preservation implementation preparation | Reviewed storage/API/export/deletion design, schema/migration preparation, decoder/hosting checks, isolated transaction/retry tests |
| A2: controlled preservation acceptance | Separately authorize concrete host permission, migration and one genuine selected-image capture; verify pixels, source binding and retrieval withdrawal without a model |
| B: optional visual interpretation | Review actual minimal image/caption payload and provider/model, obtain export approval, then test grounding/uncertainty on a bounded new capture |
| C: contextual retrieval evaluation | Preserve Q9 negative/Q19 expectation/C2 positive and independent controls; test candidate admissions and final results before changing qualification |

**Next bounded step is A0 specification/prototype with synthetic data only.**
Test whether one-image acquisition and durable binding work before preparing a
database migration or provider pipeline. No more real Saves or permission prompts
are needed for A0. Real CDN origins, provider choice, storage capacity and limits
remain explicit later decisions. Useful visuals may improve available evidence;
they do not by themselves validate the rejected .50 rule or personal relevance.
