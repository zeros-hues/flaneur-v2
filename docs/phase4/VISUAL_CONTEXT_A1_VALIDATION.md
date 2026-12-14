# A1 isolated validation results

2026-11-09. **25 tests passed, 0 failed**: 11 decoder-candidate tests and 14
preservation-model tests. No application code imports either laboratory module.
No .env, credentials, real source data, network acquisition, application database,
provider, route, extension permission or ranking changes involved.

```powershell
node --test scripts/visual-context/decoder-candidate.test.mjs scripts/visual-context/preservation-model.test.mjs
```

Local Node v20.16.0; Sharp 0.35.4 / libvips 8.18.6 already installed. Tests use
generated 64-by-48 JPEG/PNG data, constructed corrupt/oversized headers, synthetic
IDs/URLs and an injected in-memory transaction store. The decoder test emitted
Node's experimental JSON-module warning; all checks completed successfully.

## Observed evidence

| Area | Executed result |
| --- | --- |
| JPEG and PNG | Both fully decode and report exact original SHA-256, length, MIME and dimensions |
| Unsupported/false input | HTML/SVG/GIF, MIME mismatch, empty/non-Buffer/encoded excess rejected |
| PNG boundaries | APNG control chunk, truncation and trailing bytes rejected |
| Header versus pixels | PNG with valid dimensions but corrupted IDAT passes metadata read and fails full decode |
| Pixel limits | Large PNG with valid IHDR CRC and JPEG SOF dimensions hit input pixel limit |
| Metadata preservation | Oriented JPEG retains original digest/dimensions/orientation; normalized output has a different digest |
| Concurrent registration | Same intent resolves to one binding; another intent for same Save fails |
| Parent/selection proof | Wrong parent/content hashes, selection proof or unenrolled parent fails |
| Immutability | Changed registration fingerprint fails; changed committed bytes or falsely claimed digest fails |
| Lost acknowledgment | Concurrent identical byte commits replay one successful receipt |
| Withdrawal/archive races | Generation change and parent archival before commit prevent late attachment |
| Failed transaction | Injected failure after staging bytes leaves neither receipt nor bytes committed |
| Erasure/revival | Bytes removed; delayed upload, same registration and replacement ID cannot revive erased media; repeated erase is idempotent |
| Cancellation | Unstored intent becomes terminal; cancellation cannot erase already-stored bytes |
| Export | Withdrawn original retained, erasure explicit, missing/corrupt bytes and exact serialized size excess fail rather than omit |

## What these results do not certify

The model accepts already-validated internal objects and injected selection proof.
It is not a strict wire parser, authorization layer, real HTML validator, SQL store,
deadline/capacity limiter or production transition implementation. Its deterministic
transaction serialization demonstrates intended outcomes, not PostgreSQL locking
or trigger correctness. Placeholder model bytes are not passed off as decoded
images; actual decoder tests are a separate group.

The decoder candidate uses real native decoding but has no hard process memory/CPU
boundary, streamed body reader, deployed-runtime benchmark, complete JPEG container
guard or adversarial corpus. It is not wired to a route. Dependency installation
or promotion from transitive to direct application dependency was not performed.

Export tests cover only a labelled synthetic media fragment. They do not create
the proposed complete notebook v5 format, a local file exporter or a restore test.
A0's 15 browser tests remain separate earlier evidence and were not rerun because
no A0 code changed. No full application test/build result is claimed for this slice.

Decision: A1 preparation complete, live rollout **NO-GO** pending the concrete
implementation/release gates in [A1 contracts](VISUAL_CONTEXT_A1_CONTRACTS.md).
