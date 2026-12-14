# Positive-control coverage audit

Follow-up: the owner supplied Kat Kampf and Gianluca Boccia. Their controls are
now separately frozen and evaluated; [results and limitations](RESURFACE_POSITIVE_CONTROLS.md).
Kat's original routing fails, and the portfolio has 31 captured tokens, so the
long-document gap remains. The six-context baseline audit below is unchanged.

2026-10-22. Audit of the frozen six-context fixture with judgment revision 2.
No application ranking/configuration, database, source or provider change.

Run offline:

    node scripts/retrieval/audit-qualification-controls.mjs

Assertions check stable object kinds/source lengths across contexts and additive
labels without silently replacing earlier judgments. The audit reports:

| Coverage | Count |
| --- | ---: |
| Distinct candidate objects | 80 |
| Person objects | 17 |
| Captured profile-page Artifacts | 1 |
| Positive Person result labels | 0 |
| Positive profile-page Artifact labels | 0 |
| Captured non-profile Artifacts longer than 500 tokens | 0 |
| Positive long non-profile Artifact controls | 0 |
| Longest captured non-profile Artifact representation | 260 tokens |
| Long profile representation | 2,000 tokens |
| Long captured Encounter representations | 8 |

The long profile and eight repeated captures/Encounters do not constitute
independent long-document coverage. The largest captured non-profile text is
Bombas (260 tokens); other inspected projects/posts are shorter. An original
page may be much longer than the captured representation. A zero length in
these features means no captured-source evidence, not necessarily a short
original page. No new source length or identity claim is inferred.

## Implication for the candidate rule

The tested 500-token source-length adjustment has no positive long non-profile
control here. Its current observed effect comes from the single repeatedly saved
profile and related Encounters. This makes the rule vulnerable to learning this
fixture's shape, despite applying generically without a hardcoded name/type.
The seven-rule comparison's positive retention therefore does not establish
that useful long articles/projects or useful profile results will be preserved.

All 17 Person objects lack positive labels in these six design contexts. Neither
their existence nor semantic scores can substitute for owner usefulness review.
The candidate still produces three profile-context mismatches. No production
ranking rule is selected on this evidence.

## Pending genuine controls

The owner has been asked for two real search examples: a saved person/profile
and a question where they want it returned, plus a saved detailed article/project
and a question where they want it returned. Existing saves are preferred; no new
capture has been requested yet. No automatic host expansion or source collection.

After those examples arrive:

1. Locate the exact existing sources/objects, verify available text and identity,
   and distinguish a Person result from its profile-page Artifact.
2. Confirm that the long-document example actually exercises the length rule
   on captured evidence; if not, report that limitation before calling it a
   long-document control.
3. Run the genuine questions through read-only retrieval, freeze candidates and
   query-only semantic signals, and obtain item/context judgments. Missing
   results are recorded explicitly rather than assuming usefulness from scores.
4. Append separately versioned controls and compare unchanged offline rules.
   Production changes follow only if the positive-control and relevance evidence
   support a narrow correction. No historical replay/backfill is required here.
