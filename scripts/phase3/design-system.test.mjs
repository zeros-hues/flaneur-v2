import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

function hexToRgb(hex) {
  const clean = hex.trim().replace(/^#/, "");
  assert.equal(clean.length, 6, `Expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractCssVarHex(css, name) {
  const match = css.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  assert.ok(match, `Missing hex CSS variable ${name}`);
  return match[1];
}

const bundle = await build({
  stdin: {
    contents: `
      export * from './lib/provenance/descriptor';
      export * from './lib/motion/tokens';
      export * from './lib/street/dossier';
      export * from './lib/walk/folio';
      export * from './lib/artifact/view-model';
    `,
    resolveDir: ROOT,
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  packages: "external",
});

const designLib = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

test("app/globals.css Direction A Field Dossier Luminous Edition palette meets contrast and token contracts on --paper", () => {
  const css = read("app/globals.css");
  const paper = extractCssVarHex(css, "--paper");
  const linen = extractCssVarHex(css, "--linen");
  const ink = extractCssVarHex(css, "--ink");
  const inkQuiet = extractCssVarHex(css, "--ink-quiet");
  const marginText = extractCssVarHex(css, "--margin-text");
  const navActive = extractCssVarHex(css, "--nav-active");
  const inkBlue = extractCssVarHex(css, "--ink-blue");
  const highlight = extractCssVarHex(css, "--highlight");
  const signalRed = extractCssVarHex(css, "--signal-red");

  assert.equal(paper.toUpperCase(), "#FCFBF8");
  assert.equal(linen.toUpperCase(), "#F0ECE2");
  assert.equal(ink.toUpperCase(), "#1A1A1A");
  assert.equal(inkBlue.toUpperCase(), "#1B4F9C");
  assert.equal(highlight.toUpperCase(), "#FFD43B");
  assert.equal(signalRed.toUpperCase(), "#D9381E");
  assert.match(css, /--paper-ground\s*:\s*linear-gradient\(180deg,\s*#FCFBF8 0%,\s*#F8F6F0 100%\)/i);
  assert.match(css, /--surface-dossier\s*:\s*linear-gradient\(/i);

  assert.ok(contrastRatio(ink, paper) >= 15, "Primary --ink should exceed 15:1 contrast on --paper");
  assert.ok(contrastRatio(inkQuiet, paper) >= 6, "--ink-quiet should exceed 6:1 on --paper");
  assert.ok(contrastRatio(marginText, paper) >= 4.5, "--margin-text must meet WCAG AA (>= 4.5:1) on --paper");
  assert.ok(contrastRatio(navActive, paper) >= 7, "--nav-active (Archival Cobalt) must meet AAA (>= 7:1) on --paper");
  assert.ok(contrastRatio(inkBlue, paper) >= 7, "--ink-blue must meet WCAG AAA (>= 7:1) on --paper");
  assert.ok(contrastRatio(signalRed, paper) >= 3, "--signal-red (Vermilion seals/dots) must meet non-text/large AA (>= 3:1)");
});

test("all CSS var(--...) references across design-system stylesheets resolve to defined tokens", () => {
  const globals = read("app/globals.css");
  const defined = new Set([
    "--font-lora",
    "--font-inter",
    "--font-mono",
    "--fx",
    "--indent",
    "--stagger",
    "--ink-duration",
    "--ink-delay",
    "--ink-ease",
  ]);
  for (const match of globals.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
    defined.add(match[1]);
  }

  const sheets = [
    "app/globals.css",
    "app/frame.css",
    "components/provenance/provenance.css",
    "components/query/query.css",
    "components/walk/walk.css",
    "components/artifact/artifact.css",
    "components/person/person.css",
    "components/inspection/inspection.css",
    "components/city/city.css",
    "components/sheet/sheet.css",
    "components/sheet/atlas.css",
    "components/settings/settings.css",
    "components/auth/auth.css",
  ];

  const missing = [];
  for (const rel of sheets) {
    const css = read(rel);
    const localDefined = new Set(defined);
    for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
      localDefined.add(m[1]);
    }
    for (const m of css.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
      if (!localDefined.has(m[1])) {
        missing.push(`${rel}: ${m[1]}`);
      }
    }
  }
  assert.deepEqual(missing, [], `Undefined CSS custom properties found: ${missing.join(", ")}`);
});

test("Street and top nav enforce strictly flat Direction A rules: zero drop shadows, zero grid patterns, zero layout animations", () => {
  const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const queryCss = stripComments(read("components/query/query.css"));
  const frameCss = stripComments(read("app/frame.css"));
  const walkCss = stripComments(read("components/walk/walk.css"));
  const artifactCss = stripComments(read("components/artifact/artifact.css"));
  const inspectionCss = stripComments(read("components/inspection/inspection.css"));
  const globalsCss = stripComments(read("app/globals.css"));

  assert.doesNotMatch(queryCss, /\bbox-shadow\s*:/i, "The Street must have zero drop shadows");
  assert.doesNotMatch(frameCss, /\bbox-shadow\s*:/i, "Top nav must have zero drop shadows");
  assert.doesNotMatch(walkCss, /\bbox-shadow\s*:/i, "The Walk must have zero drop shadows");
  assert.doesNotMatch(artifactCss, /\bbox-shadow\s*:/i, "View Artifact must have zero drop shadows");
  assert.doesNotMatch(queryCss, /repeating-linear-gradient/i, "The Street must never render a background grid pattern");
  assert.doesNotMatch(walkCss, /repeating-linear-gradient/i, "The Walk must never render a background grid pattern");
  assert.doesNotMatch(artifactCss, /repeating-linear-gradient/i, "View Artifact must never render a background grid pattern");
  assert.doesNotMatch(queryCss, /transition\s*:[^;]*\bheight\b/i, "query.css must not animate layout height");
  assert.doesNotMatch(queryCss, /\.q__spacer\b/, "query.css must not use .q__spacer height animation");
  assert.doesNotMatch(walkCss, /grid-template-rows/i, "walk.css must not animate grid-template-rows");

  for (const [label, css] of [
    ["app/globals.css", globalsCss],
    ["components/inspection/inspection.css", inspectionCss],
  ]) {
    assert.doesNotMatch(css, /#F4EFE6/i, `${label} must not retain retired parchment hex #F4EFE6`);
    assert.doesNotMatch(css, /#C1613F/i, `${label} must not retain retired terracotta hex #C1613F`);
    assert.doesNotMatch(css, /rgba\(\s*244\s*,\s*239\s*,\s*230/i, `${label} must not retain warm parchment rgba`);
    assert.doesNotMatch(css, /rgba\(\s*255\s*,\s*252\s*,\s*246/i, `${label} must not retain warm ivory rgba`);
  }
});

test("Street dossier model sanitizes post headings, scrubs raw metadata, and wires TRAIL SYNTHESIS + cross-links", () => {
  const dossier = designLib.buildStreetDossier("3d websites", [
    {
      type: "memory",
      mode: "resurface",
      interpretation: "internal_llm_tag",
      state: "matches",
      questions: [],
      matchedTotal: 2,
      uncertainTotal: 0,
      evaluated: 10,
      items: [
        {
          id: "art-1",
          kind: "artifact",
          label: "(7) Guido Rosso • Co-founder, Rive | LinkedIn",
          uncertain: false,
          retrievalReason: { headline: "Performant 3D scroll interaction", score: 0.92, conceptBridge: "3D Motion" },
          evidence: [
            {
              id: "ev-1",
              objectId: "art-1",
              text: "(7) Rive City: 3D & Dynamic Vector Graphics in One (92% match) | LinkedIn",
              layer: "source",
              verified: true,
              provenance: { sourceUrl: "https://www.linkedin.com/posts/guidorosso_rive" },
            },
            {
              id: "ev-2",
              objectId: "art-1",
              text: "Generative UI & interactive 3d websites with Rive",
              layer: "user",
              verified: true,
            },
          ],
        },
        {
          id: "art-2",
          kind: "artifact",
          label: "Guido Rosso • Co-founder, Rive",
          uncertain: false,
          retrievalReason: { headline: "Interactive gauge", score: 0.88, conceptBridge: "3D Motion" },
          evidence: [
            {
              id: "ev-3",
              objectId: "art-2",
              text: "Rivian Instrument Cluster Built Entirely in Rive — 2026-06-14T10:22:00.000Z",
              layer: "source",
              verified: true,
              provenance: { sourceUrl: "https://www.linkedin.com/posts/guidorosso_rivian" },
            },
            {
              id: "ev-4",
              objectId: "art-2",
              text: "Nostalgic interactive games",
              layer: "user",
              verified: true,
            },
          ],
        },
      ],
    },
    {
      type: "margin",
      items: [{ concept_id: "c-1", label: "Dynamic Vector Graphics" }],
    },
  ]);

  assert.equal(dossier.discoveryCount, 2);
  assert.equal(dossier.counts.all, 2);
  assert.equal(dossier.counts.artifacts, 2);
  assert.equal(dossier.counts.people, 0);
  assert.equal(dossier.slips.length, 2);
  assert.equal(dossier.slips[0].headline, "Rive City: 3D & Dynamic Vector Graphics in One");
  assert.doesNotMatch(dossier.slips[0].headline, /\(\d+\)|\|\s*LinkedIn|%\s*match/i);
  assert.doesNotMatch(dossier.slips[1].headline, /2026-06-14T/);
  assert.equal(dossier.slips[0].who, "Guido Rosso");
  assert.equal(dossier.slips[0].whoContext, "Co-founder, Rive");
  assert.equal(dossier.slips[0].reason, "Generative UI & interactive 3d websites with Rive");
  assert.ok(dossier.slips[0].provenanceSummary.includes("User note"));
  assert.ok(dossier.slips[0].provenanceSummary.includes("LinkedIn post"));
  assert.equal(dossier.slips[0].linkedInTrail.length, 1);
  assert.equal(dossier.slips[0].linkedInTrail[0].targetSlipId, "art-2");
  assert.ok(dossier.trailSynthesis && dossier.trailSynthesis.includes("Guido Rosso"));
  assert.ok(dossier.correspondences.contextCluster.some((c) => c.label === "Dynamic Vector Graphics"));
});

test("Walk folio model enforces finite 3-stop cap, sanitizes scraped noise, and wires connected trail highlights", () => {
  const rail = designLib.formatWalkPacingRail("2026-12-21", 3);
  assert.equal(rail, "MONDAY, DEC 21 · A FINITE WALK OF THREE STOPS");

  const folios = designLib.buildWalkFolios(
    [
      {
        id: "stop-1",
        objectId: "p-1",
        kind: "person",
        label: "(7) Elena Vance • Computational Architect & Spatial Interfaces | LinkedIn",
        href: "/person/p-1",
        shown: true,
        reasons: ["From earlier saved material", "Includes your saved words"],
        evidence: [
          {
            id: "ev-u1",
            objectId: "p-1",
            text: "Met at the Palais-Royal bookshop — her thesis on tactile paper UIs stuck with me.",
            layer: "user",
            verified: true,
          },
        ],
      },
      {
        id: "stop-2",
        objectId: "a-2",
        kind: "artifact",
        label: "Guido Rosso reposted this Mike W.",
        href: "/artifact/a-2",
        shown: false,
        reasons: ["Includes your saved words"],
        evidence: [
          {
            id: "ev-s2",
            objectId: "a-2",
            text: "win and design/dev duo. Oct 10 Rive City: 3D & Dynamic Vector Graphics (94% match)",
            layer: "source",
            verified: true,
            provenance: { sourceUrl: "https://www.linkedin.com/posts/rive-city" },
          },
          {
            id: "ev-u2",
            objectId: "a-2",
            text: "Generative UI & interactive game with Rive",
            layer: "user",
            verified: true,
          },
        ],
      },
      {
        id: "stop-3",
        objectId: "a-3",
        kind: "artifact",
        label: "Work &Walsh",
        href: "/artifact/a-3",
        shown: false,
        reasons: ["From earlier saved material"],
        evidence: [
          {
            id: "ev-s3",
            objectId: "a-3",
            text: "Labs | Work & Walsh 3D Logomark Study 2026-10-12T10:00:00Z",
            layer: "source",
            verified: true,
          },
        ],
      },
      {
        id: "stop-4",
        objectId: "a-4",
        kind: "artifact",
        label: "Should be truncated by finite 3-stop cap",
        href: "/artifact/a-4",
        shown: false,
        reasons: [],
        evidence: [],
      },
    ],
    "tactile paper UIs",
  );

  assert.equal(folios.length, 3, "Walk must remain strictly finite (max 3 stops)");
  assert.equal(folios[0].headline, "Elena Vance");
  assert.equal(folios[0].subtitle, "Computational Architect & Spatial Interfaces");
  assert.ok(folios[0].captureNoteSegments.some((s) => s.highlighted));
  assert.equal(folios[0].connectedTrail.length, 2);
  assert.doesNotMatch(folios[1].headline, /%\s*match|^win\s/i);
  assert.doesNotMatch(folios[2].headline, /^Labs\s*\||2026-10-12T/);
  assert.ok(folios[1].peekLabel.startsWith("02 // "));
});

test("View Artifact model scrubs ISO timestamps & scraped noise, parses inline links, and links Le Billet highlights", () => {
  const vm = designLib.buildArtifactViewModel({
    id: "11111111-2222-4333-8444-555555555555",
    kind: "artifact",
    archived: false,
    artifact: {
      type: "social_post",
      text: "(7) Folio v2: Dark-Section Nav Wipe & 3D Arrow Physics | LinkedIn\n\nOn the finish line with my https://marcorossi.dev/folio-v2 Adding some more details.\n\nWhen scrolling in a dark section the navigation gets white, using a background gradient which moves exactly like the dark background color.",
      sourceUrl: "https://www.linkedin.com/posts/marco-rossi_folio-v2",
      capturedAt: "2026-09-29T16:37:21.123456Z",
      nextOffset: null,
      legacyPersonId: null,
    },
    encounter: null,
    sources: [
      {
        id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        sourceUrl: "https://www.linkedin.com/posts/marco-rossi_folio-v2",
        capturedAt: "2026-09-29T16:37:21.123456Z",
      },
    ],
    nextSnapshot: null,
    encounters: [],
    nextEncounter: null,
    links: [],
    observations: [
      {
        id: "obs-1",
        bodyText: "Clever CSS gradient wipe and continuous 3D hover arrows.",
        layer: "user",
        semanticRole: "note",
        supportStatus: "direct",
        recordedAt: "2026-09-29T16:37:21.123456Z",
        supersedesId: null,
        active: true,
        identityProof: true,
        relationshipReview: false,
        evidence: [],
        reviews: [],
      },
    ],
    nextObservation: null,
  });

  assert.equal(vm.eyebrow, "SAVED ARTIFACT · LINKEDIN POST");
  assert.equal(vm.headline, "Folio v2: Dark-Section Nav Wipe & 3D Arrow Physics");
  assert.doesNotMatch(vm.headline, /\(\d+\)|\|\s*LinkedIn/i);
  assert.equal(vm.savedDateUpper, "SEP 29, 2026");
  assert.equal(vm.captures[0].dateTime, "Sep 29, 2026 · 16:37");
  assert.doesNotMatch(vm.captures[0].dateTime, /T\d{2}:\d{2}:\d{2}/);
  assert.equal(vm.fallbackAuthor, "Marco Rossi");
  assert.ok(vm.paragraphs.some((p) => p.tokens.some((t) => t.kind === "link" && t.href === "https://marcorossi.dev/folio-v2")));
  assert.ok(vm.paragraphs.some((p) => p.tokens.some((t) => t.kind === "highlight")));
  assert.ok(vm.captureNoteSegments.some((s) => s.highlighted));
  assert.match(vm.slipNumber, /^№ \d{3}-A$/);
});

test("lib/provenance/descriptor enforces 4 distinct non-colour truth layers and generated marking", () => {
  const layers = ["user", "source", "extracted", "inferred"];
  const descriptors = layers.map((layer) => designLib.provenanceDescriptor(layer));

  assert.equal(new Set(descriptors.map((d) => d.glyph)).size, 4, "Each layer needs a distinct typographic glyph");
  assert.equal(new Set(descriptors.map((d) => d.defaultLabel)).size, 4, "Each layer needs a distinct text label");
  assert.equal(new Set(descriptors.map((d) => d.tone)).size, 4, "Each layer needs a distinct semantic tone");

  for (const d of descriptors) {
    assert.equal(d.generated, d.layer === "inferred", `Only inferred layer may carry generated=true (${d.layer})`);
  }

  assert.equal(designLib.normalizeTruthLayer("unknown"), "extracted");
  assert.equal(designLib.normalizeTruthLayer(null), "extracted");
  assert.equal(designLib.normalizeTruthLayer(undefined), "extracted");
});

test("lib/motion/tokens exports monotonically ordered tiers and micro-interaction spec timings", () => {
  const { MOTION_DURATION, MOTION_EASE, MOTION_SPEC } = designLib;
  assert.ok(MOTION_DURATION.instant < MOTION_DURATION.utility);
  assert.ok(MOTION_DURATION.utility < MOTION_DURATION.soft);
  assert.ok(MOTION_DURATION.soft < MOTION_DURATION.spatial);
  assert.ok(MOTION_DURATION.spatial < MOTION_DURATION.reading);
  assert.ok(MOTION_DURATION.reading < MOTION_DURATION.discovery);
  assert.ok(MOTION_EASE.arrive.startsWith("cubic-bezier("));
  assert.ok(MOTION_EASE.depart.startsWith("cubic-bezier("));
  assert.equal(MOTION_SPEC.keptHold, 1200);
  assert.equal(MOTION_SPEC.coldStagger, 300);
});

test("extension UI aligns with Le Billet Luminous Edition tokens and preserves default-off manifest and options DOM contracts", () => {
  const hostTs = read("extension/lib/ui/host.ts");
  const optionsHtml = read("extension/options.html");
  const manifest = JSON.parse(read("extension/manifest.json"));

  for (const [label, content] of [
    ["extension/lib/ui/host.ts", hostTs],
    ["extension/options.html", optionsHtml],
  ]) {
    assert.match(content, /#FCFBF8/i, `${label} must use luminous ivory #FCFBF8`);
    assert.match(content, /#FAF7EE/i, `${label} must use warm receipt ivory #FAF7EE`);
    assert.match(content, /#1A1A1A/i, `${label} must use deep charcoal ink #1A1A1A`);
    assert.match(content, /#1B4F9C/i, `${label} must use archival cobalt #1B4F9C`);
    assert.match(content, /#FFD43B/i, `${label} must use sunlit yellow #FFD43B`);
    assert.match(content, /#D9381E/i, `${label} must use vermilion dry-ink seal #D9381E`);
    assert.doesNotMatch(content, /#F4EFE6/i, `${label} must not retain retired parchment #F4EFE6`);
  }

  assert.doesNotMatch(hostTs, /\bbox-shadow\s*:/i, "Le Billet host CSS must have zero drop shadows");

  for (const id of ["secret", "status", "refresh", "queue", "media-section", "media-queue"]) {
    assert.match(optionsHtml, new RegExp(`id="${id}"`), `extension/options.html must preserve #${id}`);
  }
  assert.deepEqual(manifest.host_permissions, [], "extension/manifest.json must keep host_permissions empty");
});
