# D.1 first verified live receipt and next qualification comparison

Follow-up, 2026-11-08: [context-contribution design](CONTEXT_QUALIFICATION_PROPOSAL.md)
is prepared offline. It supplies a draft evidence/intent contract, not a new
scoring result or validated alternative. Next is read-only evidence feasibility
using existing cases. The .50 route remains NO-GO and production stays unchanged.

## Qualification decision after approved comparison, 2026-11-08

**Do not activate the proposed source-bound .50 qualification route.** Receipt
storage/worker acceptance is successful. The proposed relevance gate newly
qualifies a known IRRELEVANT item/context pair, even though the present top-eight
limit hides it. No production ranking code or configuration was changed.

The user explicitly approved the nine exact questions and both Gemini embedding
tasks after automatic review requested clearer authorization. Execution then
succeeded with read-only SQL, query text only, no saved-source re-export. The
[immutable current comparison](fixtures/resurface-live-receipt-v1.json) uses the
fresh current receipt and vector in the same consistent read transaction: nine
fixed contexts, 754 feature rows, populations 92 for generic contexts and 18 for
the explicit people control. It does not reuse November 3 features as new proof.

| Returned-result metric | Current baseline | Local proposed rule |
| --- | ---: | ---: |
| Known-positive item/context appearances, out of 61 labeled pairs | 51 | 52 |
| Judged IRRELEVANT appearances | 10 | 10 |
| Unrated appearances | 0 | 0 |
| Ray in Q19 sketches, EXPECTED BUT MISSING | absent | rank 7 |
| Ray in C2 storytelling, already SOMEWHAT USEFUL | absent | rank 7 |

No baseline-visible positive is lost and no known negative enters the returned
lists. Those results alone are insufficient. Gate-level inspection finds Ray
newly qualifies in all eight generic contexts: one known negative (Q9), one
known positive (C2), one expected-missing case (Q19), and five unrated pairs.
Only C2/Q19 enter the current returned lists. The candidate is absent from the
explicit Person-only C1R population; Kat remains its sole rank-1 result.

| Same verified Ray Artifact | Owner judgment | Semantic score | Composite | Proposed gate |
| --- | --- | ---: | ---: | --- |
| Q19: unique form language for sketches | EXPECTED BUT MISSING | 0.593716 | 0.506229 | qualifies, returned rank 7 |
| Q9: cool interactions/details for apps/sites | IRRELEVANT | 0.627610 | 0.526566 | qualifies, outside current top eight |

Both have zero lexical overlap and the same receipt. The rejected-context score
is higher on both semantic and composite axes, so a uniform cutoff on either
cannot exclude Q9 while retaining Q19. Do not choose a Ray-specific threshold,
boost, name/type blacklist or five additional owner grades to rescue this rule.
Its provenance prerequisite works; relevance remains insufficiently selective.

No fresh owner note was added. The .15 User salience component comes from the
Artifact's retained User evidence in retrieval, not a copied note on this new
Snapshot. Existing exact-object/context judgments are preserved; neither the
expected-missing label nor a score is converted into a USEFUL judgment.

The new baseline has 10 irrelevant returned appearances versus the older
fixture's 11 because the corpus/vector/input changed after the fresh Save.
That difference is not an improvement caused by the proposed gate: the valid
within-run comparison is 10 versus 10. The earlier optimistic rank-5 recovery
is not substituted for this real rank-7 result.

Offline verification reproduces all ranked lists from the frozen features,
checks the receipt's Snapshot/run/representation/fingerprints/output digest
against the immutable live proof, and verifies the known-negative admission:

    node scripts/retrieval/verify-live-receipt.mjs

Result: verified_offline, 9 contexts/754 rows, no database/provider access,
NO_GO_KNOWN_NEGATIVE_QUALIFIES. The live collector's default invocation and
syntax checks pass; a second live invocation refuses the existing frozen output.
No application build is needed for these reporting scripts; the prior app build
and 562-test baseline remain separate implementation evidence.

**Next bounded work:** design a context-sensitive qualification proposal against
the existing Q9 negative/Q19 expectation/C2 positive contrast. Retain useful
cross-medium inspiration and unknown states; require inspectable relevance
support rather than treating receipt provenance as relevance. No implementation
or global ranking change is approved. Do not collect additional Saves or repeat
embeddings merely to obtain more favorable counts for this failing rule.

2026-11-08. **Fresh receipt acceptance passed. Qualification activation remains
NO-GO.** This records actual provider-backed acceptance, not an optimistic
association of a legacy vector with a newer receipt.

## Verified fresh capture

The owner approved one fresh Ray Gunn Save plus its configured Groq/Gemini
processing, then reported saved. The exact enrolled capture was found and only
that request was processed with the finite operator wrapper:

