import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/intelligence-phase1.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './lib/processing/synthesis-prompts';
      export * from './lib/processing/person-synthesis';
      export * from './lib/processing/capture-semantic';
      export * from './lib/processing/index-receipt';
      export * from './lib/processing/specimen';
      export * from './lib/retrieval/normalize';
      export * from './lib/media/selection';
      export * from './lib/export/v2';
      export * from './lib/media/export';
    `,
    resolveDir: ROOT,
  },
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: resolve(ROOT, "tsconfig.json"),
});

const lib = await import(pathToFileURL(outfile).href);

const SNAP_1 = "11111111-1111-4111-8111-111111111111";
const OBS_1 = "22222222-2222-4222-8222-222222222222";
const PERSON_1 = "33333333-3333-4333-8333-333333333333";
const ARTIFACT_1 = "44444444-4444-4444-8444-444444444444";
const REP_1 = "55555555-5555-4555-8555-555555555555";
const ORG_1 = "66666666-6666-4666-8666-666666666666";

function unitVec(seed = 1) {
  return Array.from({ length: 768 }, (_, i) => ((i + seed) % 7 === 0 ? 0.25 : 0.01));
}

// 1. Migration 0020 & Drizzle Schema Contract
test("migration 0020 upgrades all 4 vector indexes to HNSW, relaxes object-job snapshot_id, and creates capture_specimen without modifying 0007/0008/0013 triggers", () => {
  const sqlText = read("db/migrations/0020_intelligence_hnsw_and_synthesis.sql");
  const journal = JSON.parse(read("db/migrations/meta/_journal.json"));

  for (const idx of [
    "person_about_embedding_idx",
    "person_profile_embedding_idx",
    "artifact_item_embedding_idx",
    "concept_embedding_idx",
  ]) {
    assert.match(sqlText, new RegExp(`DROP INDEX IF EXISTS "${idx}"`, "i"));
    assert.match(sqlText, new RegExp(`CREATE INDEX "${idx}" ON "[^"]+" USING hnsw \\("[^"]+" vector_cosine_ops\\)`, "i"));
  }

  assert.match(sqlText, /ALTER TABLE "processing_job" ALTER COLUMN "snapshot_id" DROP NOT NULL/i);
  assert.match(sqlText, /"processing_job"\."kind" = 'parse' and "processing_job"\."snapshot_id" is not null/i);
  assert.match(sqlText, /CREATE TABLE "capture_specimen"/i);
  assert.match(sqlText, /encode\(sha256\("capture_specimen"\."bytes"\), 'hex'\) = "capture_specimen"\."byte_hash"/i);
  assert.doesNotMatch(sqlText, /CREATE OR REPLACE FUNCTION public\.memory_check_/i);
  assert.doesNotMatch(sqlText, /DROP TRIGGER/i);

  assert.ok(
    journal.entries.some((e) => e.idx === 20 && e.tag === "0020_intelligence_hnsw_and_synthesis"),
    "Drizzle migration journal must register 0020_intelligence_hnsw_and_synthesis",
  );
});

// 2. Zod Strict Schema Validation & Embedding Document Construction
test("personProfileSynthesisSchema and artifactSignificanceSchema enforce strict fields and build dense embeddings", () => {
  const personPayload = {
    who_they_are:
      "Elena bridges physical hardware kinematics and real-time spatial interfaces, building tactile design tools.",
    trajectory_arcs: [
      {
        arc: "Mechanical Engineering -> Industrial Design -> Spatial AI",
        rationale: "Moved from physical actuation labs into real-time physics-driven UI tooling.",
      },
    ],
    capability_clusters: [
      {
        cluster: "Damped Motion Physics",
        posture: "maker",
        evidence: "Authored interactive spring-damper prototypes and tactile canvas essays.",
      },
      {
        cluster: "Spatial Systems Architecture",
        posture: "architect",
        evidence: "Led spatial interaction specs across hardware-software product teams.",
      },
    ],
    distinctive_edge:
      "Rare intuition for physical mass and friction translates directly into critically damped digital gesture systems.",
    recurring_themes: ["tactile paper uis", "spatial interfaces", "kinematics"],
    evidence_refs: [
      { source_kind: "snapshot", source_id: SNAP_1, supports_field: "trajectory_arcs" },
      { source_kind: "observation", source_id: OBS_1, supports_field: "distinctive_edge" },
    ],
  };

  const parsedPerson = lib.personProfileSynthesisSchema.parse(personPayload);
  assert.equal(parsedPerson.trajectory_arcs.length, 1);

  const embedDoc = lib.personSynthesisEmbeddingText(parsedPerson);
  assert.match(embedDoc, /Mechanical Engineering -> Industrial Design -> Spatial AI/);
  assert.match(embedDoc, /Damped Motion Physics \[maker\]/);
  assert.match(embedDoc, /tactile paper uis/);

  // Rejects unknown posture and extra properties
  assert.throws(() =>
    lib.personProfileSynthesisSchema.parse({
      ...personPayload,
      capability_clusters: [{ cluster: "X", posture: "ninja", evidence: "Enough evidence here" }],
    }),
  );
  assert.throws(() => lib.personProfileSynthesisSchema.parse({ ...personPayload, extra: true }));

  const sigPayload = {
    core_claim: "CSS background gradients synchronized to scroll position replace mix-blend-mode without compositing lag.",
    significance: "Directly addresses the owner's note on smooth dark-section nav wipes with zero layout thrash.",
    themes: ["scroll choreography", "css gradients"],
    suggested_entities: [
      { name: "scroll choreography", kind: "concept" },
      { name: "Marco Rossi", kind: "person" },
    ],
  };
  const parsedSig = lib.artifactSignificanceSchema.parse(sigPayload);
  assert.equal(parsedSig.themes.length, 2);

  // Rejects empty themes or invalid entity kind
  assert.throws(() => lib.artifactSignificanceSchema.parse({ ...sigPayload, themes: [] }));
  assert.throws(() =>
    lib.artifactSignificanceSchema.parse({
      ...sigPayload,
      suggested_entities: [{ name: "Bad", kind: "location" }],
    }),
  );

  // captureDocumentText backward-compatibility + enriched mode
  const baseDoc = lib.captureDocumentText({ text: "Post body", notes: [{ id: OBS_1, body: "Great wipe" }] });
  assert.equal(baseDoc, "Post body\nOwner reason: Great wipe");
  const enrichedDoc = lib.captureDocumentText({
    text: "Post body",
    notes: [{ id: OBS_1, body: "Great wipe" }],
    significance: { coreClaim: parsedSig.core_claim, significance: parsedSig.significance },
  });
  assert.match(enrichedDoc, /Core claim: CSS background gradients/);
  assert.match(enrichedDoc, /Significance: Directly addresses/);
});

// 3. Fingerprint Sensitivity & Superseding + Truth-Layer Persistence Checks
test("personSynthesisFingerprint changes when a new note or post arrives, and filterGroundedEvidenceRefs drops ungrounded UUIDs", () => {
  const baseCtx = {
    person: { id: PERSON_1, name: "Elena Vance", headline: "Spatial Interfaces", about: "Tactile UIs", location: "Paris" },
    roles: [{ title: "Principal Designer", organisation: "Atelier", description: "Motion systems", startDate: "2024-01-01", endDate: null, isCurrent: true }],
    education: [{ school: "ETH Zurich", degree: "MSc", fieldOfStudy: "Mechanical Engineering", startDate: "2018-09-01", endDate: "2020-06-01" }],
    skills: ["Kinematics", "WebGL"],
    headlineHistory: [],
    artifacts: [{ id: ARTIFACT_1, type: "social_post", sourceUrl: "https://www.linkedin.com/posts/elena_1", snapshotId: SNAP_1, text: "Tactile physics on paper." }],
    userNotes: [{ id: OBS_1, sourceKind: "observation", role: "reason_for_noticing", body: "Met at Palais-Royal" }],
    extractedFacts: [],
    validSnapshotIds: [SNAP_1],
    validObservationIds: [OBS_1],
  };

  const fp1 = lib.personSynthesisFingerprint(baseCtx);
  const fp1Again = lib.personSynthesisFingerprint(structuredClone(baseCtx));
  assert.equal(fp1, fp1Again, "Fingerprint must be deterministic for identical context");

  const withNewNote = structuredClone(baseCtx);
  withNewNote.userNotes.push({
    id: "77777777-7777-4777-8777-777777777777",
    sourceKind: "observation",
    role: "note",
    body: "Exploring spatial AI hardware",
  });
  const fpNote = lib.personSynthesisFingerprint(withNewNote);
  assert.notEqual(fp1, fpNote, "New user note must change personSynthesisFingerprint");

  const withNewPost = structuredClone(baseCtx);
  withNewPost.artifacts.push({
    id: "88888888-8888-4888-8888-888888888888",
    type: "social_post",
    sourceUrl: "https://www.linkedin.com/posts/elena_2",
    snapshotId: null,
    text: "New post on spatial AI benchmarks",
  });
  const fpPost = lib.personSynthesisFingerprint(withNewPost);
  assert.notEqual(fp1, fpPost, "New linked artifact must change personSynthesisFingerprint");

  const grounded = lib.filterGroundedEvidenceRefs(
    [
      { source_kind: "snapshot", source_id: SNAP_1, supports_field: "trajectory_arcs" },
      { source_kind: "snapshot", source_id: SNAP_1, supports_field: "duplicate" },
      { source_kind: "observation", source_id: "99999999-9999-4999-8999-999999999999", supports_field: "hallucinated" },
      { source_kind: "observation", source_id: OBS_1, supports_field: "distinctive_edge" },
    ],
    baseCtx,
  );
  assert.equal(grounded.length, 2);
  assert.deepEqual(
    grounded.map((r) => `${r.source_kind}:${r.source_id}`),
    [`snapshot:${SNAP_1}`, `observation:${OBS_1}`],
  );
});

// 4. Mock-SQL Truth-Layer & Superseding Contract Tests (0007 / 0008 compliance)
test("applyPersonSynthesis writes truth_layer='inferred', support_status='partial', chains supersedes_id, and never mutates observations", async () => {
  const insertedObs = [];
  const insertedEvidence = [];
  const updatedPeople = [];
  let userNotes = [{ id: OBS_1, role: "reason_for_noticing", body: "Met at Palais-Royal" }];

  const mockSql = Object.assign(
    async (strings, ...values) => {
      const q = strings.join("?").replace(/\s+/g, " ").trim().toLowerCase();
      if (q.includes("update public.observation")) throw new Error("FORBIDDEN_OBSERVATION_UPDATE");
      if (q.startsWith("select p.id, p.name, p.headline")) {
        return [{ id: PERSON_1, name: "Elena Vance", headline: "Spatial Interfaces", about: "Tactile UIs", location: "Paris" }];
      }
      if (q.startsWith("select r.title, o.display_name")) return [];
      if (q.startsWith("select e.school")) return [];
      if (q.startsWith("select name from public.skill")) return [];
      if (q.startsWith("select headline, to_char")) return [];
      if (q.startsWith("select distinct a.id")) {
        return [{ id: ARTIFACT_1, type: "social_post", sourceUrl: "https://www.linkedin.com/posts/elena_1", bodyText: "Tactile UIs", snapshotId: SNAP_1 }];
      }
      if (q.startsWith("select distinct o.id, o.semantic_role")) return userNotes;
      if (q.startsWith("select n.id, n.body")) return [];
      if (q.startsWith("select o.id, coalesce(o.field_key")) return [];
      if (q.startsWith("select id from public.snapshot")) return [{ id: SNAP_1 }];
      if (q.startsWith("select id, supersedes_id")) {
        const hit = insertedObs.find((o) => o.id === values[0]);
        return hit ? [{ id: hit.id, supersedesId: hit.supersedesId }] : [];
      }
      if (q.startsWith("select o.id from public.observation o")) {
        const subjectId = values[0];
        const fieldKey = values[1];
        const excludeId = values[2];
        const active = insertedObs.filter(
          (o) =>
            o.subjectId === subjectId &&
            o.fieldKey === fieldKey &&
            o.id !== excludeId &&
            !insertedObs.some((n) => n.supersedesId === o.id),
        );
        return active.length ? [{ id: active[active.length - 1].id }] : [];
      }
      if (q.startsWith("insert into public.observation ")) {
        insertedObs.push({
          id: values[0],
          subjectId: values[1],
          bodyText: values[2],
          structuredValue: values[3],
          fieldKey: values[4],
          supersedesId: values[5],
          originKey: values[6],
          sqlText: q,
        });
        return [];
      }
      if (q.startsWith("insert into public.observation_evidence")) {
        insertedEvidence.push({
          id: values[0],
          observationId: values[1],
          snapshotId: values[2],
          supportingObservationId: values[3],
        });
        return [];
      }
      if (q.startsWith("update public.person")) {
        updatedPeople.push({ vectorLiteral: values[0], synthesis: values[1], personId: values[4] });
        return [];
      }
      return [];
    },
    { json: (v) => v },
  );

  const synthesis = {
    who_they_are: "Elena builds physically grounded spatial interfaces with tactile motion craft.",
    trajectory_arcs: [{ arc: "Mechanical Engineering -> Spatial UI", rationale: "Bridges hardware kinetics and digital UI." }],
    capability_clusters: [{ cluster: "Tactile Motion", posture: "maker", evidence: "Builds spring-damper prototypes." }],
    distinctive_edge: "Combines mechanical dynamics rigor with crisp editorial visual polish.",
    recurring_themes: ["tactile paper uis"],
    evidence_refs: [
      { source_kind: "snapshot", source_id: SNAP_1, supports_field: "trajectory_arcs" },
      { source_kind: "observation", source_id: OBS_1, supports_field: "distinctive_edge" },
    ],
  };

  // Pass 1: Initial synthesis
  const ctx1 = await lib.readPersonSynthesisContext(mockSql, PERSON_1);
  const fp1 = lib.personSynthesisFingerprint(ctx1);
  const r1 = await lib.applyPersonSynthesis(mockSql, { personId: PERSON_1, fingerprint: fp1, synthesis, vector: unitVec(1) });
  assert.equal(r1.supersededId, null);
  assert.equal(insertedObs.length, 1);
  assert.match(insertedObs[0].sqlText, /'inferred', 'summary'/);
  assert.match(insertedObs[0].sqlText, /'partial'/);
  assert.equal(insertedEvidence.length, 2);
  for (const ev of insertedEvidence) {
    // 0006/0007 constraint: num_nonnulls(snapshot_id, supporting_observation_id) = 1
    const nonNulls = Number(ev.snapshotId !== null) + Number(ev.supportingObservationId !== null);
    assert.equal(nonNulls, 1);
  }

  // Pass 2: New owner note arrives -> fingerprint changes -> supersedes_id links cleanly to Pass 1
  userNotes = [
    ...userNotes,
    { id: "77777777-7777-4777-8777-777777777777", role: "note", body: "Published spatial AI benchmark" },
  ];
  const ctx2 = await lib.readPersonSynthesisContext(mockSql, PERSON_1);
  const fp2 = lib.personSynthesisFingerprint(ctx2);
  assert.notEqual(fp1, fp2);
  const r2 = await lib.applyPersonSynthesis(mockSql, { personId: PERSON_1, fingerprint: fp2, synthesis, vector: unitVec(2) });
  assert.equal(r2.supersededId, r1.observationId, "Second synthesis must supersede first via supersedes_id");
  assert.notEqual(r2.observationId, r1.observationId);
  assert.equal(updatedPeople.length, 2);
});

test("applyArtifactSignificance persists inferred/partial observation and writes suggested_entities strictly as state='candidate'", async () => {
  const insertedObs = [];
  const insertedRels = [];
  const createdPeople = [];

  const mockSql = Object.assign(
    async (strings, ...values) => {
      const q = strings.join("?").replace(/\s+/g, " ").trim().toLowerCase();
      if (q.startsWith("insert into public.person")) createdPeople.push(values);
      if (q.startsWith("select id, supersedes_id")) return [];
      if (q.startsWith("select o.id from public.observation o")) return [];
      if (q.startsWith("insert into public.observation(")) {
        insertedObs.push({ id: values[0], sqlText: q });
        return [];
      }
      if (q.startsWith("insert into public.observation_evidence")) return [];
      if (q.startsWith("select c.id from public.concept") && q.includes("where lower(c.label)=")) return [];
      if (q.startsWith("insert into public.concept(")) return [];
      if (q.startsWith("select c.id from public.concept") && q.includes("where c.id=")) return [{ id: values[0] }];
      if (q.startsWith("select o.id from public.organisation")) return [{ id: ORG_1 }];
      if (q.startsWith("select p.id from public.person")) {
        return values[0] === "elena vance" ? [{ id: PERSON_1 }] : [];
      }
      if (q.startsWith("insert into public.relationship(")) {
        insertedRels.push({ from: values[1], to: values[2], sqlText: q });
        return [];
      }
      return [];
    },
    { json: (v) => v },
  );

  const conceptVectors = new Map([["spatial ui", unitVec(3)]]);
  await lib.applyArtifactSignificance(mockSql, {
    current: {
      snapshotId: SNAP_1,
      artifactId: ARTIFACT_1,
      representationId: REP_1,
      text: "Post about Spatial UI at Atelier by Elena Vance and Unknown Guest.",
      textHash: "a".repeat(64),
      parseFingerprint: "b".repeat(64),
      notes: [{ id: OBS_1, body: "Relevant to spatial craft" }],
    },
    inputFingerprint: "c".repeat(64),
    significance: {
      core_claim: "Spatial UI interactions require critically damped physics to feel grounded.",
      significance: "Directly connects to the owner's spatial craft research trail.",
      themes: ["spatial ui"],
      suggested_entities: [
        { name: "Spatial UI", kind: "concept" },
        { name: "Atelier", kind: "organisation" },
        { name: "Elena Vance", kind: "person" },
        { name: "Unknown Guest", kind: "person" },
      ],
    },
    conceptVectors,
  });

  assert.equal(insertedObs.length, 1);
  assert.match(insertedObs[0].sqlText, /'inferred','summary'/);
  assert.match(insertedObs[0].sqlText, /'partial'/);
  assert.equal(createdPeople.length, 0, "LLM must never fabricate new person rows");
  assert.equal(insertedRels.length, 1, "Only concept suggested_entities write mentions_concept candidate relationships");
  for (const rel of insertedRels) {
    assert.match(rel.sqlText, /'mentions_concept'/);
    assert.match(rel.sqlText, /'candidate'/, "Every LLM-suggested relationship must stay strictly state='candidate'");
    assert.doesNotMatch(rel.sqlText, /'active'/);
    assert.doesNotMatch(rel.sqlText, /'authored_by'/);
  }
});

// 5. Le Billet Specimen Extraction, Sanitization, Normalization Isolation & Media Selection Compatibility
test("extractBilletSpecimen validates WebP/JPEG/PNG, rejects SVG/bad magic, never leaks base64 into normalizeCapture, and preserves verifyMediaSelection", () => {
  // Minimal valid WebP header (RIFF + size + WEBP + VP8 chunk)
  const webpBytes = Buffer.from("524946461000000057454250565038200400000000000000", "hex");
  const webpB64 = webpBytes.toString("base64");
  const jpegBytes = Buffer.from("ffd8ffe000104a46494600010101004800480000ffd9", "hex");
  const pngBytes = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

  const postHtml = `<div role="listitem" componentkey="update-card-focus-1"><p>Critically damped paper physics for 3D interfaces.</p><img src="https://media.licdn.com/dms/image/test.jpg"></div><figure data-flaneur-specimen="artifact" data-flaneur-mime="image/webp" hidden><img src="data:image/webp;base64,${webpB64}" width="640" height="400" alt="Rive City"></figure>`;

  const extracted = lib.extractBilletSpecimen(postHtml);
  assert.ok(extracted);
  assert.equal(extracted.kind, "artifact");
  assert.equal(extracted.mime, "image/webp");
  assert.equal(extracted.width, 640);
  assert.equal(extracted.height, 400);
  assert.equal(extracted.byteLength, webpBytes.length);
  assert.equal(extracted.byteHash, createHash("sha256").update(webpBytes).digest("hex"));

  // JPEG & PNG also validate
  const jpegHtml = `<figure data-flaneur-specimen="person" hidden><img src="data:image/jpeg;base64,${jpegBytes.toString("base64")}" width="400" height="400"></figure>`;
  assert.equal(lib.extractBilletSpecimen(jpegHtml)?.mime, "image/jpeg");
  const pngHtml = `<figure data-flaneur-specimen="artifact" hidden><img src="data:image/png;base64,${pngBytes.toString("base64")}"></figure>`;
  assert.equal(lib.extractBilletSpecimen(pngHtml)?.mime, "image/png");

  // Rejects SVG, bad magic bytes, and oversized payloads
  const svgHtml = `<figure data-flaneur-specimen="artifact" hidden><img src="data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}"></figure>`;
  assert.equal(lib.extractBilletSpecimen(svgHtml), null);
  const corruptJpeg = `<figure data-flaneur-specimen="artifact" hidden><img src="data:image/jpeg;base64,${Buffer.from("not-a-jpeg").toString("base64")}"></figure>`;
  assert.equal(lib.extractBilletSpecimen(corruptJpeg), null);
  const huge = Buffer.concat([jpegBytes, Buffer.alloc(260_000)]);
  const hugeHtml = `<figure data-flaneur-specimen="artifact" hidden><img src="data:image/jpeg;base64,${huge.toString("base64")}"></figure>`;
  assert.equal(lib.extractBilletSpecimen(hugeHtml), null);

  // Zero base64 / data-URI leakage into snapshot_representation.text
  const normalized = lib.normalizeCapture(SNAP_1, "social_post", postHtml);
  assert.equal(normalized.text, "Critically damped paper physics for 3D interfaces.");
  assert.doesNotMatch(normalized.text, /data:image|base64|flaneur-specimen/i);

  // verifyMediaSelection remains 100% compatible with trailing <figure data-flaneur-specimen>
  const gzipped = gzipSync(Buffer.from(postHtml, "utf8"));
  const contentHash = createHash("sha256").update(Buffer.from(postHtml, "utf8")).digest("hex");
  assert.doesNotThrow(() =>
    lib.verifyMediaSelection(
      {
        payloadHash: "d".repeat(64),
        contentHash,
        sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:12345/",
        contentGzip: gzipped,
      },
      {
        parentPayloadHash: "d".repeat(64),
        snapshotContentHash: contentHash,
        selection: {
          src: "https://media.licdn.com/dms/image/test.jpg",
          resolvedUrl: "https://media.licdn.com/dms/image/test.jpg",
          path: [1],
        },
      },
      ["https://media.licdn.com"],
    ),
  );
});

// 6. Export Catalog Validation (0020 capture_specimen registered cleanly)
test("validateExportCatalog accepts capture_specimen with zero EXPORT_SCHEMA_UNREVIEWED errors while keeping v2-v5 valid", () => {
  const baseTables = lib.EXPORT_TABLES.map((name) => ({
    name,
    primaryKey: ["id"],
    columns: [{ name: "id", type: "uuid", nullable: false }],
  }));

  // Base v2 passes
  assert.equal(lib.validateExportCatalog(baseTables).length, lib.EXPORT_TABLES.length);

  // Full 0020 catalog (base + walk + index_receipt + media + capture_specimen) passes
  const full0020 = [
    ...baseTables,
    ...lib.EXPORT_WALK_CATALOG,
    lib.EXPORT_INDEX_RECEIPT_CATALOG,
    ...lib.EXPORT_MEDIA_CATALOG,
    lib.EXPORT_SPECIMEN_CATALOG,
  ];
  const validated = lib.validateExportCatalog(full0020);
  assert.ok(validated.some((t) => t.name === "capture_specimen"));

  // Rejects unreviewed schema drift on capture_specimen
  const drifted = full0020.map((t) =>
    t.name === "capture_specimen"
      ? { ...t, columns: [...t.columns, { name: "extra_unreviewed", type: "text", nullable: true }] }
      : t,
  );
  assert.throws(() => lib.validateExportCatalog(drifted), /EXPORT_SCHEMA_UNREVIEWED/);
});
