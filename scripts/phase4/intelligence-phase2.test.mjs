import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/intelligence-phase2.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './lib/export/v2';
      export * from './lib/media/export';
      export * from './lib/retrieval/scoring';
      export * from './lib/retrieval/postgres-semantic';
      export * from './lib/memory/attention-tier';
      export * from './lib/capture/source-plan';
      export * from './lib/capture/postgres-source';
      export * from './lib/import/connections-csv';
      export * from './lib/import/saved-posts';
      export * from './lib/enrich/gemini';
      export * from './lib/processing/batch-embed';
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

function unitVec(seed = 1) {
  return Array.from({ length: 768 }, (_, i) => ((i + seed) % 7 === 0 ? 0.25 : 0.01));
}

function makeSqlMock(handler) {
  const fn = (strings, ...values) => {
    const text = strings.join(" ? ").replace(/\s+/g, " ").trim().toLowerCase();
    return Promise.resolve(handler(text, values));
  };
  fn.begin = async (work) => work(fn);
  return fn;
}

// 1. Migration 0021 & Drizzle Schema Contract
test("migration 0021 adds attention_tier/promoted_at on object_ref, partial indexes, and import_batch without altering 0007/0008/0013 triggers", () => {
  const sqlText = read("db/migrations/0021_two_tier_attention_and_import.sql");
  const journal = JSON.parse(read("db/migrations/meta/_journal.json"));

  assert.match(sqlText, /ALTER TABLE "object_ref" ADD COLUMN "attention_tier" text DEFAULT 'stamped' NOT NULL/i);
  assert.match(sqlText, /ALTER TABLE "object_ref" ADD COLUMN "promoted_at" timestamp with time zone/i);
  assert.match(sqlText, /object_ref_attention_tier/i);
  assert.match(sqlText, /object_ref_stamped_kind_idx/i);
  assert.match(sqlText, /object_ref_tier_kind_idx/i);
  assert.match(sqlText, /CREATE TABLE "import_batch"/i);

  assert.doesNotMatch(sqlText, /DROP TRIGGER|CREATE TRIGGER|memory_check_graphs|memory_register_subtype/i);

  const entry21 = journal.entries.find((e) => e.idx === 21);
  assert.ok(entry21, "journal must include idx 21");
  assert.equal(entry21.tag, "0021_two_tier_attention_and_import");
});

// 2. Export Catalog Registration (v7 + v6 backwards compatibility)
test("validateExportCatalog accepts import_batch (v7), enforces prerequisite specimen table, and preserves v6", async () => {
  const baseTables = lib.EXPORT_TABLES.map((name) => ({
    name,
    primaryKey: ["id"],
    columns: [
      { name: "id", type: "uuid", nullable: false },
      ...(name === "person" ? [{ name: "profile_url", type: "text", nullable: true }] : []),
    ],
  }));

  const v6Catalog = [
    ...baseTables,
    ...lib.EXPORT_WALK_CATALOG,
    lib.EXPORT_INDEX_RECEIPT_CATALOG,
    ...lib.EXPORT_MEDIA_CATALOG,
    lib.EXPORT_SPECIMEN_CATALOG,
  ];
  const v7Catalog = [...v6Catalog, lib.EXPORT_IMPORT_CATALOG];

  const validatedV6 = lib.validateExportCatalog(v6Catalog);
  assert.equal(validatedV6.some((t) => t.name === "import_batch"), false);

  const validatedV7 = lib.validateExportCatalog(v7Catalog);
  assert.equal(validatedV7.some((t) => t.name === "import_batch"), true);

  // Reject import_batch if capture_specimen is missing
  const brokenCatalog = v7Catalog.filter((t) => t.name !== "capture_specimen");
  assert.throws(() => lib.validateExportCatalog(brokenCatalog), /EXPORT_SCHEMA_UNREVIEWED/);

  // Verify buildMemoryExport emits version 7 / schemaTag 0021-two-tier-import-v1
  const exported = await lib.buildMemoryExport({
    async transaction(work) {
      return work({
        capturedAt: async () => "2026-12-23T08:00:00.000Z",
        catalog: async () => v7Catalog,
        async *rows() {},
      });
    },
  });
  assert.equal(exported.version, 7);
  assert.equal(exported.schemaTag, "0021-two-tier-import-v1");
});

