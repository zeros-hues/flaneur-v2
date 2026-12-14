# Role row attribution: diagnosis and next implementation boundary

2026-10-31. Follows the completed company-linked single-role correction and
live Edoardo acceptance. This document proposes further work; it implements
no extraction, normalization, ranking or database change.

## Additional independent profile check

Karthikeyan Selvan was selected from the existing owner-rated control: SOMEWHAT
USEFUL for the deep-tech product-management context. Read-only inspection found
one saved profile at https://www.linkedin.com/in/karthikeyan-selvan09/, Snapshot
`75839cf1-edc7-40e4-ad2b-fb2dd5bb67a7`, captured 2026-09-30, linkedin@1.
It has no V2 receipt or recorded content hash. Current normalization/extraction
ran locally in memory using a diagnostic subject/fingerprint, not a persisted
identity proof or historical job. No provider calls or database writes occurred.

Five Experience rows are visible, all single-role rows with no nested list.
Grouped-role omission therefore remains **ISOLATED** to Kat among the three
people inspected. Absence of grouped rows is not a successful grouped-role
extraction test or evidence that Kat's omission is resolved.

The completed wrapper correction recovers Founding Designer and Product Designer
with exact unique source offsets in local replay. Designer, Young Jury and User
Experience Intern cannot satisfy unique-quote attribution and remain omitted.
These are source quotations, not independent employment verification. Owner
ratings were not changed, and no historical fields were persisted.

## Current classification

| Issue | Independent inspected sources | Classification | Decision |
| --- | --- | --- | --- |
| Whole-header company-link title suppression | Kat, Edoardo; corrected behavior also checked on Karthikeyan | CONFIRMED RECURRING; correction complete | Preserve existing fix and live acceptance |
| Missing grouped roles | Kat; no grouped rows on Edoardo/Karthikeyan | ISOLATED, IMPORTANT | Do not claim independent recurrence or expand grouping yet |
| Non-unique title quote prevents attribution | Kat, Edoardo, Karthikeyan | CONFIRMED RECURRING omission; safeguard working | Design exact row attribution before extending extraction |

Three profiles are a selected diagnostic sample, not an unbiased estimate of
corpus frequency. Quote ambiguity is a confirmed coverage limitation, not a
provenance corruption defect. Taking the first occurrence would create a new
trust risk. A role string appearing inside a longer title or featured/media
content must not become evidence for a different row.

## Narrow next design

Introduce a local, deterministic way to map an explicitly selected Experience
title element to its normalized representation offsets. Begin with the existing
single-role rows; grouped employer/title binding is a separate scope.

1. Preserve the existing normalized text byte for byte, including whitespace,
   hidden-content exclusions and Unicode codepoint semantics. Produce optional
   element-to-output spans alongside normalization rather than guessing offsets
   from repeated strings. Reconstructed text must exactly equal the selected
   representation before any mapping is trusted.
2. Bind a title only to its own explicit Experience row and visible title
   element. Require the entire emitted title span to belong to that element,
   not adjacent company, period, description, logo or featured-post content.
   If normalization makes ownership ambiguous, omit with an inspectable reason.
3. Retain the existing unique-quote path for already supported cases. Use mapped
   offsets only when verified element attribution supplies the missing identity
   of the occurrence. Do not add a first/last/nearest string-match fallback.
4. Verify the exact codepoint slice equals the normalized title. Keep identity,
   derivation-head, supersession and evidence-locator checks intact. Selecting
   an occurrence establishes a source quotation, not current employment or a
   role-employer/date relationship.
5. Version the extended extraction contract before live use. Decide how new
   captures pin that version without invalidating old heads globally. Do not
   bump a global parse version and silently invalidate/replay the old corpus.

## Acceptance matrix for that extension

- Same title repeated in topcard and Experience: select the explicit title row,
  excluding the topcard occurrence.
- Same title on two distinct rows: each independently attributable exact span;
  no employer/chronology inference from occurrence order.
- Title substring inside a longer title or featured/media prose: exclude those
  occurrences from the selected row's title.
- Unicode before/inside titles, whitespace collapse, inline nodes and line
  breaks: exact codepoint offsets and unchanged normalized text.
- Hidden/inert nodes, duplicate/ambiguous roots, missing or changed text,
  unrelated recommendations, group headings and nested rows: fail closed.
- Existing single-role, source quote, identity and stale-derivation regression
  cases continue to pass. No ranking threshold or owner-label tuning.

First validate with synthetic structural fixtures and local replays of the
three inspected captures; those replays must never persist historical fields.
Live acceptance needs a new intentional Save or explicit authorization to
reprocess a specific new V2 Snapshot under the newly pinned contract. Provider
approval remains source-specific; Karthikeyan's historical capture has none.

Do not begin historical backfill. Do not call Kat's natural query fixed until
an actual planner/reader run demonstrates it. Even mapped GitHub titles need
not satisfy her product-management context, and grouped Google DeepMind roles
remain outside this first extension.

Private evidence: karthikeyan-experience-local.json in the ignored calibration
cache. Existing source fixtures and grades remain immutable. No new Save or
application code change was made during this diagnostic.
