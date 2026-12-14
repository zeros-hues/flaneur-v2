# Index receipt storage: migration 0018 review

2026-11-07. **Explicitly authorized and applied to Neon dev.** Qualification
activation remains NO-GO. This migration creates processing provenance only;
it does not establish relevance, change ranking or reprocess any old source.

## Application result

The user explicitly approved permanent 0018 application after its 48-check
rollback-only validation. Preflight confirmed that 0018 was the only pending
migration. The DIRECT_URL administrative runner committed exactly one migration,
moving the matching ledger from 18 to 19 entries and public tables from 41 to 42.
Read-only postflight reports no pending migrations. All 48 rollback-only SQL
assertions also pass against the installed schema; synthetic fixtures roll back
and the installed table/functions, ledger and checked counts remain unchanged.
An idempotency rerun applies zero migrations (19 previous, 19 total).

No real receipt, capture, identity or notebook assertion was created. No provider
was called, no historical source was replayed and no worker, configuration or
ranking route was activated. Storage installation is complete; real output
binding and qualification acceptance remain separate work.

## Concrete change

`db/migrations/0018_index_receipts.sql` adds `processing_index_receipt`: 17
columns, run primary key, unique lease token, five foreign keys, two indexes,
SHA-256 format checks and pinned contract/model/task/dimension checks. Public
tables increase from 41 to 42; auth tables are unchanged.

Three functions implement canonical stored-vector hashing, insertion/history
guards and deferred terminal-completion checks. The BEFORE trigger requires a
matching current unexpired index lease/run/input, current parse head and text
representation hash, active source/Encounter, explicit capture opt-in, latest
capture and matching actual stored vector/model. UPDATE and DELETE reject
receipt rewriting. The deferred constraint trigger requires the same job/run
to finish successfully with the pinned model and contract before commit.

Historical receipts do not require heads to stay current forever. Current
eligibility is rechecked by the diagnostic reader. Physical deletion remains
a separate reviewed operation; this migration adds no cascade or purge path.

## Prepared adapter

Integration update, 2026-11-07: [worker integration](../phase4/D1_RECEIPT_WORKER_INTEGRATION.md)
now connects this adapter behind a disabled-by-default, one-source/one-save
fresh-capture opt-in. The extended rollback-only fixture passes 75 assertions,
including real scheduler/dispatcher calls with synthetic providers. Earlier
disconnected-state descriptions below are superseded by this integration.

`lib/processing/postgres-index-receipt.ts` accepts an injected connection; it
opens no pool and loads no credentials. Its store acquires graph then index
scope/job/head/run locks, checks lease and current input, writes/readbacks the
actual float32 vector, inserts its receipt and completes job/run atomically.
Its diagnostic reader uses a checked read-only repeatable-read transaction.

The new index fingerprint is separate from capture-semantic-v1. Both writer and
reader require server-side Encounter `source_context.semanticIndexContract` to
equal capture-index-receipt-v1. **By default production capture does not set this marker;
the scheduler selects this version only for opted-in new captures, and retrieval
ranking does not consume these receipts.** Existing unmarked captures, fingerprints and Concept enrichment
are unchanged. No receipt can be issued by merely auditing an old vector.

The scoped new-capture policy and worker integration are implemented locally
but not activated. Do not set the marker on real historical Encounters or
globally change the old scheduler. Existing Person vectors cannot borrow Artifact proof.

## Export compatibility

The exact 42-table family selects notebook export version 4/schemaTag 0018.
Receipt history and every receipt column are included as PostgreSQL text cells;
auth/session credentials remain excluded. Exact receipt manifest validation
rejects missing/changed columns. Older complete 38-table v2 and 41-table v3
exports retain their behaviour. Receipt storage requires the source-neutral
Person schema and complete Walk family. Import/restore remains unverified and
is not certified by this change.

## Validation and current Neon state

- 550 synthetic tests pass, including receipt contract and new v4 export cases.
- Approved rollback-only Neon SQL validation passes 48 assertions on November 7.
  Timestamp/source-marker corrections affected the fixture only; migration and
  adapter code were unchanged. Application TypeScript was rechecked afterward.
- Application TypeScript passes with incremental writes disabled.
- Production application build and extension package pass. Schema regeneration
  reports no changes; snapshot/journal and Drizzle definitions agree.
- Pre-application read-only preflight confirmed 18 matching entries, 41 public
  tables and only 0018 pending. Post-application preflight confirms 19 matching
  entries, 42 public tables and none pending. Both rollback-only validation runs
  preserve their respective pre-run schema/ledger/counts.
- The earlier 19 read-only vector-format checks did not exercise these new SQL
  functions, triggers or adapter transactions. They do not certify this migration.

## Completed rollback-only SQL validation

Validated command:

    node scripts/database/validate-index-receipt.mjs --rollback-sql

Default invocation without the flag is prepared/no database access. The explicit
runner uses DIRECT_URL with safe error codes, validates the local ledger prefix,
and applies only migration 0018 inside an outer transaction if it is pending.
It never writes the migration ledger. It inserts a uniquely named synthetic web
capture, parses it with local extraction, uses synthetic vectors and scopes all
claims to that fixture Snapshot. No real provider is called, no historical queue
is drained and no original source content is exported.

The 48 passing assertions cover successful binding/readback, unknown token/target,
SQL digest mismatch, returned-output mismatch, expiry during completion,
unfinished-run deferred rejection, actual transactional rollback, replay,
immutable history, exact receipt export, and invalidation after vector/model,
head, archive, opt-in or note changes. Every fixture and pending DDL is rolled
back; before/after Snapshot, run, Artifact, capture, Encounter, Observation,
registry, job, head and representation counts match. The ledger and receipt
table/three-function presence also match. The runner also
supports already-applied 0018, still using rollback-only fixtures.

The runner passed under the user's explicit rollback-only authorization.
Initially the fixture omitted the article source marker; a later fixture step
also left all constraints immediate before a new Observation insert, causing
the registry's BEFORE registration check to run too early. Both fixture issues
were corrected without weakening guards. Failed attempts rolled back.
Committed two-connection contention remains unverified. Rollback fixture checks
do not establish committed concurrency or real fresh-provider acceptance.

The user separately approved permanent 0018 application, now completed as
reported above. That approval does not authorize provider replay, real capture
processing or ranking activation. Backup/restore verification remains deferred
under the user's instruction.

## Qualification decision

Current real output-bound receipts remain zero. Keep ranking unchanged and
strict qualification baseline-equivalent. The scoped worker integration is
now reviewable and inactive. One specifically approved fresh capture/provider run can establish
real proof. Then repeat strict comparison and owner judgments for new admissions
plus independent near misses before reconsidering the qualification decision.