// 3. Two-Tier Isolation & Bounded Secondary Dormant Search
test("primary retrieval, Walk, City eligibility, and semantic search gate on attention_tier='stamped' while searchDormantArchive queries dormant", async () => {
  const eligibilitySrc = read("lib/memory/eligibility.ts");
  const readerSrc = read("lib/retrieval/postgres-reader.ts");
  const walkSrc = read("lib/walk/postgres-contextual.ts");
  const semanticSrc = read("lib/retrieval/postgres-semantic.ts");

  assert.match(eligibilitySrc, /active_person_ref\.attention_tier = 'stamped'/);
  assert.match(eligibilitySrc, /active_artifact_ref\.attention_tier = 'stamped'/);
  assert.match(readerSrc, /r\.attention_tier = 'stamped'/);
  assert.match(readerSrc, /s\.attention_tier = 'stamped'/);
  assert.match(walkSrc, /r\.attention_tier='stamped'/);
  assert.match(semanticSrc, /r\.attention_tier = 'stamped'/);

  // Behavioral test for searchDormantArchive: HNSW + lexical fallback strictly on attention_tier='dormant'
  const seenQueries = [];
  const mockSql = makeSqlMock((query) => {
    seenQueries.push(query);
    if (query.includes("from public.person p") && query.includes("profile_embedding <=>")) {
      return [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Clara Moreau",
          headline: "Mechanical Engineer -> Spatial AI",
          profileUrl: "https://www.linkedin.com/in/clara-moreau/",
          similarity: 0.84,
        },
      ];
    }
    if (query.includes("from public.artifact a") && query.includes("item_embedding <=>")) {
      return [];
    }
    if (query.includes("from public.artifact a") && query.includes("ilike")) {
      return [
        {
          id: "22222222-2222-4222-8222-222222222222",
          bodyText: "Spatial AI interfaces and tactile physics notes",
          authorHeadline: "Guido Rosso",
          sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7100000000000000001/",
        },
      ];
    }
    return [];
  });

  const hits = await lib.searchDormantArchive(mockSql, "spatial ai", {
    limit: 5,
    embedQuery: async () => unitVec(3),
  });

  assert.equal(hits.length, 2);
  assert.equal(hits[0].kind, "person");
  assert.equal(hits[0].matchBasis, "semantic");
  assert.equal(hits[1].kind, "artifact");
  assert.equal(hits[1].matchBasis, "lexical");
  const selectQueries = seenQueries.filter((q) => q.startsWith("select "));
  assert.ok(selectQueries.length >= 2);
  assert.ok(selectQueries.every((q) => q.includes("attention_tier = 'dormant'")));
  assert.ok(selectQueries.every((q) => q.includes("limit")));
});

