import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const bundlePath = resolve(ROOT, "node_modules/.cache/flaneur/sprint1-intelligence.mjs");
await build({
  stdin: {
    contents: `
      export {
        personProfileSynthesisSchema,
        storedPersonSynthesisSchema,
        parseStoredPersonSynthesis,
        PERSON_SYNTHESIS_FIELD_KEY,
      } from "./lib/processing/synthesis-prompts";
      export { runPersonSynthesisBatch } from "./lib/processing/person-synthesis";
      export { applyArtifactSignificance } from "./lib/processing/capture-semantic";
      export { retrieveEvidence } from "./lib/retrieval/evidence";
      export { computeResurfaceScore } from "./lib/retrieval/scoring";
      export { SCORING_CONFIG } from "./lib/retrieval/scoring-config";
      export { parsePlan, buildFallbackResurfacePlan } from "./lib/retrieval/planner";
      export { extractDormantTokens, searchDormantArchive } from "./lib/retrieval/postgres-semantic";
      export { promoteMemoryWithOptionalNote } from "./lib/memory/attention-tier";
    `,
    resolveDir: ROOT,
  },
  outfile: bundlePath,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  logLevel: "silent",
});

const lib = await import(pathToFileURL(bundlePath).href);

const unitVec = (seed = 1) => {
  const arr = new Array(768).fill(0);
  arr[seed % 768] = 1;
  return arr;
};

function makeSqlMock(handler) {
  const fn = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim().toLowerCase();
    return handler(q, values);
  };
  fn.json = (v) => v;
  fn.begin = async (_mode, work) => {
    const callback = typeof _mode === "function" ? _mode : work;
    return callback(fn);
  };
  return fn;
}

// 1. P0-01: personSynthesisWorker wired into capture worker + standalone worker:synthesis script
test("P0-01: personSynthesisWorker batch runner drains cleanly and is wired into capture.mjs & synthesis.mjs", async () => {
  const captureMjs = read("scripts/processing/capture.mjs");
  const synthMjs = read("scripts/processing/synthesis.mjs");
  const pkg = JSON.parse(read("package.json"));

  assert.match(captureMjs, /runPersonSynthesisBatch/);
  assert.match(captureMjs, /livePersonSynthesisProviders/);
  assert.match(synthMjs, /runPersonSynthesisBatch/);
  assert.equal(pkg.scripts["worker:synthesis"], "node scripts/processing/synthesis.mjs");

  // Idle connection -> batch terminates immediately with stopReason='idle'
  const idleConn = makeSqlMock(() => []);
  const report = await lib.runPersonSynthesisBatch(idleConn, {
    synthesize: async () => {
      throw new Error("should not call synthesize when idle");
    },
    embed: async () => [unitVec(1)],
  });
  assert.equal(report.processed, 0);
  assert.equal(report.succeeded, 0);
  assert.equal(report.stopReason, "idle");
});

