# Disabled media store and complete-export implementation

Subsequent approved validation, 2026-11-09:
[32 real rollback-only SQL checks passed](VISUAL_CONTEXT_SQL_RESULTS.md).
Corrected draft CASE syntax; baseline schema/fixtures restored by rollback.
The implementation-time statements below that SQL had not yet run are historical.
No permanent schema, live media route or capture activation occurred.

2026-11-09. Implemented and locally checked. **Live media remains NO-GO.**
No Neon connection, SQL execution, real capture, media/provider request, ranking
change or historical processing occurred during this slice. Existing public font
requests were needed for the production build; no notebook data went to them.

## Implemented behavior

- [Contracts](../../lib/media/contracts.ts) strictly validate versioned registration,
  upload metadata and decoder output. UUID/time spellings are canonicalized before
  hashing, keeping SQL textual timestamps and retry digests consistent. The server
  capture payload hash is distinct from A0's local JSON hash.
- [Stored-source selection](../../lib/media/selection.ts) bounded-decompresses the
  exact retained HTML, checks its hash, parses inertly and resolves the selected
  node inside one LinkedIn post root. Wrong locator/src, nested post, avatar-link,
  hidden/picture/srcset and unreviewed origin fail closed. It never fetches a URL.
  Rendered visibility and CDN authenticity are not inferred from static HTML.
- [Service](../../lib/media/service.ts) binds the child to the existing request's
  Snapshot/Encounter, enforces new server enrollment/eligibility, 30-minute
  registration and 24-hour upload windows, exact replay, generation fencing and
  ten-image/20 MB capacity. Decoder work stays outside transactions; commit rechecks
  eligibility, deadline, generation and actual bytes. Withdrawal retains history;
  erasure removes payload and private selection while keeping a minimal tombstone.
- [PostgreSQL adapter](../../lib/media/postgres.ts) uses only a supplied connection
  and explicit enrollment ID. It serializes preservation through graph/budget
  locks and atomically writes receipt/payload/state. No application pool, environment
  loader, enrollment writer or background worker is imported or created.
- [Injected handlers](../../lib/media/handler.ts) default disabled. Capture auth
  precedes body reads/decoding; owner-only lifecycle uses a separate authorization
  port. JSON and raw binary bodies have independent actual byte bounds. Status
  excludes private selection/source URLs. The decoder is injected; no native
  decoder is promoted into a live handler.
- [Draft DDL](../database/drafts/snapshot_media_v1.sql) is outside automatic
  migrations, with immutable binding/receipt/byte guards and deferred completeness.
  [Rollback harness](../database/MEDIA_PRESERVATION_SQL_VALIDATION.md) is prepared
  but **not run**. No SQL success claim is made.

The handlers/adapter have no imports from `app` or the extension. No HTTP route,
manifest permission, production flag, media enrollment marker writer or app UI
is registered. Calls in tests explicitly provide synthetic enrollment/decoder
ports. Inactive code cannot capture or process images by itself.

## Complete notebook export

[Existing export builder](../../lib/export/v2.ts) now recognizes the exact four-table
media family only alongside all prior receipt/Walk/source-neutral catalogs. Complete
media schemas select notebook v5 with schemaTag `media-preservation-v1`; current
0018 databases continue producing v4. Partial or changed families fail closed.
No normal database schema changes in this slice, so existing live output stays v4.

[Media verification](../../lib/media/export.ts) checks request/Snapshot/Encounter
links, canonical selection/registration/receipt digests, deadlines/state/generation,
all retained original byte hashes and lengths, and explicit erased absence.
Withdrawn source bytes remain present. No omitted images, stale v4 fallback or
partial-success document. Existing hosted download retains its 4 MiB ceiling.

[Local file writer](../../lib/export/local-file.ts) builds one complete bounded
document from one checked source transaction, then writes/fsyncs a new private
temporary file and publishes it with an atomic no-replace hard link. Existing
destinations are never overwritten; partial files are removed on ordinary failures.
It buffers at most the configured 64 MiB document bound plus process overhead;
this is not an unbounded streaming exporter or a guarantee against OS power loss.
Filesystems without hard-link support fail rather than falling back to overwrite.
Unix mode 0600 is requested; Windows access remains subject to the parent directory
ACL. No encryption or restore/import verification is claimed.

Administrative tool defaults to prepared/no environment/database access:

```powershell
node scripts/database/export-memory.mjs
```

Its explicit future read-only mode is:

```powershell
node scripts/database/export-memory.mjs --read-only --name my-memory.json
```

That mode uses `DIRECT_URL`, the existing repeatable-read read-only PostgreSQL
export source, a 64 MiB ceiling and a restricted output filename. It writes only
beneath ignored `node_modules/.cache/flaneur/exports`, checking resolved ancestors
before creating directories. It prints only outcome/version/size/path, not source
content or credentials. **This mode was not run against Neon.** Unit tests wrote
only synthetic exports in fresh OS temporary directories.

## Verification and remaining gates

- 578 tests passed across `scripts/phase2`, `scripts/phase3`, and `scripts/visual-context`.
  This includes 16 new implementation tests, 25 earlier decoder/model tests and
  existing legacy export/capture/retrieval tests. A0 browser tests remain separate
  earlier evidence; no unchanged A0 rerun is claimed.
- `npm run typecheck` passed.
- `node node_modules/next/dist/bin/next build` passed after retrying the existing
  Google Fonts downloads with network access. No media routes appear in its route list.
- Both administrative tools' default prepared modes passed without opening a DB.
- No live SQL checks, deployed export, complete notebook file from Neon, media
  migration application or restore test occurred.

**Next: authorize/run the prepared rollback-only SQL validation**, then address
any actual adapter/trigger findings. Before permanent promotion: real SQL capacity/
race/contention tests, schema/Drizzle journal review, native decoder isolation and
resource bounds, owner-authenticated original-byte inspection, extension trusted
selection/resource handling and worker/crash recovery remain release gates.
Fresh real Save/provider permissions from earlier slices have been consumed and
are not reused here. Keep broad calibration/backfill and ranking changes paused.