// 4. Multi-Author Platform Diversity Cap Fix
test("applyDeterministicDiversity does not cap unrelated LinkedIn posts at 2, while preserving authorId and single-publisher domain caps", () => {
  const makeItem = (id, score, { authorId, sourceDomain } = {}) => ({
    score,
    candidate: {
      id,
      kind: "artifact",
      authorId,
      sourceDomain,
      evidence: [],
    },
  });

  // 5 LinkedIn posts without authorId -> all 5 survive (previously crushed to 2)
  const unattributedLinkedin = [1, 2, 3, 4, 5].map((n) =>
    makeItem(`li-${n}`, 0.9 - n * 0.01, { sourceDomain: "linkedin.com" }),
  );
  const keptUnattributed = lib.applyDeterministicDiversity(unattributedLinkedin);
  assert.equal(keptUnattributed.length, 5);

  // 4 LinkedIn posts by 4 distinct authors -> all 4 survive
  const multiAuthorLinkedin = [1, 2, 3, 4].map((n) =>
    makeItem(`lia-${n}`, 0.9 - n * 0.01, { authorId: `author-${n}`, sourceDomain: "linkedin.com" }),
  );
  const keptMultiAuthor = lib.applyDeterministicDiversity(multiAuthorLinkedin);
  assert.equal(keptMultiAuthor.length, 4);

  // 3 LinkedIn posts by the SAME author -> capped at 2
  const sameAuthorLinkedin = [1, 2, 3].map((n) =>
    makeItem(`same-${n}`, 0.9 - n * 0.01, { authorId: "author-1", sourceDomain: "linkedin.com" }),
  );
  assert.equal(lib.applyDeterministicDiversity(sameAuthorLinkedin).length, 2);

  // 3 articles from the same single-publisher domain -> still capped at 2
  const sameBlog = [1, 2, 3].map((n) =>
    makeItem(`blog-${n}`, 0.9 - n * 0.01, { sourceDomain: "stripe.com" }),
  );
  assert.equal(lib.applyDeterministicDiversity(sameBlog).length, 2);
});

// 5. Dormant -> Stamped Promotion Helper & Capture/Note Hooks
test("promoteToStamped promotes dormant rows idempotently and is wired into capture resolution and note authoring", async () => {
  const tiers = new Map([["11111111-1111-4111-8111-111111111111", "dormant"]]);
  const insertedObservations = [];

  const mockSql = makeSqlMock((query, values) => {
    if (query.startsWith("select r.id, r.kind, r.attention_tier")) {
      const id = values[0];
      const tier = tiers.get(id);
      return tier ? [{ id, kind: "person", attentionTier: tier }] : [];
    }
    if (query.startsWith("update public.object_ref set attention_tier = 'stamped'")) {
      const [promotedAt, id] = values;
      if (tiers.get(id) === "dormant") {
        tiers.set(id, "stamped");
        return [{ id, kind: "person", promotedAt: promotedAt.toISOString() }];
      }
      return [];
    }
    if (query.startsWith("insert into public.observation")) {
      insertedObservations.push(values);
      return [];
    }
    return [];
  });

  const first = await lib.promoteMemoryWithOptionalNote(mockSql, {
    objectId: "11111111-1111-4111-8111-111111111111",
    reasonForNoticing: "Met at Paris spatial computing salon",
    promotedAt: new Date("2026-12-23T08:00:00Z"),
  });
  assert.equal(first.exists, true);
  assert.equal(first.promoted, true);
  assert.ok(first.observationId);
  assert.equal(insertedObservations.length, 1);
  assert.equal(tiers.get("11111111-1111-4111-8111-111111111111"), "stamped");

  // Second call is an idempotent no-op
  const second = await lib.promoteToStamped(mockSql, "11111111-1111-4111-8111-111111111111");
  assert.equal(second.promoted, false);

  // Verify wired hooks exist in both writers
  assert.match(read("lib/capture/postgres-source.ts"), /promoteToStamped/);
  assert.match(read("lib/notes/postgres-authoring.ts"), /promoteToStamped/);
});

