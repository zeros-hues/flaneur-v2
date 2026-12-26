// Unit tests for LinkedIn Saved_Items.csv parser, multimodal public extractor (PDF carousels,
// reshares, image/vision triggers), Gemini/Groq multimodal clients, dormant post synthesis,
// and savedAt/onProgress upgrades in lib/import/saved-posts.ts.
import assert from "node:assert/strict";
import * as esbuild from "esbuild";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const cacheDir = resolve("node_modules/.cache/flaneur");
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
    tsconfig: "tsconfig.json",
    logLevel: "error",
  });
  return import(pathToFileURL(outfile).href);
}

const {
  parseSavedItemsCsv,
  decodeLinkedinSnowflakeDate,
  extractPublicLinkedinPostHtml,
  shouldRunVisionOnPost,
} = await loadModule("lib/import/saved-items-csv.ts", "test-saved-items-csv.mjs");

const { importSavedPosts, savedPostImportItemSchema } = await loadModule(
  "lib/import/saved-posts.ts",
  "test-saved-posts-upgrade.mjs",
);

const {
  analyzeMediaWithGemini,
  analyzeImageWithGroqFallback,
  formatVisualExtractionBlock,
  GEMINI_MULTIMODAL_MODEL,
} = await loadModule("lib/enrich/multimodal.ts", "test-multimodal.mjs");

const {
  dormantPostSynthesisSchema,
  dormantPostSynthesisEmbeddingText,
  DORMANT_POST_SYNTHESIS_FIELD_KEY,
} = await loadModule("lib/processing/synthesis-prompts.ts", "test-dormant-synth-prompts.mjs");

const { dormantArtifactEmbeddingText } = await loadModule(
  "lib/processing/batch-embed.ts",
  "test-batch-embed-synth.mjs",
);

const { applyDormantPostSynthesis, dormantPostFingerprint } = await loadModule(
  "lib/processing/dormant-post-synthesis.ts",
  "test-dormant-post-synthesis.mjs",
);

test("parseSavedItemsCsv parses BOM, deduplicates URNs, preserves newest savedAt, and decodes Snowflake publish dates", () => {
  const csv = [
    "\uFEFFsavedItem,CreatedTime",
    "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080,2026-12-24 01:58:56",
    "https://www.linkedin.com/feed/update/urn:li:activity:6720364683209134080,2020-10-10 13:35:10",
    "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080,2026-12-25 02:00:00",
    "not-a-linkedin-post,2024-01-01 00:00:00",
  ].join("\r\n");

  const parsed = parseSavedItemsCsv(csv);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.duplicatesInFile, 1);
  assert.equal(parsed.invalidRows, 1);

  const first = parsed.rows[0];
  assert.equal(first.urn, "urn:li:activity:7541223554189742080");
  assert.equal(first.savedAt, "2026-12-25T02:00:00.000Z");
  assert.ok(first.snowflakePublishedAt?.startsWith("2026-12-"));

  const oldest = parsed.rows[1];
  assert.equal(oldest.urn, "urn:li:activity:6720364683209134080");
  assert.equal(oldest.savedAt, "2020-10-10T13:35:10.000Z");
  assert.ok(oldest.snowflakePublishedAt?.startsWith("2020-10-"));
  assert.equal(parsed.byYear["2026"], 1);
  assert.equal(parsed.byYear["2020"], 1);
});

test("decodeLinkedinSnowflakeDate returns null for non-URN strings", () => {
  assert.equal(decodeLinkedinSnowflakeDate("https://example.com"), null);
  assert.equal(decodeLinkedinSnowflakeDate(null), null);
});