| Identity | Value |
| --- | --- |
| Capture request | aa7d228b-c275-43c2-81a7-139b471aa592 |
| Snapshot | 6217deb0-dcaa-46b4-bf33-ed9b05add8f5 |
| Encounter | 6a3cce0e-f57f-48ce-a5e6-db05d06ebb50 |
| Existing Ray Artifact | 9df4f29b-ee56-4cce-9ed0-bdde380f5947 |
| Successful index run | eb40857e-1228-4c83-80e6-8c1acfb216d6 |
| Source representation | 61a548c7-3935-8045-96c8-a102f7c31a7d |

Parse, index and enrich each completed once, with no failure/retry/quarantine.
The document index used gemini-embedding-001@768, RETRIEVAL_DOCUMENT and
capture-index-receipt-v1. Concept processing retained capture-semantic-v1 and
openai/gpt-oss-120b. The normalized source has 490 characters and no new owner
note; no reason was invented or copied from an older Encounter.

Actual stored float32 vector/input/head/run readback returns verified:true.
[Immutable proof](fixtures/ray-live-receipt-proof-v1.json) retains the exact input,
representation and output digests plus metadata, with no source text/vector
values/credentials. A read-only audit confirms source identity matches, the
older Ray Snapshot 7f3ff422-5bf6-4b7d-8eea-1fd401e35701 still exists, and zero
runs for other Snapshots started since this capture. The broad worker stayed
paused. No Person creation, historical replay or ranking configuration change
was performed by this acceptance path.

The one-capture approval is now used. Do not ask for another Save or open a new
receipt window under that approval. Do not rerun providers for this successful
capture merely to repeat a read-only proof check.

## Qualification decision

Keep the extra qualification route disabled. One output-bound receipt proves
the mechanism, not relevance or generalization. Earlier optimistic rank-5 Ray
recovery is still an old-feature experiment, not a current result. Never attach
this new receipt to the November 3 frozen vector features or fabricate receipts
for the other 18 historical receipt-associated Artifacts.

The next diagnostic must read current features and the verified current receipt
in one consistent read-only transaction, using the same fixed questions/terms
and existing exact-context owner labels. Baseline must reproduce authoritative
retrieval. The additional route is calculated locally with existing .50 semantic
and .40 composite floors, zero lexical overlap, source eligibility and actual
verified same-object receipt; ordering/diversity stay unchanged. New admissions
remain ungraded unless a matching owner/context label already exists.

Executed diagnostic (default remains prepared/no access):

    node scripts/retrieval/evaluate-live-receipt.mjs

The user subsequently granted the explicit query-export approval. Executed:

    node scripts/retrieval/evaluate-live-receipt.mjs --live --request-id aa7d228b-c275-43c2-81a7-139b471aa592

The immutable output is resurface-live-receipt-v1.json, now created by the approved
run. The script refuses to overwrite it. It sends no source/notes/candidate
text, runs no answer synthesis/planning and modifies no database or app ranking.

## Automatic review rejection and approval history, resolved

Automatic approval review rejected execution of that diagnostic because the
transcript did not clearly authorize this specific nine-question payload to
Gemini. No diagnostic process started or query was sent in that rejected attempt.
The user then explicitly approved the nine listed question strings and tasks;
the comparison was executed successfully as recorded above. Fresh-capture
approval was not silently expanded. Question text can disclose project interests.

The precise proposed destination is Google's configured Gemini embedding API,
generativelanguage.googleapis.com, model gemini-embedding-001. Each of these
nine exact questions is used by the existing reader for RETRIEVAL_QUERY and
SEMANTIC_SIMILARITY embeddings (two tasks per question, with existing bounded
retry behavior). No Groq calls, old saved text, notes, profile details or raw
vectors are sent for this comparison.

1. Q7: What have I saved that could inspire motion and brand design?
2. Q9: I am looking for cool interactions and details for apps and sites. What have I saved that might help?
3. Q11: What have I saved that could inspire a simple but interesting design language?
4. Q13: What have I saved that could inspire a unique design language?
5. Q15: What have I saved that could inspire highly detailed UI and motion?
6. Q19: What have I saved that could inspire a unique form language for sketches?
7. C1R: Who have I saved who could inspire product management in a deep tech company working on exciting new-frontier projects?
8. C2: What have I saved that could inspire good storytelling and interaction with a very simple hook?
9. C3: What have I saved that could inspire a highly unique design language and visual storytelling for a brand identity?

That explicit approval was obtained before executing the listed payload and
tasks. No workaround or indirect bypass was used. Comparison is now complete;
do not ask for the same permission again or repeat this frozen run. The NO-GO
decision above follows the measured known-negative gate admission.
