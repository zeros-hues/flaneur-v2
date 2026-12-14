# D.1 index receipt validation and qualification decision

Follow-up, 2026-11-07: [fresh-only worker integration](D1_RECEIPT_WORKER_INTEGRATION.md)
implemented and inactive by default. Extended SQL validation passes 75 assertions;
full suite 561 and production build pass. Earlier disconnected-state notes are
historical. No real output receipt exists; ranking activation remains NO-GO.

Follow-up, 2026-11-07: [0018 permanently applied](../database/INDEX_RECEIPT_MIGRATION_0018.md)
under separate explicit authorization. Installed-schema rollback validation
passes 48 assertions; ledger 19, public tables 42, none pending; idempotency zero.
Earlier "no permanent schema change" statements below describe previous steps.
Current real output-bound receipts remain zero; worker and ranking stay unchanged.

Follow-up, 2026-11-07: [real SQL validation](../database/INDEX_RECEIPT_MIGRATION_0018.md)
passed 48 approved rollback-only assertions. This supersedes earlier notes below
that SQL execution was unverified. No permanent schema change remains; current
real output bindings remain zero and qualification activation remains NO-GO.

Follow-up, 2026-11-04: [0018 storage and adapter](../database/INDEX_RECEIPT_MIGRATION_0018.md)
are now prepared, including export v4 and an explicit rollback-only SQL runner.
The earlier "no PostgreSQL adapter yet" statement below is retained as history
of the contract-only step. SQL execution/application remain unauthorized and
unverified; the adapter is still disconnected from live worker and retrieval.

2026-11-04. **Qualification decision: NO-GO for production activation.**
The receipt contract is prepared and tested, not connected to capture or
retrieval. No migration, historical reprocessing, source export or ranking
change. Reconsider only after actual output-bound receipts and relevance
validation exist; the optimistic experiment is not deployment acceptance.

## Prepared implementation

`lib/processing/index-receipt.ts` provides:

- Exact document formatting matching capture-semantic-v1, ordered owner notes
  and existing UTF-16 truncation, without changing the live worker.
- A digest of exact provider text/model/task/dimensions alongside full current
  source/parse/index fingerprints. Changed notes outside truncation still
  invalidate through the full index input fingerprint.
- Canonical vector hashing: uint32BE UTF-8 header length, JSON header
  `[digestVersion,model,task,dimensions]`, then float32BE components. Signed zero
  is normalized; sparse/non-finite/overflow/wrong-size/all-zero vectors fail.
- Strict receipt parsing and a verifier checking eligible source, prospective
  opt-in, matching object/Snapshot/representation/input, current heads, successful
  run/job/lease identity, current stored model and vector output.
- Injected transactional orchestration: lock/check current input, write vector,
  compare actual returned stored output, insert immutable receipt, recheck lease
  and finish job/run together. Repeated terminal completion is stale.

There is **no PostgreSQL adapter yet**. The transactional interface specifies
requirements; memory transaction tests do not prove PostgreSQL rollback,
locking or concurrency. Verifier inputs must come from trusted server database
reads. Strict JSON parsing alone does not authenticate a receipt or source.

## Prospective storage and integration contract

Propose an additive `processing_index_receipt` table, not created now:

| Group | Required fields / integrity |
| --- | --- |
| Execution | run_id primary key referencing processing_run; job_id and unique lease_token match that index run/job |
| Source | target_id, snapshot_id, representation_id foreign keys; representation belongs to Snapshot and same target Artifact |
| Input | text_hash, parse_fingerprint, index_fingerprint, provider_input_digest; SHA-256 hex, recomputed from validated current source and notes |
| Versions | receipt contract, digest version, exact model, RETRIEVAL_DOCUMENT task and positive dimensions matching the projection |
| Output | vector_digest of actual UPDATE RETURNING vector, not unrounded provider JSON |
| Time | database-generated recorded_at; receipt visible only after the transaction commits |

