# Fresh-capture enrollment: implemented and rollback validated

2026-11-12. The requested enrollment validation and regression/build step is complete.
**645 scoped tests, both typechecks, production build and 79 rollback-only SQL checks
pass.** Live media enrollment remains disabled. No permanent migration/data change,
real capture, provider call or deployment occurred.

`lib/media/capture-enrollment.ts` validates explicit server-only configuration: enabled
must be true, enrollment ID is a UUID, source is one exact canonical LinkedIn post
permalink, and the window lasts at most 30 minutes. Unknown keys, broad/tracked URLs,
profile URLs, invalid clocks and malformed identifiers fail closed. The normalized
window is copied/frozen, including lowercase UUID normalization.

`postgresCaptureStore` now accepts an optional third window callback, defaulting to
null. The live capture route still supplies only its existing index-receipt callback;
it neither reads media settings nor opens a media window. The V2 body, local queue
hash and server capture fingerprint are unchanged. No client field can self-enroll.

For a new save, enrollment requires a LinkedIn social post, exact configured source,
nonconflicting post identity and active resolved Artifact, server receive time and
the asserted client clock within the window. Under the existing graph transaction
lock, the adapter rechecks current database time and checks whether any Encounter
already carries that enrollment ID. Only an unused ID is written into the new
Encounter as `mediaEnrollment: { contract, id }`, in the same save transaction.
This narrow first trial leaves unsupported/unresolved sources as ordinary text saves;
it does not invent source identity to make media eligible.

Request replays return their existing Encounter before the enrollment callback is
consulted. They never add a marker retroactively. A second intentional Save remains
a distinct Encounter and succeeds without the already-consumed marker. Marker lookup
does not ignore archived/withdrawn history, so an old ID cannot be silently reused.
Disabled/expired/mismatched/consumed windows and optional configuration errors preserve
ordinary text Save. Actual SQL failures still abort the transaction instead of claiming
durability. A rolled-back save does not consume enrollment.

## Executed evidence

Ten synthetic tests exercise the actual adapter against a tagged-SQL transaction
model: strict configuration, window/UUID boundaries, default compatibility, one-save
consumption, historical replay, payload conflict, rollback/retry, serialized claims,
database-clock expiry, mismatched sources and contradictory identities. These tests
alone are not PostgreSQL certification.

The expanded real SQL harness ran through **DIRECT_URL**, reusing the user's existing
rollback-only media validation approval. The media draft and its digest are unchanged.
Its former 63 checks are joined by 12 sequential enrollment checks and four real
two-connection checks, for **79 total**. The sequential tests verify actual marker/
hash storage, replay, used-window rejection, historical non-enrollment, source/config
failure behavior, savepoint rollback/retry, database-clock expiry and successful
media registration from a newly enrolled parent.

The concurrency test uses two transactions plus an observer connection. Transaction
A holds a new synthetic capture/marker uncommitted. PostgreSQL reports A as blocking
B on the shared graph lock; the observer sees no committed marker. A deliberately
rolls back, B proceeds and enrolls within its own transaction, then B also rolls
back. This tests real lock blocking and rollback handoff. It does not claim a test
that commits a winner: sequential SQL and model tests cover one-use readback, while
all dev fixtures remain uncommitted. No new schema is needed for that lock test.

The existing media-table DDL/fixtures run in the separate enclosing rollback
transaction. Migration ledger, public table/function inventories and selected
capture/graph/processing counts match the pre-run baseline after all rollback work.
Only fixed status/check metadata is printed; credentials and source contents are not.
The validation command remains prepared-only without `--rollback-sql`.

Both app/extension typechecks and all **645 scoped Node tests** pass. `npm run build`
passes, including local extension packaging and the production Next/Turbopack build.
The first restricted attempt could not fetch existing Google Fonts; the network-enabled
retry succeeded without changing font configuration. The rebuilt local extension is
still 0.3.1; no browser install/reload or external deployment was performed.

Evidence: [metadata-only validation record](fixtures/media-enrollment-validation-v1.json).
The Linux qualification command now selects 37 synthetic contract tests, including
the new enrollment model tests. It still performs no SQL/provider calls and has not
been qualified on Linux here. Earlier Windows deployment evidence is unchanged.

## Remaining release work

Actual Linux/hosting runtime and packaging validation remain open. Production route/
window controls, shipping extension gesture/acquisition/journal integration, reviewed
image-host permissions, permanent media schema approval and a controlled real-image
acceptance are still required. The media draft remains outside normal migrations.
No historical enrollment, backfill, model export or retrieval/ranking change is enabled
by this implementation.
