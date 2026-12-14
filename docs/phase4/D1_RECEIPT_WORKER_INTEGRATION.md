# D.1 scoped receipt worker integration

Acceptance preparation update, 2026-11-07: [one fresh Ray Gunn run approved](D1_RAY_RECEIPT_ACCEPTANCE.md),
not yet performed. Enrollment now also requires its unverified client Save time
inside the window, preventing normally dated old outbox entries from consuming
the slot. All 562 tests pass. Expired localhost trust is being prepared separately;
no provider or runtime started, and no Save is requested yet.

2026-11-07. **Implemented locally, inactive by default.** Migration 0018 is
already installed. No configuration, real capture/provider run, deployment or
ranking change occurred in this slice. Qualification activation remains NO-GO.

## Fresh capture eligibility

The server-side capture endpoint reads four optional private controls:

| Setting | Purpose |
| --- | --- |
| CAPTURE_INDEX_RECEIPT_ENABLED | Exact true enables the bounded eligibility policy; defaults off |
| CAPTURE_INDEX_RECEIPT_SOURCE_URL | One exact canonical HTTPS source URL, without credentials or fragment |
| CAPTURE_INDEX_RECEIPT_FROM | Inclusive server-received start instant |
| CAPTURE_INDEX_RECEIPT_UNTIL | Exclusive end, later than start and at most 30 minutes afterward |

The controls are **not configured by this change**. A private boolean-only
check confirms the local switch is off. The ordinary Capture V2 host/activation
guards continue to apply. No browser or extension field sets receipt eligibility.

Within the original Save transaction, only a resolved Artifact with a matching
canonical source URL, server receipt time and client Save time may receive semanticIndexContract
and semanticIndexEnrollment in Encounter source_context. A graph lock serializes
window consumption. At most one new Save consumes a window; transport replay
returns the original receipt without consuming another slot. A second intentional
Save follows ordinary capture processing. Unknown sources and unmarked old
Encounters are not retroactively opted in. No additional schema is needed.

The enrollment ID hashes contract, canonical URL and numeric start/end instants;
equivalent timezone spellings cannot bypass the one-save limit. Metadata remains
on the approved capture after the enrollment window closes so its finite scoped
processing can finish. The expiry controls new enrollment, not historical claims.

## Scheduling and worker behavior

Only an opted-in Snapshot's index job uses capture-index-receipt-v1:index.
Unmarked captures keep their original index fingerprint; Concept enrichment
keeps capture-semantic-v1:enrich. Unknown nonempty contract versions fail closed.
The two contracts cannot silently switch each other's current index head.

One semantic dispatcher retains the existing claim queue, retry semantics,
lease renewal and per-batch job/time budget. Marked index jobs use the receipt
processor and atomic PostgreSQL receipt store; all enrichment and unmarked
index jobs use the existing worker. Unsupported result/kind combinations reject.

Before calling Gemini, the processor requires current same-object semantic
input, opt-in, exact source/notes/provider-input binding and a renewed lease.
It embeds the existing bounded document text and owner-note format with
RETRIEVAL_DOCUMENT. Invalid vectors and lease loss produce no successful result.
Completion recomputes the current binding under locks and atomically persists
the actual float32 vector, receipt and successful job/run. Mid-call source/input
changes cannot commit a stale receipt. Concept processing is not repurposed as
receipt evidence and semantic relevance never creates graph facts.

## Finite first-acceptance command

    node scripts/processing/receipt-acceptance.mjs

Default invocation is prepared/no DB or provider access. Only after approval
for a specific newly saved capture:

    node scripts/processing/receipt-acceptance.mjs --process-approved --request-id <capture-request-UUID>

The explicit UUID is mandatory. The selected capture must be inside ordinary
Capture V2 source/activation scope and have the receipt contract plus enrollment
marker. Invalid, missing or unmarked requests fail instead of falling back to
a broad sweep. The command processes only that Snapshot with a finite budget,
then reports diagnostic readback. Unverified output yields a nonzero exit code.
It never starts watch mode. No plaintext source or credential is logged.

Do **not** start the general worker/watch launcher to perform the first receipt
acceptance: its existing activation window can include other pending captures.
The request-scoped command is the acceptance path. This is a trusted operator
boundary, not a newly exposed HTTP processing endpoint.

## Validation

- 561 synthetic tests pass, including 11 policy/processor/operator tests.
- Application TypeScript passes with incremental writes disabled.
- Production app build and extension packaging pass. The first sandboxed build
  could not fetch the existing Google Fonts; a network-enabled retry passed.
- 75 approved rollback-only Neon SQL assertions pass against installed 0018.
  They include the original receipt checks plus actual capture-policy enrollment,
  request replay, parse/schedule/dispatch/store integration, exact-request scope,
  shared semantic batch limit, repeat-cycle idempotency, unchanged enrich input,
  one-window consumption and retained-but-ineligible superseded receipt history.
- SQL uses only synthetic source text and injected provider doubles. No external
  provider is called. DDL/ledger presence and ten checked row counts match after
  rollback; no real output-bound receipt has been created.

The integration check proves transactional behavior in the rollback fixture,
not committed two-connection contention, real provider quality, browser TLS
availability or production rollout. No new migration or historical backfill.

## Next acceptance boundary

Use one genuine fresh Save only after source/provider approval. A proposed
existing owner-valued case is Ray Gunn's image post at
https://www.linkedin.com/feed/update/urn:li:activity:7517767556456341505/ . This is
a proposal, not permission to export its old Snapshot or a request to Save now.

After approval, check app-only HTTPS runtime and certificate validity, prepare
the short exact-source window, and give the owner one Save instruction. Do not
start a broad worker. Obtain the new capture request UUID, run only the scoped
command and verify its real stored-vector receipt. Keep all older captures and
Concept/identity history untouched. Report receipt success separately from
Recall, Resurface usefulness and any conceptual/graph interpretation.

Only then repeat strict offline qualification with verified bindings, preserve
completed exact-context judgments, rate new admissions and gather independent
near misses. One successful receipt is not approval to change the semantic gate.