test("extractPublicLinkedinPostHtml extracts SocialMediaPosting JSON-LD cleanly and canonicalizes regional URLs", () => {
  const html = `<!doctype html>
  <html>
    <head>
      <title>Guido Rosso on LinkedIn: Building interactive graphics</title>
      <meta property="og:title" content="Guido Rosso on LinkedIn: Building interactive graphics" />
      <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "SocialMediaPosting",
          "datePublished": "2026-10-10T14:00:00.000Z",
          "articleBody": "Rive &amp; interactive vector graphics are reshaping UI engineering. #InteractiveDesign #WebGL",
          "author": {
            "@type": "Person",
            "name": "Guido Rosso",
            "url": "https://in.linkedin.com/in/guidorosso?trk=public_post"
          },
          "sharedContent": {
            "@type": "WebPage",
            "headline": "Rive Runtime Benchmark",
            "url": "https://rive.app/blog/runtime"
          }
        }
      </script>
    </head>
    <body>
      <a href="/uas/login">Sign in</a>
      <p class="base-main-card__subtitle">Co-founder &amp; CEO at Rive</p>
    </body>
  </html>`;

  const result = extractPublicLinkedinPostHtml(html, {
    urn: "urn:li:activity:7541223554189742080",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
    savedAt: "2026-12-24T01:58:56.000Z",
    snowflakePublishedAt: "2026-10-10T13:59:00.000Z",
  });

  assert.equal(result.status, "hydrated");
  assert.equal(result.extractor, "json_ld");
  assert.equal(result.item.authorName, "Guido Rosso");
  assert.equal(result.item.authorProfileUrl, "https://www.linkedin.com/in/guidorosso");
  assert.equal(result.item.authorHeadline, "Co-founder & CEO at Rive");
  assert.equal(result.item.savedAt, "2026-12-24T01:58:56.000Z");
  assert.equal(result.item.postType, "shared_link");
  assert.ok(result.item.bodyText.includes("Rive & interactive vector graphics"));
  assert.ok(result.item.bodyText.includes("Rive Runtime Benchmark"));
  assert.deepEqual(result.item.hashtags, ["interactivedesign", "webgl"]);
  assert.equal(savedPostImportItemSchema.safeParse(result.item).success, true);
});

test("extractPublicLinkedinPostHtml detects PDF carousels, reshares, and image vision triggers accurately", () => {
  const carouselHtml = `<!doctype html>
  <html>
    <head>
      <script type="application/ld+json">
        {
          "@type": "SocialMediaPosting",
          "articleBody": "Swipe through my 12-slide framework on spatial UI design.",
          "author": { "@type": "Person", "name": "Elena Vance", "url": "https://www.linkedin.com/in/elenavance" }
        }
      </script>
    </head>
    <body>
      <div data-native-document-config="{&quot;doc&quot;:{&quot;title&quot;:&quot;Spatial UI Playbook&quot;,&quot;totalPageCount&quot;:12,&quot;transcribedDocumentUrl&quot;:&quot;https://media.licdn.com/dms/document/media/spatial-playbook.pdf&quot;}}"></div>
    </body>
  </html>`;

  const carousel = extractPublicLinkedinPostHtml(carouselHtml, {
    urn: "urn:li:activity:7541223554189742080",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
    savedAt: "2026-12-24T01:58:56.000Z",
    snowflakePublishedAt: "2026-12-22T12:00:00.000Z",
  });
  assert.equal(carousel.status, "hydrated");
  assert.equal(carousel.item.postType, "carousel_document");
  assert.equal(carousel.media.documentTitle, "Spatial UI Playbook");
  assert.equal(carousel.media.documentPageCount, 12);
  assert.equal(carousel.media.documentManifestUrl, "https://media.licdn.com/dms/document/media/spatial-playbook.pdf");
  assert.ok(carousel.item.bodyText.includes("[Carousel Document: Spatial UI Playbook (12 slides)]"));
  assert.equal(shouldRunVisionOnPost(carousel.item, carousel.media), false);

  const infographicHtml = `<!doctype html>
  <html>
    <head>
      <script type="application/ld+json">
        {
          "@type": "SocialMediaPosting",
          "articleBody": "Great diagram comparing agent memory architectures.",
          "author": { "@type": "Person", "name": "Marco Rossi" },
          "image": { "@type": "ImageObject", "url": "https://media.licdn.com/dms/image/v2/memory-diagram.png" }
        }
      </script>
    </head>
    <body></body>
  </html>`;

  const infographic = extractPublicLinkedinPostHtml(infographicHtml, {
    urn: "urn:li:activity:7541223554189742081",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742081/",
    savedAt: null,
    snowflakePublishedAt: null,
  });
  assert.equal(infographic.status, "hydrated");
  assert.equal(infographic.item.postType, "image");
  assert.equal(infographic.media.imageUrls.length, 1);
  assert.equal(shouldRunVisionOnPost(infographic.item, infographic.media), true);

  const reshareHtml = `<!doctype html>
  <html>
    <head>
      <script type="application/ld+json">
        {
          "@type": "SocialMediaPosting",
          "articleBody": "100% agree with this take.",
          "author": { "@type": "Person", "name": "Nylan Richard" }
        }
      </script>
    </head>
    <body>
      <p data-test-id="main-feed-activity-card__commentary">100% agree with this take.</p>
      <p data-test-id="main-feed-activity-card__commentary">Fast-food SaaS will never replace deeply handcrafted software teams with clear taste.</p>
    </body>
  </html>`;
  const reshare = extractPublicLinkedinPostHtml(reshareHtml, {
    urn: "urn:li:activity:7541223554189742082",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742082/",
    savedAt: null,
    snowflakePublishedAt: null,
  });
  assert.equal(reshare.status, "hydrated");
  assert.ok(reshare.item.bodyText.includes("[Reshared post]"));
  assert.ok(reshare.item.bodyText.includes("Fast-food SaaS will never replace"));
});