// 6. RFC-4180 Connections.csv Parser
test("parseConnectionsCsv skips LinkedIn 3-line preamble, handles BOM/quotes/commas, normalizes URLs, and deduplicates", () => {
  const sampleCsv =
    "\uFEFFNotes:\r\n" +
    '"When exporting your connection data, you may notice that some email addresses are missing."\r\n' +
    "\r\n" +
    "First Name,Last Name,URL,Email Address,Company,Position,Connected On\r\n" +
    'Elena,Vance,https://www.linkedin.com/in/Elena-Vance/?trk=public,,"Atelier, Paris","Principal ""Spatial"" Architect",14 Aug 2024\r\n' +
    "Elena,Vance,http://linkedin.com/in/elena-vance,,Atelier Paris,Architect,14 Aug 2024\r\n" +
    "Marco,Rossi,https://www.linkedin.com/in/marco-rossi/,,Rive,Creative Developer,02 Oct 2025\r\n" +
    ",,https://www.linkedin.com/in/no-name/,,,,01 Jan 2025\r\n";

  const parsed = lib.parseConnectionsCsv(sampleCsv);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.duplicatesInFile, 1);
  assert.equal(parsed.errors.length, 1);
  assert.equal(parsed.errors[0].reason, "missing_person_name");

  assert.equal(parsed.rows[0].fullName, "Elena Vance");
  assert.equal(parsed.rows[0].profileUrl, "https://www.linkedin.com/in/elena-vance/");
  assert.equal(parsed.rows[0].company, "Atelier, Paris");
  assert.equal(parsed.rows[0].position, 'Principal "Spatial" Architect');
  assert.equal(parsed.rows[0].connectedOn?.toISOString().slice(0, 10), "2024-08-14");
});

// 7. Chunked Connections.csv Importer (Zero Encounters, Dormant Tier, Never Downgrades Stamped)
test("importConnectionsCsv chunks transactions, sets dormant tier, creates zero encounters, and never downgrades stamped people", async () => {
  const objectRefs = new Map([["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", { kind: "person", tier: "stamped" }]]);
  const people = new Map([
    [
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", profileUrl: "https://www.linkedin.com/in/existing-stamped/", headline: "Existing" },
    ],
  ]);
  const identities = new Map();
  const orgs = new Map();
  const roles = [];
  const encounters = [];
  let txCount = 0;

  const mockConn = makeSqlMock((query, values) => {
    if (query.startsWith("select i.object_id")) {
      const key = `${values[0]}:${values[1]}:${values[2]}`;
      return identities.has(key) ? [{ objectId: identities.get(key) }] : [];
    }
    if (query.startsWith("select id from public.person where lower(profile_url)")) {
      const [url1, url2] = values;
      for (const p of people.values()) {
        if (p.profileUrl.toLowerCase() === url1 || p.profileUrl.toLowerCase() === url2) return [{ id: p.id }];
      }
      return [];
    }
    if (query.startsWith("select id from public.organisation where slug")) {
      const slug = values[0];
      return orgs.has(slug) ? [{ id: orgs.get(slug) }] : [];
    }
    if (query.startsWith("insert into public.object_ref")) {
      objectRefs.set(values[0], { kind: query.includes("'organisation'") ? "organisation" : "person", tier: "dormant" });
      return [];
    }
    if (query.startsWith("insert into public.person")) {
      people.set(values[0], { id: values[0], profileUrl: values[1], name: values[2], headline: values[3] });
      return [];
    }
    if (query.startsWith("insert into public.source_identity")) {
      identities.set(`${values[1]}:${values[2]}:${values[3]}`, values[0]);
      return [];
    }
    if (query.startsWith("insert into public.organisation")) {
      orgs.set(values[1], values[0]);
      return [];
    }
    if (query.startsWith("insert into public.role")) {
      roles.push(values);
      return [];
    }
    if (query.includes("into public.encounter")) {
      encounters.push(values);
      return [];
    }
    return [];
  });
  mockConn.begin = async (work) => {
    txCount++;
    return work(mockConn);
  };

  const csv = [
    "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
    "Stamped,User,https://www.linkedin.com/in/existing-stamped/,,Acme,Founder,01 Jan 2024",
    "Ada,Lovelace,https://www.linkedin.com/in/ada-lovelace/,,Analytical Engine,Mathematician,10 Feb 2024",
    "Alan,Turing,https://www.linkedin.com/in/alan-turing/,,Bletchley,Researcher,12 Mar 2024",
    "Grace,Hopper,https://www.linkedin.com/in/grace-hopper/,,Navy,Rear Admiral,15 Apr 2024",
  ].join("\n");

  const firstRun = await lib.importConnectionsCsv(mockConn, csv, { chunkSize: 2, fileName: "Connections.csv" });
  assert.equal(firstRun.status, "completed");
  assert.equal(firstRun.insertedCount, 3);
  assert.equal(firstRun.skippedCount, 1);
  assert.equal(firstRun.chunksProcessed, 2);
  assert.equal(txCount, 2);
  assert.equal(encounters.length, 0);
  assert.equal(roles.length, 3);
  assert.equal(objectRefs.get("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa").tier, "stamped");

  // Re-running the same CSV is 100% idempotent
  const secondRun = await lib.importConnectionsCsv(mockConn, csv, { chunkSize: 2 });
  assert.equal(secondRun.insertedCount, 0);
  assert.equal(secondRun.skippedCount, 4);
});

