# Selected-image preservation: prepared rollback-only validation

Promotion to migration `0019_snapshot_media`, 2026-12-15:
after **83 rollback-only Neon SQL checks passed** (`8` two-connection concurrency checks:
4 capture-enrollment lock/rollback handoff checks + 4 bidirectional `(1790703955, 1)` ->
`(1790703955, 3)` media lock-order checks; `rollbackOnly: true`, `permanentChanges: false`,
`providerCalls: false`, matching 19-migration / 42-table preflight), the owner authorized
Gate 2 promotion. The exact verified 4-table / 3-function / 12-trigger DDL is now promoted to
[0019_snapshot_media.sql](../../db/migrations/0019_snapshot_media.sql) (19 `--> statement-breakpoint`
statements) and registered in [db/migrations/meta/_journal.json](../../db/migrations/meta/_journal.json).
`scripts/database/validate-media.mjs --rollback-sql` now executes the promoted migration statements
when `0019` is pending (19-entry ledger) and validates the installed tables when `0019` is applied
(20-entry ledger / 46 public tables), rolling back all synthetic fixtures in both modes.
`scripts/database/validate-export.ts` now accepts the complete 46-table v5 export catalog alongside
38/41/42-table schemas. Live media routes, CDN host permissions, and capture enrollment stay off.

Latest execution, 2026-11-12: **79 rollback-only checks pass**, reusing the existing
approval and unchanged draft. [Enrollment results](../phase4/VISUAL_CONTEXT_ENROLLMENT.md)
add 12 sequential real-adapter checks and four real-connection lock/rollback checks.
Before/after baseline matched; no permanent migration, real source or provider call.

Latest expanded execution, 2026-11-09: **63 checks passed** under the same existing
rollback-only approval. [Boundary results](../phase4/VISUAL_CONTEXT_DECODER_INSPECTION.md)
include incomplete commits, maximum payload, owner download, capacity/erasure and
image-11 rejection. Temporary DDL/fixtures rolled back; draft digest unchanged.

2026-11-09. **Executed with user approval: 32 rollback-only checks passed on Neon
dev.** [Results and tested draft digest](../phase4/VISUAL_CONTEXT_SQL_RESULTS.md).
Temporary schema/fixtures rolled back; no permanent migration applied. Review
[implementation](../phase4/VISUAL_CONTEXT_STORE_EXPORT.md).

Draft: [snapshot_media_v1.sql](drafts/snapshot_media_v1.sql). It is deliberately
outside `db/migrations`, its journal and the Drizzle schema barrel. Ordinary
`db:migrate` cannot apply it. Existing migrations through 0018 and their ledger
entries are unchanged by this implementation slice. No new migration number is
allocated until validation/review permits promotion.

The draft creates four tables, three functions and twelve triggers:

- Intent: unique capture request, immutable parent/content/descriptor digests.
- State: fixed upload deadline, generation fence, terminal lifecycle, private
  selection retained until cancellation/erasure.
- Receipt: one immutable body and actual byte digest/length per intent; exact
  parent bindings, supported MIME/dimension/metadata bounds.
- Payload: exact original bytea; hash/length guard; no replacement; deletion
  requires explicit erased state. Ten-image/20 MB live-byte trial budget.

Statement triggers acquire graph then media-budget locks before row locks.
Deferred consistency checks reject incomplete receipts/payloads and terminal
revival. Existing 0011 guards already make original capture requests/Snapshot
bytes immutable; the draft does not replace those guards. HTML decompression,
exact DOM selection, native image decoding and receipt canonicalization remain
application checks, not claimed PostgreSQL pixel/DOM verification.

## Reviewable command and scope

Default (already checked locally; no environment/database access):

```powershell
node scripts/database/validate-media.mjs
```

Explicit approval for this temporary DDL/synthetic scope was granted and used:

```powershell
node scripts/database/validate-media.mjs --rollback-sql
```

That mode uses `DIRECT_URL` without printing credentials. It verifies the exact
19-entry existing migration prefix and requires media tables to be absent. Inside
one transaction it installs the draft, makes a synthetic LinkedIn-shaped parent
and enrollment, and exercises the real supplied-connection media adapter through
savepoints. Decoder output is a labelled synthetic stub; no genuine source, media
CDN, provider, query embedding or historical processing is contacted.

Prepared checks cover registration/replay conflicts, unenrolled rejection, atomic
failure after staging bytes, successful byte/receipt replay, immutable intents/
receipts/payloads, illegal lifecycle changes, parent immutability, withdrawal,
erasure and prevention of late upload/re-registration/replacement revival.
The real export catalog/row reader also builds a complete v5 notebook document
inside the rollback transaction. It reads existing notebook rows in memory but
does not print, write a file or export that content to an external service.

The harness forces deferred constraints, then deliberately raises a rollback
sentinel. It compares the migration ledger, public table/function inventories and
selected parent/processing row counts before/after rollback. Both successful and
failed validation take the rollback path. Counts are diagnostic scope checks,
not a claim of full forensic equality of every historical cell.

The tested SQL syntax, actual guards and real-adapter cases now pass. This is
separate evidence from injected-store unit tests. Multi-connection deadlock/
contention stress, additional SQL boundary coverage and decoder resource isolation
remain release checks; this one-connection rollback harness does not certify them.

Approval for this rollback command would not authorize permanent application,
export-file generation from the live notebook, media enrollment of a real Save,
browser permissions, image download, provider use, ranking changes or backfill.
Permanent schema application would require a later concrete reviewed migration
and separate authorization. Backup restoration remains deferred.
