# LinkedIn post identity correction

Completed 2026-10-21. Scope: new-save source identity only. Implementation,
automated validation and **both affected sources' live acceptance PASS**.
Ordinary D.1 captures remain paused. No historical reconciliation,
provider/Concept/ranking change, source-text cleanup, migration or deployment.

## Evidence before implementation

Both affected captures were re-read through DIRECT_URL in read-only
transactions: P2 (Guido Rosso vehicle cluster) and L2-1 (Vedant Singhal /
Rune Labs, Obeny AI). Both original short links redirected to LinkedIn
`/posts/...-ugcPost-N-suffix/` URLs. Tracking wrappers were present in saved
URLs: utm_source, utm_medium and rcm. Redirects themselves succeeded.

Stored captured cards have no activity/update URN, canonical link,
data-urn/entity identifier or stable feed permalink. Each has one encoded
replaceableCommentTools identifier. The recorded extension URN is null.
The identifiers decode to an envelope starting 0x12, length 0x0b, field
0x08; the old extractor only recognized a 0x0a activity envelope.

Public LinkedIn page metadata was fetched separately for diagnosis. The
encoded field-2 values agree with each page's ugcPost URN and original URL:

| Source | Verified ugcPost number | Public canonical activity number |
| --- | --- | --- |
| P2 | 7514732821760913408 | 7514732822574817280 |
| L2-1 | 7515039145338171392 | 7515305302649663488 |

The numbers differ across namespaces. These metadata observations do not
create stored aliases or authorship. Public pages contain additional posts;
no scan-first URN extraction from a whole page is introduced. Raw live DOM
before serialization was unavailable, so the audit makes no claim that
serialization preserved every original identifier.

The server previously received null URN plus an unsupported /posts/ URL.
It generated artifact_snapshot_v1 keyed by the new Snapshot UUID. A second
Save necessarily changes that key. Registration persisted the supplied plan
correctly; it did not drop an incoming stable key. The two stored records
are duplicate-risk fragments, not evidence of an actual repeated Save of
either source.

## Implemented precedence and fallback

1. Retain a supported supplied post URN and the existing feed/update URN
   behavior, subject to conflict checks against captured card evidence.
2. Support explicit activity/ugcPost/share permalink paths, including
   /posts/ namespace-number forms. The new /posts/ fallback requires an
   agreeing selected-card witness; location.href alone is insufficient.
3. Use a verified selected-card comment-tools envelope when supplied URN
   and a reliable URL identity are absent. Field 1 means activity; field 2
   means ugcPost. The browser and server share the exact decoder. A card
   permalink is another supported witness. Only one unambiguous captured
   post card and a single consistent identifier are accepted for this
   fallback. Known namespace-bearing identifiers must agree.
4. Without supported stable identity, or on conflict, **fail closed for
   Artifact registration**. Keep the Snapshot, Encounter and owner reason,
   record unresolved source resolution, and register no source identity.
   New social posts never get a request/Snapshot UUID Artifact fallback.
   This does not change the existing profile or generic-web path.

The verified decoder requires the complete envelope length, allowed field
tag, positive minimally encoded signed-64-bit value and no trailing data.
It does not generalize to unknown protobuf shapes. All supported post URNs
continue to use artifact_post_urn_sha256_v1 and the existing migration-key
formula. Thus old stable URN-based identities retain their keys; no global
source version bump forces fragmentation. Concept semantic versions and
normalized source text are unchanged.

New permalink parsing strips only known wrappers when using that fallback:
utm_source, utm_medium, utm_campaign, utm_content, utm_term, rcm, trk,
trackingId. Unknown query names or fragments are not collapsed by it.
An independently established card URN can still identify its own post,
irrespective of an unusable surrounding page URL. Existing feed/update URN
handling remains compatible. Host, scheme, credentials, port, ID shape and
path are bounded for the new permalink parser.

Supported same-identity URL variants are namespace-preserving (for example,
/posts/...ugcPost-N... and /feed/update/urn:li:ugcPost:N/). Activity-N and
ugcPost-M are not treated as equivalent, even when a live page canonically
links them. Such disagreements stay unresolved; no cross-namespace alias
registry or network lookup is added. P1's nested-repost conflict remains
unresolved, deliberately outside this correction.

## Validation

