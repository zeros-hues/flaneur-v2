# Disabled selected-image wire bridge

Follow-up: [synthetic trusted selection and durable wire integration](VISUAL_CONTEXT_WIRE_INTEGRATION.md)
passes 17 new Chrome checks. The next open preparation step is native worker packaging;
shipping sender/gesture and real resource acquisition gates remain open.

2026-11-09. Contract preparation complete; live media remains NO-GO.

`extension/lib/media-wire.ts` is an unconnected browser module. No entry point imports
it, and it installs no listeners, permissions, routes or network transport.

It constructs the existing server v1 registration from a validated, copied V2
parent and an exact HTTPS selection descriptor. It computes separate local queue,
server canonical parent, Snapshot content, registration and selection hashes.
Original HTML and owner-note bytes remain unchanged. Intent/request UUID casing
and registration timestamps follow the server contract. Tests compare against the
actual server fingerprint, Zod parser and domain-hash implementation.

Reviewed origins must be supplied by trusted configuration; page messages cannot
grant them. Descriptors reject credentials, fragments, relative/non-HTTPS URLs,
responsive/A0 descriptor fields, inconsistent resources and invalid paths.
This module does not prove DOM visibility, selected node identity, a human gesture,
sender authority or resource acquisition. The server independently checks the saved
HTML path and resource. Actual content-script/context-menu coordination remains pending.

The receipt verifier checks the complete server receipt shape, identities, parent
preparation integrity, Snapshot binding, registration/selection domains, actual byte
hash/length, MIME, dimensions and server receipt digest. A successful check alone
does not authorize Blob deletion: the durable coordinator must atomically recheck
its current generation/state. Receipts contain no generation field. The verifier
validates upload metadata but cannot detect a concurrent cancellation itself.
It performs no image decode and does not replace native server validation.

Validation: **605 scoped Node tests pass**, including six new wire cases; app and
extension typechecks pass. Tests invoke the actual handler factories with synthetic
in-memory storage, injected decoder and `Request` objects; no HTTP fetch, DB or provider
is involved. The default-disabled factory still returns 503 without mutation.
These are not installed-Chrome integration or native decoder acceptance results.
The preceding 23 Chrome checks remain historical evidence and were not rerun here.

No live package was rebuilt: this module is deliberately absent from the shipping
entry points. No schema, ranking, real capture, provider, deployment or browser
installation changes occurred.

Next: connect trusted gesture/cleaned-node freezing to this contract in the synthetic
MV3 coordinator, then exercise actual wire receipts and generation-fenced Blob
cleanup across restart. Prepare native worker asset packaging before live enrollment.
Permanent media DDL and a controlled real-image workflow remain later gates.