// 8. Saved Posts Importer & capture-source-v1 Parity
test("resolveSavedPostIdentity matches captureSourcePlan keys 1:1 and importSavedPosts is chunked and idempotent", async () => {
  const urn = "urn:li:activity:7234567890123456789";
  const resolved = lib.resolveSavedPostIdentity({
    urn,
    sourceUrl: `https://www.linkedin.com/feed/update/${urn}/`,
  });
  assert.ok(resolved);

  const livePlan = lib.captureSourcePlan(
    {
      adapterId: "linkedin",
      kind: "social_post",
      sourceUrl: `https://www.linkedin.com/feed/update/${urn}/`,
      urn,
      html: `<article data-urn="${urn}"><p>Hello</p></article>`,
      capturedAt: "2026-12-23T00:00:00.000Z",
      extensionVersion: "0.3.1",
      reasonForNoticing: null,
    },
    "99999999-9999-4999-8999-999999999999",
  );

  assert.equal(resolved.adapterId, livePlan.adapterId);
  assert.equal(resolved.type, livePlan.type);
  assert.equal(resolved.identityKind, livePlan.identityKind);
  assert.equal(resolved.externalKey, livePlan.externalKey);
  assert.equal(resolved.sourceUrl, livePlan.sourceUrl);
  assert.equal(resolved.migrationKey, livePlan.migrationKey);

  // Test chunked dormant import + replay idempotency
  const identities = new Map();
  const artifacts = new Map();
  const objectRefs = new Map();
  const encounters = [];

  const mockConn = makeSqlMock((query, values) => {
    if (query.startsWith("select object_id")) {
      const key = `${values[0]}:${values[1]}:${values[2]}`;
      return identities.has(key) ? [{ objectId: identities.get(key) }] : [];
    }
    if (query.startsWith("select id from public.artifact")) {
      const migrationKey = values[0];
      return artifacts.has(migrationKey) ? [{ id: artifacts.get(migrationKey) }] : [];
    }
    if (query.startsWith("insert into public.object_ref")) {
      objectRefs.set(values[0], "dormant");
      return [];
    }
    if (query.startsWith("insert into public.artifact")) {
      artifacts.set(values[4], values[0]);
      return [];
    }
    if (query.startsWith("insert into public.source_identity")) {
      identities.set(`${values[1]}:${values[2]}:${values[3]}`, values[0]);
      return [];
    }
    if (query.includes("into public.encounter")) {
      encounters.push(values);
      return [];
    }
    return [];
  });

  const payload = [
    {
      urn,
      sourceUrl: `https://www.linkedin.com/feed/update/${urn}/`,
      authorName: "Guido Rosso",
      authorHeadline: "Co-founder at Rive",
      bodyText: "Rive City dynamic vector graphics and 3D state machines.",
      hashtags: ["#Rive", "3D"],
    },
    {
      sourceUrl: "https://example.com/essays/spatial-interfaces",
      bodyText: "Essay on calm spatial interfaces and archival memory.",
    },
  ];

  const run1 = await lib.importSavedPosts(mockConn, payload, { chunkSize: 1 });
  assert.equal(run1.status, "completed");
  assert.equal(run1.insertedCount, 2);
  assert.equal(run1.chunksProcessed, 2);
  assert.equal(encounters.length, 0);
  assert.equal([...objectRefs.values()].every((t) => t === "dormant"), true);

  const run2 = await lib.importSavedPosts(mockConn, payload, { chunkSize: 1 });
  assert.equal(run2.insertedCount, 0);
  assert.equal(run2.skippedCount, 2);
});