Storage must be append-only and conflict-rejecting, with target/run lookup
indexes. Enforce matching run/job/input/target/source at insertion; if terminal
success is database-enforced, use deferred checks so receipt and job/run can
finish together. Historical receipts must remain valid history when heads
change; eligibility against current heads belongs to readback, not permanent
historical referential constraints. Do not upsert a changed receipt.

The adapter must acquire existing graph then index-scope/job/head locks, check
unexpired lease against database time, and recompute semanticInput under locks.
Validate job kind, target, Snapshot, run token, current input and new-capture
opt-in. Atomically update/read back vector, insert receipt and complete run/job;
lease loss or any insert/output failure rolls everything back. No browser
request may supply a trusted leaseValid/sourceEligible flag.

Readback uses one consistent read-only transaction and actual current source,
heads, successful job/run and projection values. A legacy writer changing the
model/vector disables the additional route. Identical bytes establish output
equivalence, not semantic truth or usefulness. Person vectors cannot inherit
Artifact receipts. A current vector hash combined with an old job is never
retroactively issued as an output receipt.

Pin a new **index** contract/fingerprint version to explicitly selected fresh
captures using server-owned capture metadata. Keep old fingerprints and Concept
enrichment unchanged. Do not globally bump capture-semantic-v1 or sweep old
captures into a new index version. A specifically approved fresh provider run
must supply the first actual receipt.

Before migration review: prepare Drizzle schema/snapshot/journal, immutable
receipt and reference guards, complete export manifest/version handling,
readiness checks and dedicated SQL transaction/concurrency validation. No
migration number is reserved or executable migration registered in this slice.

## Validation

| Check | Result |
| --- | --- |
| New receipt tests | 21 passed: canonicalization, invalid/missing binding, changed inputs/notes/heads/runs/output, simulated rollback and replay |
| Frozen real audit metadata | All 19 associated receipts rejected as output proofs; fixture unchanged |
| Full synthetic regression | 548 passed including the 21 new tests |
| Application TypeScript | Passed, incremental writes disabled |
| Neon float32 format | 19 read-only SQL assertions across six synthetic vectors including rounding, signed zero, float32 range and 768 dimensions |

The SQL check used DIRECT_URL without printing credentials and performed only
synthetic constant SELECTs in a checked read-only transaction. No application
tables were read, no writes/provider calls/source export occurred. It does not
validate proposed table constraints, SQL atomicity, lease contention or a live
provider. No worker activation, deployment or new application build is claimed.

Reproduce:

    node --test scripts/phase3/index-receipt.test.mjs
    npx tsc --noEmit --incremental false
    node scripts/retrieval/validate-index-vector-format.mjs

The format checker defaults to prepared/no connection; explicit --live runs
read-only SQL. Full regression uses all scripts/**/*.test.mjs. Private TAP
evidence is in the ignored calibration cache.

## Qualification decision

**Do not activate the additional route.** Current real-corpus output bindings
remain zero. Strict qualification is baseline-equivalent: 51/61 known-positive
appearances, 11 irrelevant, zero unrated. Ray remains missing from live sketch
retrieval; its rank-5 recovery is only an optimistic experiment.

Optimistic 52/61 positives, 11 irrelevant and one unrated admission are
feasibility evidence, not verified recovery or general precision. Independent
near-miss controls remain insufficient. Provenance does not establish relevance,
and this proposal does not fix baseline incidental lexical false positives.
No global .60 gate, length penalty, profile ban or item-specific rule replaces it.

Next gate: concrete storage/adapter and SQL validation, separately authorized
permanent migration if needed, and one explicitly approved fresh capture/provider
run. Then compare strict qualification with real receipts, obtain exact-context
grades for new admissions and add independent near misses before reconsidering
activation. Completed baseline grading stays complete. Historical backfill stays
paused; no older source is replayed or exported.