// 2. P0-02 & P1-11: parseStoredPersonSynthesis handles persisted metadata & loadPerson allows confirmed reviews
test("P0-02/P1-11: parseStoredPersonSynthesis strips stored metadata while personProfileSynthesisSchema stays strict", () => {
  const baseSynthesis = {
    who_they_are: "Mechanical engineer turned spatial AI builder bridging physical hardware and WebGL interfaces.",
    trajectory_arcs: [
      { arc: "Mechanical Engineering -> Spatial AI", rationale: "Moved from CAD tooling into interactive 3D AI systems." },
    ],
    capability_clusters: [
      { cluster: "Spatial Interfaces", posture: "maker", evidence: "Built tactile 3D canvas demos and hardware prototypes." },
    ],
    distinctive_edge: "Combines physical tolerances from mechanical engineering with real-time browser graphics.",
    recurring_themes: ["spatial computing", "tactile interfaces"],
    evidence_refs: [
      {
        source_kind: "observation",
        source_id: "11111111-1111-4111-8111-111111111111",
        supports_field: "trajectory_arcs",
      },
    ],
  };

  const persistedPayload = {
    ...baseSynthesis,
    inputFingerprint: "a".repeat(64),
    model: "openai/gpt-oss-120b",
    promptVersion: "synthesis:person_profile_v1",
  };

  // Strict LLM schema still rejects unexpected keys
  assert.equal(lib.personProfileSynthesisSchema.safeParse(persistedPayload).success, false);

  // Stored parser succeeds and returns clean synthesis + metadata
  const parsed = lib.parseStoredPersonSynthesis(persistedPayload);
  assert.ok(parsed, "parseStoredPersonSynthesis must parse persisted structured_value");
  assert.equal(parsed.data.who_they_are, baseSynthesis.who_they_are);
  assert.equal(parsed.inputFingerprint, "a".repeat(64));
  assert.equal("inputFingerprint" in parsed.data, false);

  // loadPerson source checks
  const personViewSrc = read("lib/views/person.ts");
  assert.match(personViewSrc, /parseStoredPersonSynthesis/);
  assert.match(personViewSrc, /rev\.decision\s*=\s*'rejected'/);
});

// 3. P0-03 & P1-11: applyArtifactSignificance uses 'relevant_to' (never 'authored_by') & semanticInput filters rejected reviews
test("P0-03/P1-11: applyArtifactSignificance writes relevant_to instead of authored_by and capture-semantic filters rejected observations", async () => {
  const insertedPredicates = [];
  const ARTIFACT_1 = "11111111-1111-4111-8111-111111111111";
  const SNAP_1 = "22222222-2222-4222-8222-222222222222";
  const REP_1 = "33333333-3333-4333-8333-333333333333";
  const ORG_1 = "44444444-4444-4444-8444-444444444444";
  const PERSON_1 = "55555555-5555-4555-8555-555555555555";

  const mockSql = makeSqlMock((q, values) => {
    if (q.startsWith("select c.id from public.concept") && q.includes("where lower(c.label)=")) return [];
    if (q.startsWith("select c.id from public.concept") && q.includes("where c.id=")) return [{ id: values[0] }];
    if (q.startsWith("select o.id from public.organisation")) return [{ id: ORG_1 }];
    if (q.startsWith("select p.id from public.person")) return [{ id: PERSON_1 }];
    if (q.startsWith("insert into public.relationship(")) {
      insertedPredicates.push({ sqlText: q, originKey: values[3] });
      return [];
    }
    return [];
  });

  await lib.applyArtifactSignificance(mockSql, {
    current: {
      snapshotId: SNAP_1,
      artifactId: ARTIFACT_1,
      representationId: REP_1,
      text: "Spatial UI notes by Elena Vance at Atelier.",
      textHash: "a".repeat(64),
      parseFingerprint: "b".repeat(64),
      notes: [],
    },
    inputFingerprint: "c".repeat(64),
    significance: {
      core_claim: "Tactile motion makes spatial software legible.",
      significance: "Connects to saved spatial craft references.",
      themes: ["spatial ui"],
      suggested_entities: [
        { name: "Spatial UI", kind: "concept" },
        { name: "Atelier", kind: "organisation" },
        { name: "Elena Vance", kind: "person" },
      ],
    },
    conceptVectors: new Map([["spatial ui", unitVec(2)]]),
  });

  assert.equal(insertedPredicates.length, 1, "Only concept entities insert mentions_concept candidate edges");
  for (const row of insertedPredicates) {
    assert.doesNotMatch(row.sqlText, /'authored_by'/, "LLM significance must never write authored_by predicate");
    assert.doesNotMatch(row.sqlText, /'relevant_to'/, "relevant_to targets encounter only under 0008 trigger");
    assert.match(row.sqlText, /'mentions_concept'/);
    assert.match(row.sqlText, /'candidate'/);
  }

  const semanticSrc = read("lib/processing/capture-semantic.ts");
  assert.match(semanticSrc, /rev\.decision\s*=\s*'rejected'/);
});