// 9. Retry-After, RPM Pacer & Batched Dormant Embedding Worker
test("parseRetryAfterMs, createRpmPacer, and runDormantBatchEmbed batch, pace, and halt cleanly on PerDay quota", async () => {
  assert.equal(lib.parseRetryAfterMs("12"), 12_000);
  assert.equal(lib.parseRetryAfterMs("120"), 60_000);
  assert.equal(lib.parseRetryAfterMs("Wed, 23 Dec 2026 08:00:10 GMT", Date.parse("Wed, 23 Dec 2026 08:00:00 GMT")), 10_000);
  assert.equal(lib.isDailyQuotaError(new Error("HTTP 429 Quota exceeded PerDay")), true);
  assert.equal(lib.isDailyQuotaError(new Error("HTTP 429 PerMinute")), false);

  let fakeNow = 1_000;
  const sleeps = [];
  const pacer = lib.createRpmPacer(30, {
    now: () => fakeNow,
    sleep: async (ms) => {
      sleeps.push(ms);
      fakeNow += ms;
    },
  });
  assert.equal(await pacer.waitTurn(), 0);
  fakeNow += 500;
  assert.equal(await pacer.waitTurn(), 1500);
  assert.deepEqual(sleeps, [1500]);

  // Simulate 3 dormant people across 2 batches (batchSize=2) where batch 2 hits PerDay quota
  const dormantPeople = [
    { id: "00000000-0000-4000-8000-000000000001", name: "Alice", headline: "AI Engineer", location: "Paris", roleTitle: null, organisationName: null, embedded: false },
    { id: "00000000-0000-4000-8000-000000000002", name: "Bob", headline: "Design Engineer", location: null, roleTitle: "Lead", organisationName: "Rive", embedded: false },
    { id: "00000000-0000-4000-8000-000000000003", name: "Cara", headline: "Robotics", location: null, roleTitle: null, organisationName: null, embedded: false },
  ];

  const mockConn = makeSqlMock((query, values) => {
    if (query.includes("from public.person p") && query.includes("profile_embedding is null")) {
      const [afterId, limit] = values;
      return dormantPeople.filter((p) => !p.embedded && p.id > afterId).slice(0, limit);
    }
    if (query.startsWith("update public.person set profile_embedding")) {
      const id = values[2];
      const match = dormantPeople.find((p) => p.id === id);
      if (match) match.embedded = true;
      return [];
    }
    return [];
  });

  let callNumber = 0;
  const batchSizesSeen = [];
  const result = await lib.runDormantBatchEmbed(mockConn, {
    target: "person",
    batchSize: 2,
    requestsPerMinute: 60,
    now: () => fakeNow,
    sleep: async (ms) => {
      fakeNow += ms;
    },
    embedFn: async (texts) => {
      callNumber++;
      batchSizesSeen.push(texts.length);
      if (callNumber === 2) {
        throw new Error("Gemini failed: HTTP 429 Quota exceeded for metric: EmbedContentPerDay");
      }
      return texts.map((_, idx) => unitVec(idx + 1));
    },
  });

  assert.deepEqual(batchSizesSeen, [2, 1]);
  assert.equal(result.stoppedReason, "daily_quota_exhausted");
  assert.equal(result.embeddedPeople, 2);
  assert.equal(result.batchesExecuted, 1);
  assert.equal(result.resumeCursor.personAfterId, "00000000-0000-4000-8000-000000000002");
});