- All 449 synthetic tests passed, including 13 new identity regressions.
- Application and extension TypeScript checks passed.
- 18 Neon dev integration assertions passed in an always-rolled-back
  transaction. Two distinct Saves reuse one Artifact/identity while creating
  separate Snapshots, Encounters and exact User reasons; request replay
  adds no extra work. An unidentified post preserves captured evidence with
  null Artifact. Fixture requests/Snapshots were absent after rollback.
- Read-only projection of each affected real card through the changed
  browser/server code resolves to its independently verified ugcPost URN.
  Stored originals still report snapshot_only and were not rewritten.
- Production build/extension packaging passed. Rebuilt local runtime returns
  trusted HTTPS 200, retains activation time 2026-10-19T16:55:41.321Z and
  the existing four exact hosts; worker is idle with historical_queue false.
- Before owner live Saves: 15 total receipts (five D.1), no new receipts
  from diagnostics. Checksums of all 41 public tables found 40 unchanged,
  including source, identity, observations, jobs and runs. The existing
  enqueue sweep refreshes processing_head.updated_at even for identical
  completed inputs; this table's checksum changed during runtime startup.
  All 31 heads still match succeeded jobs. No unrelated enqueue behavior
  was patched. Do not claim all database bytes remained unchanged while
  the existing worker is running.

The rollback fixture's source IDs/notes are synthetic test data, never
committed owner captures; providers were disabled. It does not substitute
for the requested owner-operated live duplicate test.

## Final live acceptance: PASS

2026-10-21 closure: P2 (instrument-cluster post) was intentionally saved
once without a note. The receipt records urn:li:ugcPost:7514732821760913408
with post_urn basis and created resolution, matching its pre-live prospective
identity. It registers one artifact_post_urn_sha256_v1 identity with canonical
URL https://www.linkedin.com/feed/update/urn:li:ugcPost:7514732821760913408/.
Its Artifact differs from L2-1, as expected for independent posts. No User
reason was created. Parse, index and enrich each succeeded on attempt one
with one run, current heads match, and a 768-dimensional embedding exists.
This confirms generalization to the second originally affected source;
an actual same-source duplicate was tested on L2-1, not repeated on P2.

Comparing both original capture graphs with their pre-fix inspection JSON
shows exact equality: original Snapshot associations, notes, Concepts,
relationships, jobs and runs remain unchanged. Historical job/run checksums
also match the pre-live checkpoint after excluding the three new acceptance
captures. Exact second-source evidence is retained in ignored
identity-live-second-source.json; the pair is in identity-live-duplicate.json.

Final acceptance totals: three authorized live Saves across two real sources,
two new stable Artifacts, three distinct Snapshots and Encounters, two User
reasons (note 1 and note 2; third capture intentionally has none), seven
successful jobs/runs with no retries, and zero historical merges. There are
18 total server receipts: ten earlier D, five ordinary D.1, three bounded
identity acceptance Saves. The ordinary calibration sample remains five
independent sources. No remaining seven-source batch was resumed.

Each affected source now has an earlier snapshot-keyed Artifact and a new
stable-URN Artifact. This is verified residual fragmentation, deliberately
unreconciled. A separately reviewed reconciliation plan is reasonable; an
automatic merge is not authorized or required to validate this correction.
No cross-namespace activity/ugcPost aliasing is implied by these results.

**STOP: the requested identity correction and live validation are complete.**
No ordinary calibration, backfill, historical repair or deployment follows.

### First-source pair evidence and earlier startup incident

2026-10-21 verified result: the two existing queued requests delivered
automatically after the controlled runtime resumed. They retain distinct
request IDs and exact User notes **note 1** and **note 2**. No extra Save
was needed. First delivery created a stable source; second matched it.

| Check | Observed result |
| --- | --- |
| Artifact / source identity | Same Artifact; one artifact_post_urn_sha256_v1 identity for urn:li:ugcPost:7515039145338171392 |
| Snapshots | Two distinct immutable Snapshot IDs and content hashes |
| Encounters | Two distinct captured Encounters, each linked to the shared source Artifact |
| User observations | Separate observation IDs and Encounter subjects; exact notes preserved |
| Processing | Two parse jobs; only newest received capture got index/enrich jobs. Four jobs and four runs total, all succeeded on attempt one |
| Current heads | Artifact index/enrich heads match the newest capture's successful jobs |
| Embedding | 768-dimensional Gemini embedding present |
| Earlier job history | All pre-live processing_job and processing_run checksums unchanged when excluding the new pair |
| Authorship / Person mutation | No new Artifact relationships |

