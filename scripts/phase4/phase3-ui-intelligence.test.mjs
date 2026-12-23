import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/phase3-ui-intelligence.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './lib/person/view-model';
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

// 1. Person View-Model Sanitization, Date Formatting, Specimen Priority & Phase 1 Synthesis Mapping
test("buildPersonViewModel scrubs LinkedIn noise and raw ISO timestamps, prioritizes specimen portrait, and maps holistic synthesis", () => {
  const model = lib.buildPersonViewModel({
    id: "33333333-3333-4333-8333-333333333333",
    name: "(7) Elena Vance | LinkedIn",
    headline: "Computational Architect & Spatial Interfaces | LinkedIn",
    about: "Exploring tactile ink-on-paper interfaces.\n\nPreviously mechanical robotics.",
    location: "Paris, France",
    photoUrl: "https://media.licdn.com/expiring-cdn.jpg",
    profileUrl: "https://www.linkedin.com/in/elena-vance/",
    firstCapturedAt: "2026-08-14T14:22:11.000Z",
    archivedAt: null,
    attentionTier: "dormant",
    promotedAt: null,
    specimenSnapshotId: "11111111-1111-4111-8111-111111111111",
    holisticSynthesis: {
      id: "22222222-2222-4222-8222-222222222222",
      recordedAt: "2026-12-20T09:15:00.000Z",
      bodyText: "Summary",
      data: {
        who_they_are: "Bridges physical industrial craft with calm spatial software.",
        trajectory_arcs: [
          {
            arc: "Mechanical Engineering -> Spatial Interfaces",
            rationale: "Applies damped mechanical physics directly to screen gesture models.",
          },
        ],
        capability_clusters: [
          {
            cluster: "Tactile Motion Systems",
            posture: "architect",
            evidence: "Authored essays on critically damped gesture choreography.",
          },
        ],
        distinctive_edge: "Combines hardware tolerances with editorial typography.",
        recurring_themes: ["tactile paper UI", "critically damped motion"],
        evidence_refs: [],
      },
    },
    roles: [{ id: "r1", title: "Principal Architect", company: "Atelier", isCurrent: true }],
    notes: [],
    authoredNotes: [{ id: "n1", body: "Met at Palais-Royal bookshop." }],
  });

  assert.equal(model.displayName, "Elena Vance");
  assert.equal(model.subtitle, "Computational Architect & Spatial Interfaces");
  assert.equal(model.attentionTier, "dormant");
  assert.equal(model.savedDateUpper, "AUG 14, 2026");
  assert.equal(model.savedDateShort, "AUG 14");
  assert.doesNotMatch(model.portraitCaption, /\d{4}-\d{2}-\d{2}T/);
  assert.equal(model.portraitSrc, "/api/specimen/11111111-1111-4111-8111-111111111111");
  assert.match(model.slipNumber, /^№ \d{3}-[A-Z]$/);

  assert.ok(model.holisticSynthesis);
  assert.equal(model.holisticSynthesis.updatedLabel, "DEC 20, 2026");
  assert.equal(model.holisticSynthesis.trajectoryArcs.length, 1);
  assert.equal(model.holisticSynthesis.capabilityClusters[0].posture, "architect");
  assert.deepEqual(model.holisticSynthesis.recurringThemes, ["tactile paper UI", "critically damped motion"]);
});

// 2. Direction A Hard Locks & CSS Token Resolution
test("Phase 3 stylesheets enforce zero drop shadows, zero blue hover borders, and resolve all CSS vars", () => {
  const globals = read("app/globals.css");
  const personCss = read("components/person/person-broadsheet.css");
  const queryCss = read("components/query/query.css");

  for (const [name, css] of [
    ["person-broadsheet.css", personCss],
    ["query.css", queryCss],
  ]) {
    assert.doesNotMatch(css, /box-shadow\s*:/i, `${name} must have zero box-shadow`);
    assert.doesNotMatch(css, /drop-shadow\s*\(/i, `${name} must have zero drop-shadow`);
  }

  const definedVars = new Set(
    [...`${globals}\n${personCss}\n${queryCss}`.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)].map((m) => m[1]),
  );
  // next/font runtime variables set on <html>
  for (const runtimeFontVar of ["--font-lora", "--font-inter", "--font-mono", "--stagger"]) {
    definedVars.add(runtimeFontVar);
  }

  for (const [name, css] of [
    ["person-broadsheet.css", personCss],
    ["query.css", queryCss],
  ]) {
    const used = [...css.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
    const missing = used.filter((v) => !definedVars.has(v));
    assert.deepEqual(missing, [], `${name} has undefined CSS variables: ${missing.join(", ")}`);
  }
});

// 3. Media Law, Promotion Wiring & Zero Metadata Leakage
test("Phase 3 UI components enforce monochrome portrait law, wire /api/memory/[id]/promote, and leak zero backend scores", () => {
  const personBroadsheet = read("components/person/PersonBroadsheet.tsx");
  const dormantBand = read("components/query/DormantWhisperBand.tsx");
  const memoryRuntime = read("lib/query/memory-runtime.ts");

  // "Dither the World. Never the Face."
  assert.match(personBroadsheet, /<ArchivalThumbnail[\s\S]*kind="person"/);
  assert.doesNotMatch(personBroadsheet, /kind="artifact"/);

  // Wired to Phase 2 promotion route + hanko audio + reduced motion
  assert.match(dormantBand, /\/api\/memory\/\$\{encodeURIComponent\(item\.id\)\}\/promote/);
  assert.match(personBroadsheet, /\/api\/memory\/\$\{encodeURIComponent\(model\.id\)\}\/promote/);
  assert.match(dormantBand, /playHankoThud/);
  assert.match(personBroadsheet, /useReducedMotion/);

  // Zero % match or raw similarity scores leaked in UI/runtime payload
  assert.doesNotMatch(dormantBand, /%\s*match|similarity|matchBasis/i);
  assert.doesNotMatch(memoryRuntime, /score\s*:\s*hit\.score/);
});
