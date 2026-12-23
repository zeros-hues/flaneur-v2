import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { parseHTML } from "linkedom";

const ROOT = process.cwd();
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");

const outfile = resolve(ROOT, "node_modules/.cache/flaneur/saved-posts-collector.mjs");
mkdirSync(dirname(outfile), { recursive: true });
await build({
  stdin: {
    contents: `
      export * from './extension/lib/saved-posts-extract';
      export * from './lib/import/saved-posts';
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

// 1. Route Detection
test("isSavedPostsRoute matches LinkedIn saved-posts routes only", () => {
  assert.equal(lib.isSavedPostsRoute("https://www.linkedin.com/my-items/saved-posts/"), true);
  assert.equal(lib.isSavedPostsRoute("https://www.linkedin.com/my-items/saved-posts/?filter=all"), true);
  assert.equal(lib.isSavedPostsRoute("https://www.linkedin.com/in/elena-vance/"), false);
  assert.equal(lib.isSavedPostsRoute("https://www.linkedin.com/feed/"), false);
  assert.equal(lib.isSavedPostsRoute("https://example.com/my-items/saved-posts/"), false);
});

// 2. DOM Extraction -> 1:1 savedPostImportItemSchema & capture-source-v1 Parity
test("extractSavedPostCards parses realistic LinkedIn Saved Posts DOM into schema-valid, deduplicated items", () => {
  const html = `
    <main>
      <ul>
        <li class="reusable-search__result-container">
          <div class="entity-result" data-chameleon-result-urn="urn:li:activity:7240000000000000001">
            <span class="entity-result__title-text">
              <a href="https://www.linkedin.com/in/guido-rosso/?miniProfileUrn=123">
                <span aria-hidden="true">(7) Guido Rosso • 1st</span>
              </a>
            </span>
            <div class="entity-result__primary-subtitle">Co-founder at Rive</div>
            <p class="entity-result__content-summary">
              Rive City combines 3D and dynamic vector graphics in one state machine. #Rive #3D ...see more
            </p>
            <a href="https://www.linkedin.com/feed/update/urn:li:activity:7240000000000000001/">View post</a>
            <time datetime="2026-10-10T12:00:00.000Z">2mo</time>
          </div>
        </li>
        <li class="reusable-search__result-container">
          <div class="entity-result" data-chameleon-result-urn="urn:li:activity:7240000000000000001">
            <p class="entity-result__content-summary">Duplicate card should be deduped.</p>
          </div>
        </li>
        <li class="reusable-search__result-container">
          <div class="entity-result">
            <span class="entity-result__title-text">
              <a href="https://www.linkedin.com/in/elena-vance/">
                <span aria-hidden="true">Elena Vance View Elena Vance's profile</span>
              </a>
            </span>
            <div class="entity-result__primary-subtitle">Spatial Interfaces Architect</div>
            <p class="entity-result__content-summary">
              Critically damped paper physics for calm personal tools. #InteractionDesign
            </p>
            <a href="https://www.linkedin.com/posts/elena-vance_calm-tools-activity-7240000000000000002-abcd/">Open</a>
          </div>
        </li>
      </ul>
    </main>
  `;

  const { document } = parseHTML(html);
  const extracted = lib.extractSavedPostCards(document);
  assert.equal(extracted.length, 2);

  assert.equal(extracted[0].urn, "urn:li:activity:7240000000000000001");
  assert.equal(extracted[0].authorName, "Guido Rosso");
  assert.equal(extracted[0].authorProfileUrl, "https://www.linkedin.com/in/guido-rosso/");
  assert.equal(extracted[0].authorHeadline, "Co-founder at Rive");
  assert.doesNotMatch(extracted[0].bodyText, /see more$/i);
  assert.deepEqual(extracted[0].hashtags, ["rive", "3d"]);

  assert.equal(extracted[1].urn, "urn:li:activity:7240000000000000002");
  assert.equal(extracted[1].authorName, "Elena Vance");

  // Every extracted item validates cleanly against backend savedPostImportItemSchema & resolves capture-source-v1 keys
  for (const item of extracted) {
    const parsed = lib.savedPostImportItemSchema.safeParse(item);
    assert.equal(parsed.success, true, `Item failed savedPostImportItemSchema: ${JSON.stringify(parsed.error)}`);
    const identity = lib.resolveSavedPostIdentity(item);
    assert.ok(identity);
    assert.equal(identity.adapterId, "linkedin");
    assert.equal(identity.identityKind, "artifact_post_urn_sha256_v1");
  }

  // Merge preserves richer text and counts only genuinely new items
  const merged = lib.mergeSavedPostItems([extracted[0]], extracted);
  assert.equal(merged.items.length, 2);
  assert.equal(merged.addedCount, 1);
});

// 3. Manifest Permission Lock, Flat Direction A Styling & Settings Wiring
test("extension v0.3.2 preserves empty host_permissions, zero drop shadows, and wires Settings SAVED POSTS.JSON tab", () => {
  const manifest = JSON.parse(read("extension/manifest.json"));
  const collectorSrc = read("extension/content/saved-posts.ts");
  const settingsPanelSrc = read("components/settings/ConnectionsImportPanel.tsx");
  const apiRouteSrc = read("app/api/import/saved-posts/route.ts");

  assert.equal(manifest.version, "0.3.2");
  assert.deepEqual(manifest.host_permissions, []);
  assert.doesNotMatch(collectorSrc, /\bbox-shadow\s*:/i);
  assert.match(collectorSrc, /visibilitychange/);
  assert.match(collectorSrc, /flaneur_saved_posts_draft_v1/);

  assert.match(settingsPanelSrc, /\/api\/import\/saved-posts/);
  assert.match(settingsPanelSrc, /SAVED POSTS\.JSON/);
  assert.match(apiRouteSrc, /dashboardRequestGuard/);
  assert.match(apiRouteSrc, /importSavedPosts/);
});
