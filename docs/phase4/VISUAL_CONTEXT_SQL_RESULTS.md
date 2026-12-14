# Media preservation: rollback-only SQL results

Subsequent expanded run, 2026-11-09: **63 checks passed**, with the same draft hash
and rollback-only scope. [Latest boundary results](VISUAL_CONTEXT_DECODER_INSPECTION.md).
The 32-check run below remains earlier evidence; no permanent schema was applied.

2026-11-09. **32 checks passed on configured Neon dev through DIRECT_URL.**
User explicitly approved temporary schema/fixtures with rollback only. No permanent
migration application, actual media Save, provider call or ranking change.

```text
status: passed
checks: 32
rollbackOnly: true
permanentChanges: false
providerCalls: false
```

Command: `node scripts/database/validate-media.mjs --rollback-sql`.
Tested [draft](../database/drafts/snapshot_media_v1.sql) SHA-256:
`dceb7766dd6e92a8de261572fcf99390358a63f26f7694ebd2b21bfb71bcc119`.
The draft remains outside `db/migrations` and its journal.

## Findings and verification

Initial execution exposed PostgreSQL syntax error 42601 in the lifecycle guard's
CASE expression. Parenthesizing that expression fixed it. The harness now reports
safe stage/draft-line metadata without SQL payloads or driver messages. Failed
attempts also passed the before/after rollback comparison before reporting errors.

The successful run installed the four tables/guards temporarily, created one
synthetic LinkedIn-shaped parent and enrollment, and exercised the actual injected
PostgreSQL adapter through savepoints. Checks covered:

- Unenrolled rejection, exact replay, second-intent/changed-binding conflicts.
- Commit failure after staging bytes leaving no payload; successful receipt and
  exact replay; forced deferred consistency checks.
- Immutable intent, receipt and original bytes; forbidden direct deletion,
  lifecycle reversal, generation-only changes and private-selection replacement.
- Original Snapshot immutability through the existing 0011 guard.
- Withdrawal fencing late upload; complete v5 catalog and notebook export from
  real catalog/row readers, retained only in memory without logging or a file.
- Erasure removing the payload, then rejecting late upload, re-registration,
  replacement intent and raw SQL payload revival.
- Post-rollback equality of the migration ledger, public table/function inventories
  and selected capture/graph/processing row counts.

The existing 19-entry migration prefix was hash-checked. After rollback, migration
0018 remains latest and the four draft media tables/functions are not installed.
The temporary export catalog had 46 tables; the baseline remains 42. Inventory and
count comparisons are diagnostic checks, not a forensic comparison of every cell.
All changes made inside the validation transaction were rolled back.

Decoder output here was a labelled synthetic stub. This certifies the tested SQL
adapter/guard outcomes, not actual image decoding, source authenticity or relevance.
No raw source, vector, connection string, password or capture credential was printed.

After the fix, `npm run typecheck` and all 16 implementation tests passed. The
earlier 578-test scoped suite and production build remain prior evidence; they were
not rerun because production application behavior did not change in this correction.

## Remaining gates

**Live media remains NO-GO.** This single-connection rollback run does not establish
multi-connection contention/deadlock behavior, every capacity/deadline/container
edge case, deployment capacity, native decoder CPU/memory isolation, owner original-
byte inspection, or installed-extension trusted selection/crash recovery.
Restore/import and complete file generation from Neon remain untested.

Next: complete the missing local decoder/resource and owner-inspection work plus
remaining SQL boundary coverage before migration promotion/live rollout. Existing
approval covers rollback-only media SQL testing; do not request it again for the
same scope. It does not authorize permanent DDL, real Save enrollment, CDN access,
provider use, ranking changes or historical backfill.
