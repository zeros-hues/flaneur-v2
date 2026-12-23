import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/atlas-and-settings.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './lib/atlas/clusters';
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

// 1. Deterministic Object-First Quartier Clustering & Cross-Quartier Bridges
test("buildAtlasModel groups stamped people and artifacts into object-first Quartiers, scrubs noise, builds bridges, and keeps dormant counts off-map", () => {
  const model = lib.buildAtlasModel({
    people: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        name: "(7) Elena Vance | LinkedIn",
        headline: "Spatial Interfaces Architect | LinkedIn",
        location: "Paris",
        domain: "spatial_computing",
        organisation: "Atelier",
        specimenSnapshotId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        photoUrl: "https://media.licdn.com/expiring.jpg",
        concepts: ["spatial interfaces", "3d motion"],
        synthesisThemes: ["tactile paper ui"],
        savedAt: "2026-08-14T10:00:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "Guido Rosso",
        headline: "Co-founder at Rive",
        location: "San Francisco",
        domain: "creative_tools",
        organisation: "Rive",
        specimenSnapshotId: null,
        photoUrl: null,
        concepts: ["3d motion", "dynamic vector graphics"],
        synthesisThemes: [],
        savedAt: "2026-10-10T10:00:00.000Z",
      },
    ],
    artifacts: [
      {
        id: "33333333-3333-4333-8333-333333333333",
        title: "Rive City: 3D & Dynamic Vector Graphics | LinkedIn",
        authorName: "Guido Rosso",
        personId: "22222222-2222-4222-8222-222222222222",
        sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7100000000000000001/",
        specimenSnapshotId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        concepts: ["dynamic vector graphics"],
        savedAt: "2026-10-12T10:00:00.000Z",
      },
      {
        id: "44444444-4444-4444-8444-444444444444",
        title: "Unclustered Field Note",
        authorName: null,
        personId: null,
        sourceUrl: "https://example.com/field-note",
        specimenSnapshotId: null,
        concepts: [],
        savedAt: "2026-11-01T10:00:00.000Z",
      },
    ],
    dormantPeopleCount: 2800,
    dormantArtifactCount: 3100,
  });

  assert.equal(model.totals.people, 2);
  assert.equal(model.totals.artifacts, 2);
  assert.equal(model.totals.dormantPeople, 2800);
  assert.equal(model.totals.dormantArtifacts, 3100);
  assert.ok(model.quartiers.length >= 2);

  // All 4 stamped items placed across quartiers; zero dormant items placed
  const placedCount = model.quartiers.reduce((sum, q) => sum + q.items.length, 0);
  assert.equal(placedCount, 4);

  const elena = model.quartiers.flatMap((q) => q.items).find((i) => i.id === "11111111-1111-4111-8111-111111111111");
  assert.ok(elena);
  assert.equal(elena.label, "Elena Vance");
  assert.equal(elena.subtitle, "Spatial Interfaces Architect");
  assert.equal(elena.savedLabel, "AUG 2026");
  assert.equal(elena.thumbnailSrc, "/api/specimen/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");

  // Cross-quartier bridge connects Guido's artifact quartier to Guido's person quartier
  assert.ok(model.bridges.length >= 1);

  // Honest cold-start when 0 stamped items exist
  const empty = lib.buildAtlasModel({ people: [], artifacts: [], dormantPeopleCount: 120 });
  assert.equal(empty.quartiers.length, 0);
  assert.equal(empty.totals.dormantPeople, 120);
});

// 2. Strict Stamped Tier Isolation in Atlas Loader
test("lib/atlas/load.ts queries only attention_tier='stamped' objects for the map and counts dormant separately", () => {
  const loaderSrc = read("lib/atlas/load.ts");
  assert.match(loaderSrc, /r\.attention_tier = 'stamped'/);
  assert.match(loaderSrc, /r\.attention_tier = 'dormant'/);
  assert.match(loaderSrc, /limit 500/);
});

// 3. Direction A Hard Locks & CSS Token Resolution for Atlas & Settings
test("Atlas and Settings stylesheets enforce zero drop shadows and resolve all CSS variables", () => {
  const globals = read("app/globals.css");
  const atlasCss = read("components/atlas/atlas.css");
  const settingsCss = read("components/settings/settings.css");

  for (const [name, css] of [
    ["atlas.css", atlasCss],
    ["settings.css", settingsCss],
  ]) {
    assert.doesNotMatch(css, /box-shadow\s*:/i, `${name} must have zero box-shadow`);
    assert.doesNotMatch(css, /drop-shadow\s*\(/i, `${name} must have zero drop-shadow`);
  }

  const definedVars = new Set(
    [...`${globals}\n${atlasCss}\n${settingsCss}`.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((m) => m[1]),
  );
  for (const runtimeVar of ["--font-lora", "--font-inter", "--font-mono"]) {
    definedVars.add(runtimeVar);
  }

  for (const [name, css] of [
    ["atlas.css", atlasCss],
    ["settings.css", settingsCss],
  ]) {
    const used = [...css.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    const missing = used.filter((v) => !definedVars.has(v));
    assert.deepEqual(missing, [], `${name} has undefined CSS variables: ${missing.join(", ")}`);
  }
});

// 4. Component Wiring Contracts (Atlas Map + Settings Connections Importer + Export v2-v9)
test("Atlas reuses OpenFreeMap Paris cartography & ArchivalThumbnail; Settings wires dryRun+commit CSV import & v2-v9 export", () => {
  const atlasCanvas = read("components/atlas/AtlasMapCanvas.tsx");
  const atlasView = read("components/atlas/AtlasView.tsx");
  const importPanel = read("components/settings/ConnectionsImportPanel.tsx");
  const notebookExport = read("components/settings/NotebookExport.tsx");

  assert.match(atlasCanvas, /fetchOpenFreeMapParis/);
  assert.match(atlasView, /<ArchivalThumbnail[\s\S]*kind=\{item\.kind\}/);
  assert.match(atlasView, /<HankoSeal code="03"/);
  assert.match(atlasView, /ArrowRight/);

  assert.match(importPanel, /\/api\/import\/connections/);
  assert.match(importPanel, /dryRun:\s*true/);
  assert.match(importPanel, /dryRun:\s*false/);
  assert.match(importPanel, /<HankoSeal code="04"/);
  assert.match(importPanel, /playHankoThud/);

  assert.match(notebookExport, /flaneur-memory-v\[2-9\]/);
});
