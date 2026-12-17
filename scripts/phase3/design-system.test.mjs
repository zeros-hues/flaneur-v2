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

test("app/globals.css ink-led palette meets WCAG AA/AAA contrast on --paper", () => {
  const css = read("app/globals.css");
  const paper = extractCssVarHex(css, "--paper");
  const paperRaised = extractCssVarHex(css, "--paper-raised");
  const ink = extractCssVarHex(css, "--ink");
  const inkQuiet = extractCssVarHex(css, "--ink-quiet");
  const marginText = extractCssVarHex(css, "--margin-text");
  const navActive = extractCssVarHex(css, "--nav-active");
  const inkBlue = extractCssVarHex(css, "--ink-blue");
  const signalRed = extractCssVarHex(css, "--signal-red");

  assert.equal(paper.toUpperCase(), "#F8F7F4");
  assert.equal(paperRaised.toUpperCase(), "#FFFFFF");

  assert.ok(contrastRatio(ink, paper) >= 15, "Primary --ink should exceed 15:1 contrast on --paper");
  assert.ok(contrastRatio(inkQuiet, paper) >= 5.5, "--ink-quiet should exceed 5.5:1 on --paper");
  assert.ok(contrastRatio(marginText, paper) >= 4.5, "--margin-text must meet WCAG AA (>= 4.5:1) on --paper");
  assert.ok(contrastRatio(navActive, paper) >= 8, "--nav-active should exceed 8:1 on --paper");
  assert.ok(contrastRatio(inkBlue, paper) >= 7, "--ink-blue must meet WCAG AAA (>= 7:1) on --paper");
  assert.ok(contrastRatio(signalRed, paper) >= 4.5, "--signal-red must meet WCAG AA (>= 4.5:1) on --paper");
});

test("all CSS var(--...) references across design-system stylesheets resolve to defined tokens", () => {
  const globals = read("app/globals.css");
  const defined = new Set([
    "--font-lora",
    "--font-inter",
    "--fx",
    "--indent",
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
    // Allow file-local custom properties defined inside the same sheet.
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

test("banned layout animations and retired parchment/terracotta tokens are absent", () => {
  const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const queryCss = stripComments(read("components/query/query.css"));
  const walkCss = stripComments(read("components/walk/walk.css"));
  const inspectionCss = stripComments(read("components/inspection/inspection.css"));
  const globalsCss = stripComments(read("app/globals.css"));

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

test("extension UI aligns with ink-led tokens and preserves default-off manifest and options DOM contracts", () => {
  const hostTs = read("extension/lib/ui/host.ts");
  const optionsHtml = read("extension/options.html");
  const manifest = JSON.parse(read("extension/manifest.json"));

  for (const [label, content] of [
    ["extension/lib/ui/host.ts", hostTs],
    ["extension/options.html", optionsHtml],
  ]) {
    assert.match(content, /#F8F7F4/i, `${label} must use updated --paper #F8F7F4`);
    assert.match(content, /#141413/i, `${label} must use updated --ink #141413`);
    assert.match(content, /#1B3B6F/i, `${label} must define --ink-blue #1B3B6F`);
    assert.match(content, /#B82925/i, `${label} must define --signal-red #B82925`);
    assert.doesNotMatch(content, /#F4EFE6/i, `${label} must not retain retired parchment #F4EFE6`);
  }

  for (const id of ["secret", "status", "refresh", "queue", "media-section", "media-queue"]) {
    assert.match(optionsHtml, new RegExp(`id="${id}"`), `extension/options.html must preserve #${id}`);
  }
  assert.deepEqual(manifest.host_permissions, [], "extension/manifest.json must keep host_permissions empty");
});