test("extractPublicLinkedinPostHtml falls back to DOM commentary even when public header has /uas/login link", () => {
  const html = `<!doctype html>
  <html>
    <head>
      <title>Jane Doe on LinkedIn</title>
      <meta property="og:title" content="Jane Doe on LinkedIn: Spatial AI notes" />
    </head>
    <body>
      <nav><a href="/uas/login">Sign in</a></nav>
      <p data-test-id="main-feed-activity-card__commentary">Designing spatial interfaces starts with physical constraints. #SpatialAI</p>
    </body>
  </html>`;

  const result = extractPublicLinkedinPostHtml(html, {
    urn: "urn:li:activity:7541223554189742080",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
    savedAt: "2026-12-24T01:58:56.000Z",
    snowflakePublishedAt: "2026-12-22T12:00:00.000Z",
  });

  assert.equal(result.status, "hydrated");
  assert.equal(result.extractor, "dom_meta");
  assert.equal(result.item.authorName, "Jane Doe");
  assert.equal(result.item.publishedAt, "2026-12-22T12:00:00.000Z");
  assert.deepEqual(result.item.hashtags, ["spatialai"]);
});

test("extractPublicLinkedinPostHtml cleanly distinguishes authwall and deleted posts", () => {
  const authHtml = `<html><head><title>Sign In | LinkedIn</title></head><body><form class="authwall-join-form"></form></body></html>`;
  const authResult = extractPublicLinkedinPostHtml(authHtml, {
    urn: "urn:li:activity:7541223554189742080",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
    savedAt: null,
    snowflakePublishedAt: null,
  });
  assert.equal(authResult.status, "auth_required");

  const deletedHtml = `<html><head><title>Page not found | LinkedIn</title></head><body>This post cannot be displayed.</body></html>`;
  const deletedResult = extractPublicLinkedinPostHtml(deletedHtml, {
    urn: "urn:li:activity:7541223554189742080",
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
    savedAt: null,
    snowflakePublishedAt: null,
  });
  assert.equal(deletedResult.status, "not_found");
});

test("analyzeMediaWithGemini sends x-goog-api-key header + inlineData PDF/image and validates structured output", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GROQ_API_KEY = "test-groq-key";

  let seenUrl = "";
  let seenHeaders = {};
  let seenBody = null;

  const mockFetch = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = init.headers;
    seenBody = JSON.parse(init.body);
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    visual_summary: "A 3-layer agentic memory architecture diagram showing episodic, semantic, and procedural stores.",
                    extracted_text: "Episodic Store -> Semantic Index -> Retrieval Router",
                    key_frameworks_or_takeaways: ["Separates raw encounters from inferred summaries"],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const out = await analyzeMediaWithGemini({
    mimeType: "application/pdf",
    bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
    postCaption: "Agent memory diagram",
    postKind: "carousel_pdf",
    fetchImpl: mockFetch,
  });

  assert.ok(seenUrl.includes(`/${GEMINI_MULTIMODAL_MODEL}:generateContent`));
  assert.equal(seenHeaders["x-goog-api-key"], "test-gemini-key");
  assert.equal(seenBody.contents[0].parts[1].inlineData.mimeType, "application/pdf");
  assert.equal(seenBody.generationConfig.responseMimeType, "application/json");
  assert.ok(formatVisualExtractionBlock("Carousel Slides", out).includes("Episodic Store"));

  const groqOut = await analyzeImageWithGroqFallback({
    mimeType: "image/png",
    bytes: new Uint8Array([1, 2, 3]),
    postCaption: "UI diagram",
    postKind: "image",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  visual_summary: "Clean typography grid showing editorial column proportions.",
                  extracted_text: "60/40 Asymmetric Dossier Grid",
                  key_frameworks_or_takeaways: ["Editorial paper hierarchy"],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
  });
  assert.equal(groqOut.extracted_text, "60/40 Asymmetric Dossier Grid");
});

