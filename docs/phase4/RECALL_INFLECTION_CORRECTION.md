# Bounded topical Recall inflection correction

2026-10-22. Recurring IMPORTANT Recall issue corrected in the pure evidence
matcher. No database/schema change, historical processing or ranking adjustment.

## Evidence and correction

Two independent captures failed natural Recall despite having exact captured
source evidence: L2-3 says reimplement while Q14 asks reimplemented; Ray Gunn
says designs while Q18 asks design. Holding candidates and all other requested
words fixed, changing that single word recovered each source before this fix.

Recall now accepts limited regular forms for topical words. Exact Unicode
matching remains case-insensitive. Additional forms apply only to lowercase
ASCII tokens: final -s with a base of at least four letters (excluding ss/us/is
endings), and final -ed with a base of at least six letters. Forms are tagged
so an exact-only capitalized token cannot borrow another token's suffix form.
Matching is symmetric; suffixes are not removed recursively.

This intentionally does not implement full English lemmatization. Short words,
capitalized tokens, irregular forms, silent-e changes, doubled consonants,
non-ASCII inflections, synonyms and prefix expansion are unsupported. For
example, lowercase design/designs and reimplement/reimplemented match; Design/
designs, create/created and car/cars remain conservative misses. This keeps the
scope bounded; additional forms need separate evidence and regression review.
Lowercase regular forms are lexical matching, not a claim of semantic identity.

Every requested topical word still requires evidence belonging to the same
object. Relationship-only evidence cannot supply topics. Factual constraints,
relationship identifiers, reviewed Concept identities, date intervals and
uncertainty qualification remain exact. Source text, representation hashes,
quote offsets, evidence IDs, truth layers and cited observations are preserved.
No planner prompt, source normalizer, stored Concept or embedding changes.
Resurface scoring/diversity and Reflect patterns are unchanged.

Implementation: lib/retrieval/recall-words.ts and the Recall branch of
lib/retrieval/evidence.ts. Regression tests:
scripts/phase2/recall-inflection.test.mjs.

## Validation

- 493 tests pass (15 added for inflections, negative cases, exact-only names,
  same-object evidence, factual/date constraints and unchanged Resurface).
- Application and extension type checks pass.
- Read-only Neon dev regression uses ten recorded Recall plans and compares
  the prior matcher with the new matcher over the same real candidates.
  Both known sources are recovered; no previous matches are lost. The three
  changed plans are Figma/Blender and two recorded Ray Gunn plan variants.
  The older Ray Gunn plan has no object-kind restriction and consequently can
  also return its Encounters; the artifact-scoped plan returns the one Artifact.
- Same-input Resurface result comparison against the previous matcher is equal.
  This comparison uses fixed candidates, not a new owner usefulness judgment.
- Database checkpoint: 26 receipts, 74 jobs, 41 public-table checksums recorded.
  No providers called during this read-only regression; no old source text sent
  externally. Details retained in ignored recall-real-regression.json cache.

- Production application/extension build passes. Updated controlled local HTTPS
  runtime restarted with the same host allowlist and activation; health is 200.
- Natural-query acceptance through the configured planner and read-only reader
  passes for both original questions. Figma returns its Artifact. Ray Gunn's
  planner omitted objectKinds in this run, so its Artifact and two Encounters
  appear; they are three distinct objects, not three Artifacts. The recorded
  artifact-scoped Ray Gunn plan separately returns exactly one Artifact. No
  planner change or result-kind suppression was added to this correction.
- Post-restart checksums for all 41 public tables match the pre-build checkpoint;
  receipts remain 26 and jobs 74. No database write was needed for acceptance.
  A running capture worker can subsequently update its processing heads during
  normal polling; this does not imply historical reprocessing.

No fresh Save is required to check Recall because this change reads existing
evidence. Browser query/answer rendering was not manually exercised; checks use
the planner/retrieval path with answer synthesis omitted and HTTPS health.

## Remaining work

Ray Gunn's owner-confirmed EXPECTED BUT MISSING contextual Resurface result
remains open. Fixing lexical Recall does not establish a ranking correction.
Profile relevance mismatch, historical fragment reconciliation, portfolio
boundary recurrence and wider D.1 coverage remain separate. Ordinary collection
and historical backfill remain stopped; D.1 is not complete.