// 4. P0-06 & P1-11: Recall excludes inferred observations & postgres-reader loads stamped person/artifact projections
test("P0-06/P1-11: Recall mode never matches inferred observations while matching extracted/source evidence", () => {
  const candidates = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      evidence: [
        {
          id: "obs-inferred",
          objectId: "11111111-1111-4111-8111-111111111111",
          text: "Inferred summary claiming quantum robotics leadership.",
          layer: "inferred",
          verified: false,
        },
      ],
      facts: [],
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      evidence: [
        {
          id: "person-profile:22222222-2222-4222-8222-222222222222",
          objectId: "22222222-2222-4222-8222-222222222222",
          text: "Clara Moreau · Quantum Robotics Engineer · Zurich",
          layer: "extracted",
          verified: false,
        },
      ],
      facts: [],
    },
  ];

  const recall = lib.retrieveEvidence(
    { mode: "recall", terms: ["quantum", "robotics"], constraints: [] },
    candidates,
  );
  assert.equal(recall.state, "matched");
  assert.equal(recall.matches.length, 1);
  assert.equal(recall.matches[0].candidate.id, "22222222-2222-4222-8222-222222222222");

  const readerSrc = read("lib/retrieval/postgres-reader.ts");
  assert.match(readerSrc, /person-profile:/);
  assert.match(readerSrc, /artifact-body:/);
  assert.match(readerSrc, /synthesis:person_profile_v1/);
});

// 5. P0-07: Resurface pure-lexical fallback qualifies >= 0.6 coverage and weakSemanticFloor aligns with minQualificationScore
test("P0-07: Resurface pure-lexical fallback qualifies strong hits and rejects single-token noise", () => {
  assert.ok(
    lib.SCORING_CONFIG.floors.weakSemanticFloor * lib.SCORING_CONFIG.weights.semantic >=
      lib.SCORING_CONFIG.floors.minQualificationScore,
    "weakSemanticFloor * semantic weight must meet minQualificationScore",
  );

  const strongLexical = lib.computeResurfaceScore({
    candidate: {
      id: "cand-1",
      evidence: [
        {
          id: "ev-1",
          objectId: "cand-1",
          text: "Performant 3D WebGL shaders for interactive editorial sites.",
          layer: "source",
          verified: true,
        },
      ],
      facts: [],
    },
    terms: ["3d", "webgl", "shaders"],
  });
  assert.equal(strongLexical.qualifies, true, "100% lexical coverage with zero semantic score must qualify");
  assert.ok(strongLexical.compositeScore >= lib.SCORING_CONFIG.floors.minQualificationScore);

  const weakLexical = lib.computeResurfaceScore({
    candidate: {
      id: "cand-2",
      evidence: [
        {
          id: "ev-2",
          objectId: "cand-2",
          text: "General notes on interaction design.",
          layer: "source",
          verified: true,
        },
      ],
      facts: [],
    },
    terms: ["performant", "webgl", "shaders", "interaction"],
  });
  assert.equal(weakLexical.qualifies, false, "1/4 lexical overlap with zero semantic score must not qualify");
});