test("dormantPostSynthesisSchema, enriched embedding text, and applyDormantPostSynthesis enforce inferred truth layer + supersedes_id", async () => {
  const synth = dormantPostSynthesisSchema.parse({
    one_line_thesis: "Engineers building AI-assisted UIs improve craft by studying classical print graphic design principles.",
    post_archetype: "design_reference",
    concrete_entities: {
      tools_and_products: ["vibe-coded frontends"],
      people_mentioned: ["Paul Rand", "John Maeda"],
      organisations_mentioned: [],
    },
    concepts_and_domains: ["graphic design", "print typography", "computational design"],
    actionable_takeaways: ["Study Paul Rand print grids to avoid generic AI UI layouts."],
    inferred_utility: "Reference when critiquing frontend craft or blending engineering with classical visual design.",
  });

  const embedDoc = dormantPostSynthesisEmbeddingText({
    authorHeadline: "John Maeda",
    bodyText: "Finding the work of Paul Rand made me switch from EE/CS to graphic design.",
    synthesis: synth,
  });
  assert.ok(embedDoc.includes("[TYPE] design_reference"));
  assert.ok(embedDoc.includes("Paul Rand"));

  const batchDoc = dormantArtifactEmbeddingText({
    id: "11111111-1111-4111-8111-111111111111",
    authorHeadline: "John Maeda",
    bodyText: "Raw text",
    hashtags: [],
    sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:1/",
    synthesisValue: { ...synth, model: "openai/gpt-oss-120b" },
  });
  assert.ok(batchDoc.includes("[THESIS]"));

  const inserts = [];
  const updates = [];
  const mockTx = Object.assign(
    async (strings, ...values) => {
      const q = strings.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
      if (q.startsWith("select id, supersedes_id")) return [];
      if (q.startsWith("select o.id from public.observation")) return [{ id: "22222222-2222-4222-8222-222222222222" }];
      if (q.startsWith("insert into public.observation")) inserts.push({ q, values });
      if (q.startsWith("update public.artifact")) updates.push({ q, values });
      return [];
    },
    { json: (v) => v },
  );

  const fp = dormantPostFingerprint({
    authorHeadline: "John Maeda",
    postType: "saved_post",
    bodyText: "Finding the work of Paul Rand",
    hashtags: [],
  });

  const res = await applyDormantPostSynthesis(mockTx, {
    artifactId: "11111111-1111-4111-8111-111111111111",
    fingerprint: fp,
    synthesis: synth,
    model: "openai/gpt-oss-120b",
    vector: Array.from({ length: 768 }, () => 0.05),
  });

  assert.equal(res.supersededId, "22222222-2222-4222-8222-222222222222");
  assert.equal(inserts.length, 1);
  assert.ok(inserts[0].q.includes("'inferred', 'summary'"));
  assert.ok(inserts[0].q.includes("'partial'"));
  assert.ok(inserts[0].values.includes(DORMANT_POST_SYNTHESIS_FIELD_KEY));
  assert.equal(updates.length, 1);
});

test("importSavedPosts preserves savedAt as captured_at and emits onProgress", async () => {
  const capturedDates = [];
  const progressEvents = [];

  const mockTx = async (strings, ...values) => {
    const query = strings.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
    if (query.startsWith("select object_id") || query.startsWith("select id from public.artifact")) {
      return [];
    }
    if (query.startsWith("insert into public.artifact")) {
      capturedDates.push(values[values.length - 2]);
    }
    return [];
  };

  const mockSql = Object.assign(
    async () => [],
    {
      async begin(fn) {
        return fn(mockTx);
      },
    },
  );

  const summary = await importSavedPosts(
    mockSql,
    [
      {
        urn: "urn:li:activity:7541223554189742080",
        sourceUrl: "https://www.linkedin.com/feed/update/urn:li:activity:7541223554189742080/",
        authorName: "Guido Rosso",
        bodyText: "Interactive vector animation notes.",
        publishedAt: "2026-10-10T14:00:00.000Z",
        savedAt: "2026-12-24 01:58:56",
        hashtags: ["rive"],
      },
    ],
    {
      chunkSize: 10,
      now: new Date("2026-12-25T10:00:00.000Z"),
      onProgress(evt) {
        progressEvents.push(evt);
      },
    },
  );

  assert.equal(summary.insertedCount, 1);
  assert.equal(capturedDates.length, 1);
  assert.equal(capturedDates[0].toISOString(), "2026-12-24T01:58:56.000Z");
  assert.equal(progressEvents.length, 1);
  assert.equal(progressEvents[0].chunkIndex, 1);
  assert.equal(progressEvents[0].totalChunks, 1);
});