The pair was delivered 1.51 seconds apart, so latest-capture scheduling
correctly omitted semantic work for the earlier Snapshot. This is observed
current-head behavior, not a claim that every duplicate can only ever cause
four jobs. No semantic processing explosion or old-job replay occurred.
Private exact receipts, graph IDs, fingerprint/head comparisons and history
checks are in identity-live-duplicate.json. Total receipts are now 17:
five independent ordinary D.1 sources plus two bounded acceptance Saves
and the ten pre-D.1 receipts. Do not count this duplicate pair as two new
independent sources for recurrence.

The earlier L2-1 snapshot-keyed Artifact remains separate from the new
stable Artifact. This is intentional historical fragmentation left for a
separate reviewed reconciliation; no record was merged or rebound. P2
still awaits its one authorized live Save through the changed path.

The following startup incident records the initial check, before the two
queued requests delivered; it is not the current receipt status.

2026-10-21 follow-up: owner reported two Saves, described as note 1 and
note 2. Read-only Neon inspection found no new server receipts after the
local-ready checkpoint; total remains 15. The local HTTPS launcher had
stopped between sessions. Restarted the same bounded launcher in a hidden
background process, preserving activation time, target and four exact hosts.
Trusted HTTPS now returns 200 and the worker is idle with 15 snapshots.
This is delivery/setup friction, not a failed deduplication assertion:
neither request has yet reached the server. Existing originals remain
snapshot-only. Ask the owner to retry existing queued requests, without
issuing new Saves or clearing storage. Live identity acceptance remains
pending receipt delivery; do not count these reports as verified captures.

After the local build/runtime is verified, reload the existing dev extension
in place (do not remove/reinstall or clear queued storage). Intentionally
Save L2-1 twice on the intended card, with two different genuine owner
notes. Inspect both receipts and their processing before advancing.
Then intentionally Save P2 once to confirm the second real source. These
are bounded acceptance captures authorized by this task, not resumption of
the seven remaining D.1 selections. Never reuse existing source HTML as a
fabricated new owner gesture.

Verify same Artifact and identical identity for the L2-1 pair; distinct
Snapshots, Encounters and User reasons; fresh request identities; bounded
new jobs/current heads and unchanged old-job history. Confirm P2 resolves
to a distinct stable ugcPost source. The L2-1 pair is now verified above;
P2 was subsequently verified at closure above. Do not repeat the L2-1 pair
or request further captures under this completed acceptance task.

## Existing records and reconciliation

The two earlier snapshot-keyed Artifacts remain separate from any future
stable-URN Artifact; this code does not merge or rebind them. There was one
stored capture per affected source at diagnosis, not two proven duplicate
rows for the same post. Fragmentation can occur once new stable-key Saves
exist, and must be checked after live acceptance.

Evidence is strong enough to **plan** a separate owner-reviewed reconciliation
for these exact sources: captured encoded IDs agree with recorded URL IDs
and public ugcPost metadata. Execution is not yet declared safe: it must
check active aliases/reviews, observations, graph/Encounter links, processing
heads and immutable provenance, and define the survivor and history rules.
Historical notes and earlier reason provenance must survive. It is neither
necessary nor authorized to reconcile them to validate new-save behavior.
No broad historical rewrite or merge is performed.

## Files in this correction

- lib/capture/linkedin-post-id.ts: bounded shared decoder/permalink parser.
- lib/capture/post-card-identity.ts: read-only card identity witnesses.
- extension/lib/urn.ts: use verified shared decoder for comment-tools IDs.
- lib/capture/source-plan.ts: guarded stable identity and unresolved fallback.
- lib/capture/postgres-source.ts: unresolved plans do not register Artifacts.
- scripts/phase2/linkedin-post-identity.test.mjs: identity regressions.
- scripts/phase2/source-resolution.test.mjs: update fail-closed expectation.
- scripts/capture/validate-post-identity.mjs: rollback SQL validation.
- Calibration/status documentation: task state and acceptance evidence.

Earlier Milestone D implementation changes already in the working tree are
not attributed to this correction. Build products and diagnostic evidence
remain in existing ignored/private local locations.
