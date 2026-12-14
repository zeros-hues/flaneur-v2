# Contextual people-query routing correction

Completed locally 2026-10-30 after resuming interrupted validation. Production
planner instructions changed; ranking configuration and database data did not.

## Problem and narrow correction

The owner selected Kat Kampf as a desired result for deep-tech product-management
inspiration. The original natural query selected Recall and returned no_match.
The issue reproduced on related diagnostic questions: contextual people queries
were routed to Recall/clarification or lost their explicit Person-only scope.
The old prompt passed six of eleven initial diagnostic cases. These are related
query controls, not independent captures or new owner relevance judgments.

Mode and population are now described independently: contextual inspiration,
project relevance and exploration can use Resurface with Person-only results.
Direct employer/school/role/profile lookups remain Recall. Explicit relationship
constraints survive contextual requests; no unsupported relationship traversal,
identity guess or factual value normalization was added.

Inspection also found an inconsistent JSON contract: the opening field list
omitted objectKinds, even though later instructions required it. Some provider
outputs described Person scope in interpretation but omitted the executable
field. The opening contract now requests objectKinds in JSON when the population
is explicit. Additional contextual/population instructions clarify the intent.

Only lib/retrieval/planner.ts changes application behavior. parsePlan/schema,
hard-filter resolution, evidence validation, scoring floors/weights, source
normalization, provider models, stored embeddings and graph remain unchanged.
No deterministic who → Resurface override runs after the provider response.

## Validation and limits

- All 493 regression tests and both application/extension type checks pass.
- Production application/extension build passes.
- Thirteen live question-only planner controls pass: four contextual people
  questions, factual employer/school/profile/role lookups, a contextual query
  retaining employed_by, Reflect, artifact inspiration and two keyword-confounder
  controls. Explicit populations and factual constraints are checked, not just
  mode. No source content or notebook facts were sent to the planner.
- The named-title confounder permits safe clarification when exact title filtering
  is unsupported. It does not require pretending the schema supports title facts.
  The final observed response selected artifact Recall. This is a correction to
  an overstrict initial test expectation, not acceptance of unavailable responses.
- Earlier interrupted runs failed population checks, and some provider calls
  were unavailable. Those results remain in ignored diagnostic logs; they are
  not reported as passes. The final JSON-contract correction passes 13/13 at the
  fixture's fixed reference instant. This bounded live sample is not proof that
  a language-model planner will never misclassify another query.

Reproducible explicit live-provider check:

    node scripts/retrieval/validate-people-routing.mjs --live [report-path]

Without --live, the script reports preparation only and makes no provider call.
[Versioned control fixture](fixtures/people-query-routing-v1.json) contains only
diagnostic questions, expected modes/populations/constraints and a fixed instant.

## Actual Kat reader acceptance remains incomplete

The final actual planner response is Resurface, objectKinds [person], no factual
constraints. Feeding that exact plan to the authoritative read-only reader,
without a mode override, evaluates 17 people and returns no_match. Kat has:

- semantic similarity 0.645926;
- zero topical keyword overlap;
- composite 0.537556;
- rejection at the unchanged 0.65 zero-overlap semantic gate.

This completes routing acceptance, not successful end-to-end retrieval of Kat.
Her active candidate evidence remains the legacy User notes interesting and test.
No source-backed role facts were invented from the embedding or raw role table.
Answer synthesis was omitted. The combined offline ranking candidate previously
returned her first in the diagnostic, but that candidate remains undeployed.
Long-document validation and remaining relevance mismatches still apply.

## Local runtime and data verification

Updated controlled runtime is running at https://localhost:3443 with the existing
host allowlist and 2026-10-19 activation window. HTTPS health is 200 with normal
certificate validation. The previous local authority expired October 27; the
localhost-restricted replacement was fingerprint-verified and installed into the
current-user Root store under the previously approved local setup. It expires
November 6. No system-wide or remote certificate trust was added.

Before/after restart checksums for all 41 public tables match. Receipts remain
27 and processing jobs 77. No migration, new Save, historical processing,
backfill, identity repair or deployment was performed. A running capture worker
may later update processing heads during normal polling; the checksum result
describes the recorded verification instant.

Browser query/answer rendering was not manually exercised. Original private
credentials were not printed or changed. Detailed final plans, checksums and
reader acceptance are retained in the ignored real-use-calibration-d1 cache.