// 6. P1-02: Planner tolerates objectKinds: null/[] and buildFallbackResurfacePlan provides valid local fallback
test("P1-02: parsePlan tolerates objectKinds null/empty and fallback resurface plan parses cleanly", () => {
  const nullKindsReply = JSON.stringify({
    mode: "resurface",
    objectKinds: null,
    terms: ["spatial", "audio"],
    constraints: [],
    encounteredBetween: null,
    ambiguities: [],
    interpretation: "Resurfacing spatial audio notes.",
  });
  const parsedNull = lib.parsePlan(nullKindsReply, "What have I saved about spatial audio?");
  assert.equal(parsedNull.state, "planned");
  assert.equal(parsedNull.request.objectKinds, undefined);

  const peopleQuestion = "Who is that mechanical engineer building spatial AI?";
  const fallback = lib.buildFallbackResurfacePlan(peopleQuestion);
  const parsedFallback = lib.parsePlan(JSON.stringify(fallback), peopleQuestion);
  assert.equal(parsedFallback.state, "planned");
  assert.deepEqual(parsedFallback.request.objectKinds, ["person"]);
  assert.ok(parsedFallback.request.terms.includes("mechanical"));
  assert.ok(parsedFallback.request.terms.includes("engineer"));
  assert.ok(parsedFallback.request.terms.includes("spatial"));
  assert.ok(parsedFallback.request.terms.includes("ai"));

  // Explicit transition language still respects validateTrajectoryIntent (never silently downgraded to A+B).
  const transitionQ = "Who is that mechanical engineer who moved into AI?";
  const parsedTransitionFallback = lib.parsePlan(
    JSON.stringify(lib.buildFallbackResurfacePlan(transitionQ)),
    transitionQ,
  );
  assert.equal(parsedTransitionFallback.state, "clarification");

  const runtimeSrc = read("lib/query/memory-runtime.ts");
  assert.match(runtimeSrc, /generateJsonObject/);
  assert.match(runtimeSrc, /buildFallbackResurfacePlan/);
});

// 7. P1-10: Tokenized dormant search matches multi-word queries and ranks multi-token hits higher
test("P1-10: extractDormantTokens strips stopwords and searchDormantArchive ranks multi-token lexical matches higher", async () => {
  const tokens = lib.extractDormantTokens("who was that mechanical engineer who moved into AI?");
  assert.deepEqual(tokens, ["mechanical", "engineer", "ai"]);

  const mockSql = makeSqlMock((q) => {
    if (q.includes("from public.person p") && q.includes("ilike any")) {
      return [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Alex Chen",
          headline: "Software Engineer",
          about: null,
          location: "San Francisco",
          profileUrl: "https://www.linkedin.com/in/alex-chen/",
          roleText: null,
          eduText: null,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          name: "Clara Moreau",
          headline: "Mechanical Engineer turned AI Systems Lead",
          about: "Bridging physical engineering and AI",
          location: "Paris",
          profileUrl: "https://www.linkedin.com/in/clara-moreau/",
          roleText: "Mechanical Engineer · Atelier",
          eduText: "EPFL Mechanical Engineering",
        },
      ];
    }
    return [];
  });

  const hits = await lib.searchDormantArchive(mockSql, "mechanical engineer AI", {
    limit: 5,
    embedQuery: async () => null,
  });
  assert.equal(hits.length, 2);
  assert.equal(hits[0].label, "Clara Moreau", "Person matching all 3 tokens must rank above 1-token match");
  assert.ok(hits[0].score > hits[1].score);
});

// 8. P0-14: Promotion and note authoring trigger schedulePersonSynthesis
test("P0-14: promoteMemoryWithOptionalNote and postgresUserNoteStore wire schedulePersonSynthesis", async () => {
  const authoringSrc = read("lib/notes/postgres-authoring.ts");
  assert.match(authoringSrc, /schedulePersonSynthesis/);

  const seenQueries = [];
  const PERSON_ID = "11111111-1111-4111-8111-111111111111";
  const mockSql = makeSqlMock((q) => {
    seenQueries.push(q);
    if (q.startsWith("select r.id, r.kind, r.attention_tier")) {
      return [{ id: PERSON_ID, kind: "person", attentionTier: "dormant" }];
    }
    if (q.startsWith("update public.object_ref set attention_tier = 'stamped'")) {
      return [{ id: PERSON_ID, kind: "person", promotedAt: "2026-12-25T00:00:00.000Z" }];
    }
    return [];
  });

  const result = await lib.promoteMemoryWithOptionalNote(mockSql, {
    objectId: PERSON_ID,
    reasonForNoticing: "Met at Paris salon",
  });
  assert.equal(result.promoted, true);
  assert.ok(
    seenQueries.some((q) => q.includes("from public.person p")),
    "Promoting a person must invoke readPersonSynthesisContext via schedulePersonSynthesis",
  );
});
