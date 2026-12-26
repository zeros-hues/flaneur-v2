// Unit tests for Settings Archive & Import UX, v2 batch metadata, stale-batch detection,
// preview parsing (Connections.csv, Saved Posts JSON/JSONL, Saved_Items.csv),
// chunked resume from last_cursor, and Direction A hard locks.
import assert from "node:assert/strict";
import * as esbuild from "esbuild";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const cacheDir = resolve(ROOT, "node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });

async function loadModule(entryPoint, outName) {
  const outfile = resolve(cacheDir, outName);
  await esbuild.build({
    entryPoints: [entryPoint],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    tsconfig: resolve(ROOT, "tsconfig.json"),
    logLevel: "error",
  });
  return import(pathToFileURL(outfile).href);
}

const metaLib = await loadModule("lib/import/job-metadata.ts", "test-job-metadata.mjs");
const runnerLib = await loadModule("lib/import/job-runner.ts", "test-job-runner.mjs");

test("buildImportBatchSnapshot detects legacy stuck RUNNING batches as stale INTERRUPTED with clear recovery", () => {
  const nowMs = Date.parse("2026-12-26T08:00:00.000Z");
  const snap = metaLib.buildImportBatchSnapshot(
    {
      id: "11111111-1111-4111-8111-111111111111",
      sourceKind: "linkedin_connections_csv",
      fileName: "Connections.csv",
      status: "running",
      totalRows: 3253,
      insertedCount: 200,
      skippedCount: 240,
      errorCount: 26,
      lastCursor: 440,
      errorSummary: [{ row: 344, reason: "missing_person_name" }],
      startedAt: new Date("2026-12-25T08:00:00.000Z"),
      finishedAt: null,
    },
    { nowMs, stagedFileExists: false, runningInMemory: false },
  );

  assert.equal(snap.isStale, true);
  assert.equal(snap.displayStatus, "INTERRUPTED");
  assert.equal(snap.stage, "interrupted");
  assert.equal(snap.canDismissStale, true);
  assert.equal(snap.canResume, false);
  assert.equal(snap.startedLabel, "DEC 25, 2026");
  assert.equal(snap.errors[0].label, "Contact row had no name");
});

test("buildImportBatchSnapshot tracks active v2 heartbeat, rate-limit countdown, and resume/retry actions", () => {
  const nowMs = Date.parse("2026-12-26T08:05:00.000Z");

  // Active job with fresh heartbeat
  const active = metaLib.buildImportBatchSnapshot(
    {
      id: "22222222-2222-4222-8222-222222222222",
      sourceKind: "linkedin_connections_csv",
      fileName: "Connections.csv",
      status: "running",
      totalRows: 100,
      insertedCount: 50,
      skippedCount: 0,
      errorCount: 0,
      lastCursor: 50,
      errorSummary: {
        v: 2,
        subKind: "connections_csv",
        stage: "writing_dormant",
        currentTask: "Writing dormant contacts, chunk 2 of 4",
        heartbeatAt: "2026-12-26T08:04:45.000Z",
        processedRows: 50,
        hydratedCount: 0,
        embeddedCount: 0,
        failedCount: 0,
        rateLimitUntil: null,
        failureReason: null,
        canResume: true,
        errors: [],
      },
      startedAt: new Date("2026-12-26T08:04:00.000Z"),
      finishedAt: null,
    },
    { nowMs, stagedFileExists: true, runningInMemory: true },
  );

  assert.equal(active.isActive, true);
  assert.equal(active.isStale, false);
  assert.equal(active.displayStatus, "RUNNING");
  assert.equal(active.canPause, true);
  assert.ok(active.progressPercent >= 30 && active.progressPercent <= 72);

  // Stale v2 job (> 90s heartbeat gap) with staged payload available -> canResume = true
  const stale = metaLib.buildImportBatchSnapshot(
    {
      id: "33333333-3333-4333-8333-333333333333",
      sourceKind: "linkedin_saved_posts_json",
      fileName: "Saved_Items.csv",
      status: "running",
      totalRows: 250,
      insertedCount: 80,
      skippedCount: 10,
      errorCount: 2,
      lastCursor: 92,
      errorSummary: {
        v: 2,
        subKind: "saved_items_csv",
        stage: "writing_dormant",
        currentTask: "Hydrating public posts",
        heartbeatAt: "2026-12-26T08:02:00.000Z",
        processedRows: 92,
        hydratedCount: 80,
        embeddedCount: 0,
        failedCount: 2,
        rateLimitUntil: null,
        failureReason: null,
        canResume: true,
        errors: [],
      },
      startedAt: new Date("2026-12-26T08:00:00.000Z"),
      finishedAt: null,
    },
    { nowMs, stagedFileExists: true, runningInMemory: false },
  );

  assert.equal(stale.isStale, true);
  assert.equal(stale.displayStatus, "INTERRUPTED");
  assert.equal(stale.canResume, true);

  // Rate-limited batch with future countdown
  const rateLimited = metaLib.buildImportBatchSnapshot(
    {
      id: "44444444-4444-4444-8444-444444444444",
      sourceKind: "linkedin_saved_posts_json",
      fileName: "Dormant Search Indexing",
      status: "running",
      totalRows: 454,
      insertedCount: 0,
      skippedCount: 0,
      errorCount: 0,
      lastCursor: 180,
      errorSummary: {
        v: 2,
        subKind: "embed_remaining",
        stage: "paused_rate_limit",
        currentTask: "",
        heartbeatAt: "2026-12-26T08:04:55.000Z",
        processedRows: 180,
        hydratedCount: 0,
        embeddedCount: 180,
        failedCount: 0,
        rateLimitUntil: "2026-12-26T08:05:30.000Z",
        failureReason: null,
        canResume: true,
        errors: [],
      },
      startedAt: new Date("2026-12-26T08:00:00.000Z"),
      finishedAt: null,
    },
    { nowMs, stagedFileExists: false, runningInMemory: false },
  );

  assert.equal(rateLimited.displayStatus, "RATE LIMITED");
  assert.equal(rateLimited.rateLimitSecondsRemaining, 30);
  assert.equal(rateLimited.canResume, true);
});

test("buildImportPreview parses Connections.csv, Saved Posts JSONL, and Saved_Items.csv with sample rows and warning groups", () => {
  const csv = [
    "First Name,Last Name,URL,Email Address,Company,Position,Connected On",
    "Elena,Vance,https://www.linkedin.com/in/elena-vance/,,Atelier,Architect,14 Aug 2024",
    ",,https://www.linkedin.com/in/no-name/,,,,01 Jan 2025",
  ].join("\n");
  const conn = runnerLib.buildImportPreview({
    subKind: "connections_csv",
    fileName: "Connections.csv",
    rawText: csv,
  });
  assert.equal(conn.preview.totalReady, 1);
  assert.equal(conn.preview.invalidCount, 1);
  assert.equal(conn.preview.sampleRows[0].primary, "Elena Vance");
  assert.equal(conn.preview.warningGroups[0].label, "Contact row had no name");

  // JSONL hydrator output
  const jsonl = [
    JSON.stringify({
      urn: "urn:li:activity:7541223554189742080",
      status: "hydrated",
      item: {
        urn: "urn:li:activity:7541223554189742080",
        sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
        authorName: "Chen Sun",
        bodyText: "Holiday gift from Google DeepMind with sealed argon vial.",
        savedAt: "2026-12-24T01:58:56.000Z",
      },
    }),
    JSON.stringify({ urn: "urn:li:activity:7541223554189742081", status: "not_found" }),
  ].join("\n");
  const posts = runnerLib.buildImportPreview({
    subKind: "saved_posts_json",
    fileName: "saved-posts-hydrate.jsonl",
    rawText: jsonl,
  });
  assert.equal(posts.preview.totalReady, 1);
  assert.equal(posts.preview.sampleRows[0].primary, "Chen Sun");

  // Saved_Items.csv
  const savedItems = [
    "savedItem,CreatedTime",
    "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080,2026-12-24 01:58:56",
    "https://www.linkedin.com/feed/update/urn:li:activity:6720364683209134080,2020-10-10 13:35:10",
  ].join("\n");
  const itemsPreview = runnerLib.buildImportPreview({
    subKind: "saved_items_csv",
    fileName: "Saved_Items.csv",
    rawText: savedItems,
  });
  assert.equal(itemsPreview.preview.totalReady, 2);
  assert.equal(itemsPreview.preview.byYear["2026"], 1);
  assert.equal(itemsPreview.preview.byYear["2020"], 1);
});

test("runImportJob resumes a staged Connections batch cleanly from last_cursor without re-inserting earlier rows", async () => {
  const batchId = "55555555-5555-4555-8555-555555555555";
  const staged = {
    subKind: "connections_csv",
    rows: [
      {
        rowNumber: 2,
        firstName: "Ada",
        lastName: "Lovelace",
        fullName: "Ada Lovelace",
        profileUrl: "https://www.linkedin.com/in/ada-lovelace/",
        company: "Engine",
        position: "Mathematician",
        headline: "Mathematician at Engine",
        connectedOnIso: "2024-02-10T00:00:00.000Z",
        identityKind: "csv_connection_url_sha256_v1",
        externalKey: "a".repeat(64),
      },
      {
        rowNumber: 3,
        firstName: "Alan",
        lastName: "Turing",
        fullName: "Alan Turing",
        profileUrl: "https://www.linkedin.com/in/alan-turing/",
        company: "Bletchley",
        position: "Researcher",
        headline: "Researcher at Bletchley",
        connectedOnIso: "2024-03-12T00:00:00.000Z",
        identityKind: "csv_connection_url_sha256_v1",
        externalKey: "b".repeat(64),
      },
    ],
    parseErrors: [],
    runEmbedAfter: false,
  };
  runnerLib.writeStagedJobPayload(batchId, staged);

  const insertedNames = [];
  let finalRow = {
    id: batchId,
    sourceKind: "linkedin_connections_csv",
    fileName: "Connections.csv",
    status: "running",
    totalRows: 2,
    insertedCount: 1,
    skippedCount: 0,
    errorCount: 0,
    lastCursor: 1, // Row 0 (Ada) already processed before interruption!
    errorSummary: {
      v: 2,
      subKind: "connections_csv",
      stage: "writing_dormant",
      currentTask: "Resuming",
      heartbeatAt: "2026-12-26T08:00:00.000Z",
      processedRows: 1,
      hydratedCount: 0,
      embeddedCount: 0,
      failedCount: 0,
      rateLimitUntil: null,
      failureReason: null,
      canResume: true,
      errors: [],
    },
    startedAt: new Date("2026-12-26T08:00:00.000Z"),
    finishedAt: null,
  };

  const mockSql = Object.assign(
    async (strings, ...values) => {
      const q = strings.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
      if (q.startsWith("select id, source_kind")) return [finalRow];
      if (q.startsWith("update public.import_batch")) {
        if (values[0]) finalRow.status = values[0];
        if (typeof values[2] === "number") finalRow.insertedCount = values[2];
        if (typeof values[3] === "number") finalRow.skippedCount = values[3];
        if (typeof values[5] === "number") finalRow.lastCursor = values[5];
        if (typeof values[6] === "string") finalRow.errorSummary = JSON.parse(values[6]);
        return [];
      }
      if (q.startsWith("insert into public.person")) {
        insertedNames.push(values[2]);
        return [];
      }
      return [];
    },
    {
      async begin(fn) {
        return fn(mockSql);
      },
    },
  );

  await runnerLib.runImportJob(mockSql, batchId);

  // Only Alan Turing (index 1) was written because lastCursor started at 1
  assert.deepEqual(insertedNames, ["Alan Turing"]);
  assert.equal(finalRow.status, "completed");
  assert.equal(finalRow.insertedCount, 2);
  assert.equal(finalRow.lastCursor, 2);
  assert.equal(runnerLib.hasStagedJobPayload(batchId), false);
});

test("Settings and ArchiveImportWorkspace enforce Direction A hard locks (zero shadows, zero em dashes, non-blue focus, reduced motion)", () => {
  const settingsCss = read("components/settings/settings.css");
  const settingsTsx = read("components/settings/Settings.tsx");
  const workspaceTsx = read("components/settings/ArchiveImportWorkspace.tsx");
  const settingsPageTsx = read("app/settings/page.tsx");

  assert.doesNotMatch(settingsCss, /box-shadow\s*:/i);
  assert.doesNotMatch(settingsCss, /drop-shadow\s*\(/i);
  assert.match(settingsCss, /:focus-visible/);
  assert.match(settingsCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(settingsCss, /\[data-motion="reduce"\]/);

  // Zero em dashes in user-facing JSX/TSX files
  assert.doesNotMatch(settingsTsx, /—/);
  assert.doesNotMatch(workspaceTsx, /—/);
  assert.doesNotMatch(settingsPageTsx, /—/);

  // Verify URL-synced tab and server-side job endpoints wired cleanly
  assert.match(settingsTsx, /\?tab=archive/);
  assert.match(workspaceTsx, /\/api\/import\/preview/);
  assert.match(workspaceTsx, /\/api\/import\/jobs/);
  assert.match(workspaceTsx, /You can close or refresh this page safely/);
});
