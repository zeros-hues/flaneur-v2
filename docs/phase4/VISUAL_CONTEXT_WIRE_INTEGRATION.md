# Synthetic trusted selection and durable wire integration

2026-11-09. This step is complete for the isolated laboratory. Live media remains off.

`extension/lib/media-selection.ts` now provides an unconnected selection boundary.
It accepts a trusted primary-button browser click on the actual loaded IMG, checks
the clicked point is unobstructed, rejects unsupported roots/avatars/hidden or
responsive images, and derives the locator after the existing serializer removes
noise. Removing its temporary marker must reproduce exactly the ordinary serialized
post HTML. It copies the parent/selection before asynchronous hashing, preserving
the capture epoch when the live page or note later changes.

The boundary is not imported by shipping content scripts. The caller still owns
source identity, trusted metadata/origin configuration and gesture routing. The
test verifies an automated CDP-generated trusted click in a packaged extension
page, not a human gesture on LinkedIn, a production context menu or permission
for a real CDN. Point visibility does not prove the whole image is visible.

The new, separate `scripts/visual-context/mv3/wire-*` lab uses the real browser
contract bridge and shared capture queue. A one-use, expiring ticket is bound to
Chrome's actual sender/document identity. The parent, registration, upload metadata
and Blob survive in IndexedDB. A complete matching wire receipt is checked before
an atomic journal transaction rechecks pending state, generation, byte identity
metadata and the frozen preparation, then releases the Blob. A late acknowledgment
cannot change a locally cancelled record to saved. Local cancellation does not
claim remote erasure. Missing bytes after restart preserve the text Save and are
not reacquired in the background.

The lab backend is a local IndexedDB mock. It emits the complete server receipt
shape and digest domain, checked independently against the Node server parser and
hash implementation. The Node verifier also resolves the actual cleaned HTML path.
These mock receipts are not production provenance. No HTTP app route, PostgreSQL
adapter or native decoder is involved in this browser run; those have separate
earlier validation. The new coordinator is test-only, not a production integration.

Only generated PNG bytes are used. The displayed reserved `.invalid` HTTPS image
is fulfilled by CDP before it reaches the network; the worker's explicitly mocked
acquisition reads the corresponding packaged PNG. That mapping is not evidence of
real HTTPS acquisition and is not shipped. The manifest has storage permission,
no host grants, and no application credentials. A separate disposable profile is
removed after testing; the user's installed extension was not changed.

Validation:

- **17 new installed-Chrome checks pass**, including sender/document isolation,
  untrusted click denial, cleaned locator/server hash agreement, unsupported IMG
  rejection, immutable capture epoch, malformed preparation denial, worker restart,
  missing bytes, lost/forged receipt, cancellation race and full-browser restart.
- **23 existing Chrome recovery/hash checks pass again**, after the shared CDP
  driver gained event subscriptions for synthetic image interception.
- **605 scoped Node tests and both app/extension typechecks pass.**
- The initial restricted browser run timed out; the same disposable-profile run
  succeeded with browser execution permission. No browser security bypass or real
  host access was added.

Evidence: [metadata-only wire results](fixtures/mv3-wire-integration-v1.json).
Reproduce with `node scripts/visual-context/mv3/wire-run.mjs` in an environment
permitting the disposable Chrome process. It accepts no command-line arguments.

No shipping package rebuild, installation, deployment, permanent DDL, database
access, provider call, real Save, historical processing or retrieval change occurred.

Next: prepare native decoder worker assets and explicit production dependency/
deployment packaging, with an isolated packaged-worker execution check. Real CDN
acquisition, production sender/gesture integration, final route/enrollment wiring,
permanent schema approval and a controlled real-image acceptance remain open.
