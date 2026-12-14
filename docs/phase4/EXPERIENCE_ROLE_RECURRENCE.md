# Experience role extraction recurrence check

2026-10-30. Owner selected https://www.linkedin.com/in/edoardolunardi/ as the
second profile. No new usefulness context or rating was supplied. His earlier
IRRELEVANT rating remains scoped to the deep-tech product-management question.

## Evidence and limits

One existing saved profile was found: Snapshot
`3962ccd4-8e16-4ae6-b9b3-46fc47179d72`, captured 2026-09-29, parser linkedin@1.
It has no V2 capture receipt and no recorded content hash. It contains the
supported Primary content root and one Experience section. The current
normalizer/extractor were run locally in memory against those stored bytes.
The supplied Person ID/fingerprint in this dry run are diagnostic arguments,
not a verified identity assertion or persisted derivation. No provider calls,
database writes, historical queue processing, reindexing or backfill occurred.

This is an independent real source for a structural recurrence check. It is
not a fresh V2 acceptance Save or proof of historical hash verification. It
does not increase the real new-save calibration count.

| Captured Experience title | Company-linked title | Unique exact normalized quote | Current result |
| --- | --- | --- | --- |
| Jury Member (design + dev) | yes | yes, 14921–14947 | rejected by company-link guard |
| Creative Web Engineer | no | no | rejected by quote-ambiguity check |
| Senior Frontend Developer | yes | yes, 15168–15193 | rejected by company-link guard |
| Frontend Developer, BitBoss row | yes | no | link guard rejects; quote ambiguity also remains |
| Frontend Developer, Hello Tomorrow row | yes | no | same |

Actual current extractor output is zero fields, with one recorded ambiguous
role quote. The link-guard rejections do not generate omission diagnostics.
These source titles are quoted captured text, not independently verified
current career claims. Company labels identify DOM rows here; no factual
title-employer assertions were created.

## Classification

- **CONFIRMED RECURRING — IMPORTANT:** company-linked title wrapper suppression.
  Reproduced on two independent people: Kat's captured GitHub title and Edoardo's
  explicit Experience titles. In Edoardo's Jury Member and Senior Frontend
  Developer rows, unique normalized quotes exist; the closest-company-link
  guard alone prevents extracting those title fields. Frequency is two of two
  deliberately selected inspected profiles, not an unbiased corpus estimate.
- **ISOLATED — IMPORTANT:** grouped-role omission observed on Kat only. Edoardo's
  inspected Experience rows contain no nested lists. This check does not confirm
  or disconfirm behavior on another grouped profile.
- **ISOLATED:** repeated/non-unique title quote in Edoardo's local replay. This
  is a necessary fail-closed boundary until row-to-representation attribution
  exists, not a reason to take the first matching occurrence. No evidence of a
  false quote or corrupted provenance was observed.

## Smallest justified correction

Correct only explicit single-role Experience title selection in
`lib/retrieval/fields.ts`: recognize a title within a company-linked row wrapper
using the row's structure, rather than excluding it solely because an ancestor
is a company link. Preserve rejection when the element could be the organization
label, group heading, logo or unrelated content. Do not remove the guard without
replacement structural checks.

Keep exact unique normalized-quote requirements, hidden-content exclusion,
identity proof, derivation checks and immutable source representations intact.
Repeated titles remain omitted. Do not introduce organization associations,
employment dates, current-role facts, semantic title guesses or rank changes.

Validate with single-role linked-wrapper recovery plus grouped headings,
company-label-only rows, duplicate titles, media/recommendations, hidden content
and missing quote rejection. Run local real-source replay against both selected
profiles without persisting historical outputs. Live acceptance then uses a
fresh authorized capture or an explicitly authorized reparse of the new Kat
Snapshot only; do not replay Edoardo's old processing jobs.

This correction now meets the owner's independent recurrence rule and is
justified before more broad calibration. Grouped-role support and row-specific
duplicate quote mapping remain separate work. Fixing this wrapper alone does
not recover Kat's grouped Google DeepMind roles or guarantee the contextual
query will return her. Her unique GitHub title can improve evidence, but neither
employment attribution nor retrieval success should be assumed in advance.

No application patch has been made in this check. Private evidence is in the
ignored `edoardo-experience-local.json` report. See
[Kat's confirmed acceptance](PEOPLE_CONTEXT_EVIDENCE_DIAGNOSIS.md).
