// Resumable, 100% signed-out (zero cookies / zero LinkedIn account usage) CLI hydrator
// for LinkedIn `Saved_Items.csv` exports — with multimodal PDF carousel (`unpdf` -> Gemini 3.5 Flash-Lite
// fallback) + smart image/infographic vision extraction.
//
// Usage:
//   node scripts/import/hydrate-saved-posts.mjs <Saved_Items.csv|export-folder|export.zip> [options]
//   node scripts/import/hydrate-saved-posts.mjs --test-url=<linkedin-post-url> [--no-vision]
//
// Options:
//   --dry-run              Inspect CSV counts by year & checkpoint/DB overlap (0 HTTP requests)
//   --probe                Fetch a 20-URL sample (10 newest + 10 older across years) to measure hit rate
//   --test-url=<url>       Inspect & test extraction on 1 specific LinkedIn post URL (no DB/checkpoint write)
//   --limit=N              Maximum pending URLs to fetch in this sitting
//   --since=YYYY-MM-DD     Only process posts saved on/after this date
//   --until=YYYY-MM-DD     Only process posts saved on/before this date
//   --delay-min=2500       Minimum polite jitter delay between requests in ms (default 2500)
//   --delay-max=5000       Maximum polite jitter delay between requests in ms (default 5000)
//   --no-media             Skip PDF carousel & image media fetches (text/JSON-LD only)
//   --no-vision            Skip Gemini/Groq Vision fallback (keep $0 unpdf + text only)
//   --backfill-media       Re-inspect already-hydrated checkpoint posts lacking `mediaEnriched` & update DB on --import
//   --out=<path.jsonl>     Custom JSONL checkpoint/output path
//   --skip-db              Do not query Neon to pre-skip already-imported URNs
//   --retry-auth           Re-attempt URNs previously marked auth_required
//   --import               After hydrating, import hydrated items in checkpoint into Neon Dormant tier
//   --chunk-size=25        DB transaction chunk size when used with --import (default 25)
import AdmZip from "adm-zip";
import * as esbuild from "esbuild";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";

const MAX_CONSECUTIVE_RATE_LIMITS = 4;
const DEFAULT_DELAY_MIN_MS = 2500;
const DEFAULT_DELAY_MAX_MS = 5000;
const FETCH_TIMEOUT_MS = 15_000;

function loadEnv() {
  if (!existsSync(".env")) return;
  process.loadEnvFile(".env");
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const key = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
    const value = key ? process.env[key] : undefined;
    if (key && value) process.env[key] = value.trim().replace(/^"(.*)"$/, "$1");
  }
}

function findSavedItemsInDir(dirPath, depth = 0) {
  if (depth > 3) return null;
  const entries = readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && /^saved_items\.csv$/i.test(entry.name)) {
      return join(dirPath, entry.name);
    }
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const nested = findSavedItemsInDir(join(dirPath, entry.name), depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function readCsvInput(inputPath) {
  const resolvedPath = resolve(inputPath);
  const stats = statSync(resolvedPath);
  if (stats.isDirectory()) {
    const foundPath = findSavedItemsInDir(resolvedPath);
    if (!foundPath) {
      throw new Error(`Saved_Items.csv was not found inside directory: ${resolvedPath}`);
    }
    return {
      csvText: readFileSync(foundPath, "utf8"),
      displayName: basename(foundPath),
    };
  }
  if (resolvedPath.toLowerCase().endsWith(".zip")) {
    const zip = new AdmZip(resolvedPath);
    const entry = zip
      .getEntries()
      .find((e) => !e.isDirectory && /(^|\/)saved_items\.csv$/i.test(e.entryName));
    if (!entry) {
      throw new Error("Saved_Items.csv was not found inside the ZIP archive.");
    }
    return {
      csvText: entry.getData().toString("utf8"),
      displayName: basename(entry.entryName),
    };
  }
  return {
    csvText: readFileSync(resolvedPath, "utf8"),
    displayName: basename(resolvedPath),
  };
}

function loadCheckpointMap(checkpointPath) {
  const map = new Map();
  if (!existsSync(checkpointPath)) return map;
  const lines = readFileSync(checkpointPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const record = JSON.parse(trimmed);
      if (record && typeof record.urn === "string") {
        map.set(record.urn, record);
      }
    } catch {
      // Ignore partial trailing line cleanly
    }
  }
  return map;
}

function appendCheckpointRecord(checkpointPath, record) {
  mkdirSync(dirname(checkpointPath), { recursive: true });
  appendFileSync(checkpointPath, `${JSON.stringify(record)}\n`, "utf8");
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function randomDelay(minMs, maxMs) {
  const low = Math.max(500, Math.min(minMs, maxMs));
  const high = Math.max(low, maxMs);
  return low + Math.floor(Math.random() * (high - low + 1));
}

/**
 * Strictly unauthenticated public fetch — ZERO cookies, ZERO LinkedIn session credentials.
 * Uses `redirect: "manual"` so redirects to `/authwall` or `/login` are caught immediately.
 */
async function fetchPublicLinkedinPage(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "GET",
      credentials: "omit",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
        "cache-control": "no-cache",
      },
    });

    const location = response.headers.get("location") ?? "";
    if (response.status >= 300 && response.status < 400) {
      const lowerLoc = location.toLowerCase();
      if (
        lowerLoc.includes("authwall") ||
        lowerLoc.includes("/login") ||
        lowerLoc.includes("/uas/") ||
        lowerLoc.includes("checkpoint")
      ) {
        return { kind: "auth_required", httpStatus: response.status, reason: `redirect:${location.slice(0, 120)}` };
      }
      // Follow at most one same-origin/regional LinkedIn canonical public post redirect (301/302/307/308)
      let resolvedRedirect = null;
      try {
        const parsedLoc = new URL(location, url);
        const host = parsedLoc.hostname.toLowerCase();
        if (
          (host === "linkedin.com" || host.endsWith(".linkedin.com")) &&
          /^\/(?:posts|feed\/update|pulse)\//i.test(parsedLoc.pathname)
        ) {
          resolvedRedirect = parsedLoc.toString();
        }
      } catch {
        resolvedRedirect = null;
      }
      if (resolvedRedirect) {
        const second = await fetch(resolvedRedirect, {
          method: "GET",
          credentials: "omit",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "user-agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "accept-language": "en-US,en;q=0.9",
          },
        });
        if (second.status === 429 || second.status === 999) {
          return { kind: "rate_limited", httpStatus: second.status, reason: `http_${second.status}` };
        }
        if (second.status === 404 || second.status === 410) {
          return { kind: "not_found", httpStatus: second.status, reason: `http_${second.status}` };
        }
        if (second.status >= 300 && second.status < 400) {
          return { kind: "auth_required", httpStatus: second.status, reason: "redirect_chain_gated" };
        }
        const html = await second.text();
        return { kind: "html", httpStatus: second.status, html };
      }
      return { kind: "auth_required", httpStatus: response.status, reason: `redirect:${response.status}` };
    }

    if (response.status === 429 || response.status === 999) {
      return { kind: "rate_limited", httpStatus: response.status, reason: `http_${response.status}` };
    }
    if (response.status === 404 || response.status === 410) {
      return { kind: "not_found", httpStatus: response.status, reason: `http_${response.status}` };
    }
    if (response.status === 401 || response.status === 403) {
      return { kind: "auth_required", httpStatus: response.status, reason: `http_${response.status}` };
    }
    if (!response.ok) {
      return { kind: "error", httpStatus: response.status, reason: `http_${response.status}` };
    }

    const html = await response.text();
    return { kind: "html", httpStatus: response.status, html };
  } catch (err) {
    const message = err instanceof Error ? err.message : "fetch_failed";
    return { kind: "error", httpStatus: 0, reason: message.slice(0, 160) };
  } finally {
    clearTimeout(timeout);
  }
}

function selectProbeSample(rows) {
  if (rows.length <= 20) return rows;
  const newest = rows.slice(0, 10);
  const remaining = rows.slice(10);
  const older = [];
  const step = Math.max(1, Math.floor(remaining.length / 10));
  for (let i = 0; i < remaining.length && older.length < 10; i += step) {
    older.push(remaining[i]);
  }
  return [...newest, ...older];
}

const args = process.argv.slice(2);
const flag = (prefix) => args.find((arg) => arg.startsWith(`${prefix}=`))?.slice(prefix.length + 1);
const testUrl = flag("--test-url") ?? null;
const inputPath = args.find((arg) => !arg.startsWith("--"));

if (!inputPath && !testUrl) {
  console.error(
    "Usage: node scripts/import/hydrate-saved-posts.mjs <Saved_Items.csv|folder|zip> [--dry-run] [--probe] [--limit=N] [--since=YYYY-MM-DD] [--no-media] [--no-vision] [--backfill-media] [--import]",
  );
  process.exit(1);
}

const dryRun = args.includes("--dry-run");
const probeMode = args.includes("--probe");
const skipDb = args.includes("--skip-db");
const retryAuth = args.includes("--retry-auth");
const runImport = args.includes("--import");
const backfillMedia = args.includes("--backfill-media");
const enableMedia = !args.includes("--no-media");
const enableVision = enableMedia && !args.includes("--no-vision");
const sinceDate = flag("--since") ?? null;
const untilDate = flag("--until") ?? null;
const limit = flag("--limit") ? Number(flag("--limit")) : probeMode ? 20 : Number.POSITIVE_INFINITY;
const delayMinMs = flag("--delay-min") ? Number(flag("--delay-min")) : DEFAULT_DELAY_MIN_MS;
const delayMaxMs = flag("--delay-max") ? Number(flag("--delay-max")) : DEFAULT_DELAY_MAX_MS;
const chunkSize = flag("--chunk-size") ? Number(flag("--chunk-size")) : 25;

loadEnv();

const cacheDir = resolve("node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });
const checkpointPath = resolve(flag("--out") ?? join(cacheDir, "saved-posts-hydrate.jsonl"));

const [csvBundlePath, mmBundlePath] = [
  resolve(cacheDir, "saved-items-csv-cli.mjs"),
  resolve(cacheDir, "multimodal-cli.mjs"),
];
await Promise.all([
  esbuild.build({
    entryPoints: ["lib/import/saved-items-csv.ts"],
    outfile: csvBundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    tsconfig: "tsconfig.json",
    logLevel: "error",
  }),
  esbuild.build({
    entryPoints: ["lib/enrich/multimodal.ts"],
    outfile: mmBundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    tsconfig: "tsconfig.json",
    logLevel: "error",
  }),
]);

const {
  parseSavedItemsCsv,
  decodeLinkedinSnowflakeDate,
  extractPublicLinkedinPostHtml,
  shouldRunVisionOnPost,
} = await import(pathToFileURL(csvBundlePath).href);
const {
  extractPdfCarouselText,
  fetchPublicLinkedinDocumentPdf,
  fetchPublicImageBytes,
  analyzeMediaWithGemini,
  analyzeImageWithGroqFallback,
  formatVisualExtractionBlock,
} = await import(pathToFileURL(mmBundlePath).href);

let geminiVisionExhausted = false;

/** Enriches a hydrated item with PDF carousel slide text (unpdf -> Gemini PDF fallback) and/or smart image vision. */
async function enrichHydratedPostMedia(item, media) {
  if (!enableMedia || !media) return { item, mediaNotes: [] };
  const notes = [];
  let updatedBody = item.bodyText;

  // 1. LinkedIn PDF / Document Carousel
  if (media.documentManifestUrl) {
    try {
      const pdf = await fetchPublicLinkedinDocumentPdf(media.documentManifestUrl);
      if (pdf) {
        const parsedPdf = await extractPdfCarouselText(pdf.bytes);
        if (parsedPdf.text && !parsedPdf.needsVisionFallback) {
          updatedBody = `${updatedBody}\n\n[Carousel Slides (${parsedPdf.pageCount} pages)]\n${parsedPdf.text}`;
          notes.push(`pdf_unpdf:${parsedPdf.pageCount}p`);
        } else if (enableVision && !geminiVisionExhausted) {
          try {
            const vision = await analyzeMediaWithGemini({
              mimeType: "application/pdf",
              bytes: pdf.bytes,
              postCaption: item.bodyText,
              postKind: "carousel_pdf",
            });
            updatedBody = `${updatedBody}\n\n${formatVisualExtractionBlock("Carousel Slides (Visual OCR)", vision)}`;
            notes.push(`pdf_gemini_vision:${parsedPdf.pageCount || "slides"}`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            if (/PerDay/i.test(msg)) geminiVisionExhausted = true;
            notes.push(`pdf_vision_skipped:${msg.slice(0, 60)}`);
          }
        } else if (parsedPdf.text) {
          updatedBody = `${updatedBody}\n\n[Carousel Slides]\n${parsedPdf.text}`;
          notes.push(`pdf_partial:${parsedPdf.pageCount}p`);
        }
      }
    } catch {
      notes.push("pdf_fetch_failed");
    }
  }

  // 2. Smart Image / Infographic Vision (only for short-caption or visual-cue image posts)
  if (enableVision && shouldRunVisionOnPost(item, media)) {
    const targetImageUrls = media.imageUrls.slice(0, item.postType === "carousel_images" ? 3 : 1);
    for (let idx = 0; idx < targetImageUrls.length; idx++) {
      const imgUrl = targetImageUrls[idx];
      try {
        const fetchedImg = await fetchPublicImageBytes(imgUrl);
        if (!fetchedImg) continue;
        let vision = null;
        if (!geminiVisionExhausted) {
          try {
            vision = await analyzeMediaWithGemini({
              mimeType: fetchedImg.mimeType,
              bytes: fetchedImg.bytes,
              postCaption: item.bodyText,
              postKind: "image",
            });
            notes.push(`img_gemini_${idx + 1}`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            if (/PerDay/i.test(msg)) geminiVisionExhausted = true;
          }
        }
        if (!vision) {
          try {
            vision = await analyzeImageWithGroqFallback({
              mimeType: fetchedImg.mimeType,
              bytes: fetchedImg.bytes,
              postCaption: item.bodyText,
              postKind: "image",
            });
            notes.push(`img_groq_${idx + 1}`);
          } catch {
            // Leave caption intact if both vision providers are unavailable
          }
        }
        if (vision) {
          const label = targetImageUrls.length > 1 ? `Image ${idx + 1} Visual Summary` : "Image Visual Summary";
          updatedBody = `${updatedBody}\n\n${formatVisualExtractionBlock(label, vision)}`;
        }
      } catch {
        // Non-fatal
      }
    }
  }

  return {
    item: { ...item, bodyText: updatedBody.slice(0, 39_000).trim() },
    mediaNotes: notes,
  };
}

// Single-URL diagnostic test mode (--test-url=...)
if (testUrl) {
  const urnMatch = /urn:li:(?:activity|ugcPost|share):\d+/.exec(testUrl);
  const urn = urnMatch?.[0] ?? "urn:li:activity:0";
  const fetched = await fetchPublicLinkedinPage(testUrl);
  if (fetched.kind !== "html") {
    console.log(JSON.stringify(fetched, null, 2));
    process.exit(0);
  }
  const extracted = extractPublicLinkedinPostHtml(fetched.html, {
    urn,
    sourceUrl: urnMatch ? `https://www.linkedin.com/feed/update/${urn}/` : testUrl,
    savedAt: new Date().toISOString(),
    snowflakePublishedAt: decodeLinkedinSnowflakeDate(urn),
  });
  if (extracted.status !== "hydrated") {
    console.log(JSON.stringify(extracted, null, 2));
    process.exit(0);
  }
  const enriched = await enrichHydratedPostMedia(extracted.item, extracted.media);
  console.log(
    JSON.stringify(
      {
        status: "hydrated",
        extractor: extracted.extractor,
        postType: enriched.item.postType,
        authorName: enriched.item.authorName,
        authorProfileUrl: enriched.item.authorProfileUrl,
        mediaDetected: {
          hasDocumentCarousel: Boolean(extracted.media.documentManifestUrl),
          documentTitle: extracted.media.documentTitle,
          documentPageCount: extracted.media.documentPageCount,
          imageCount: extracted.media.imageUrls.length,
          hasReshare: Boolean(extracted.media.resharedText),
          externalLinksCount: extracted.media.externalLinks.length,
          visionTriggered: shouldRunVisionOnPost(extracted.item, extracted.media),
        },
        mediaEnrichmentNotes: enriched.mediaNotes,
        bodyLengthChars: enriched.item.bodyText.length,
        bodyPreview: enriched.item.bodyText.slice(0, 1200),
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

const { csvText, displayName } = readCsvInput(inputPath);
const parsed = parseSavedItemsCsv(csvText);

let existingDbUrns = new Set();
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!skipDb && !backfillMedia && databaseUrl) {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const dbRows = await sql`select urn from public.artifact where urn is not null`;
    existingDbUrns = new Set(dbRows.map((r) => r.urn).filter(Boolean));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const checkpoint = loadCheckpointMap(checkpointPath);

let filteredRows = parsed.rows.filter((row) => {
  const day = (row.savedAt ?? row.snowflakePublishedAt)?.slice(0, 10) ?? "";
  if (sinceDate && day && day < sinceDate) return false;
  if (untilDate && day && day > untilDate) return false;
  return true;
});

const pendingRows = backfillMedia
  ? filteredRows.filter((row) => {
      const prev = checkpoint.get(row.urn);
      return prev && prev.status === "hydrated" && !prev.mediaEnriched;
    })
  : filteredRows.filter((row) => {
      if (existingDbUrns.has(row.urn)) return false;
      const prev = checkpoint.get(row.urn);
      if (!prev) return true;
      if (prev.status === "hydrated" || prev.status === "not_found" || prev.status === "imported") return false;
      if (prev.status === "auth_required" && !retryAuth) return false;
      return true;
    });

const checkpointStats = { hydrated: 0, mediaEnriched: 0, auth_required: 0, not_found: 0, rate_limited: 0, other: 0 };
for (const rec of checkpoint.values()) {
  if (rec.status === "hydrated") {
    checkpointStats.hydrated++;
    if (rec.mediaEnriched) checkpointStats.mediaEnriched++;
  } else if (rec.status === "auth_required") checkpointStats.auth_required++;
  else if (rec.status === "not_found") checkpointStats.not_found++;
  else if (rec.status === "rate_limited") checkpointStats.rate_limited++;
  else checkpointStats.other++;
}

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        file: displayName,
        mode: backfillMedia ? "backfill_media" : "hydrate",
        totalUniqueUrns: parsed.rows.length,
        duplicatesInFile: parsed.duplicatesInFile,
        invalidRows: parsed.invalidRows,
        byYear: parsed.byYear,
        matchingDateFilter: filteredRows.length,
        alreadyInDatabase: filteredRows.filter((r) => existingDbUrns.has(r.urn)).length,
        checkpointPath,
        checkpointStats,
        pendingToProcess: pendingRows.length,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

const queue = probeMode ? selectProbeSample(pendingRows) : pendingRows.slice(0, Math.max(0, limit));
console.log(
  `[flaneur] Signed-out public hydrator (0% LinkedIn account usage · media=${enableMedia} · vision=${enableVision}) · source=${displayName} · queue=${queue.length} (of ${pendingRows.length} pending)`,
);
console.log(`[flaneur] Checkpoint: ${checkpointPath}`);

let stopRequested = false;
process.on("SIGINT", () => {
  stopRequested = true;
  console.log("\n[flaneur] Ctrl+C received — finishing current request and saving summary...");
});

const runStats = {
  attempted: 0,
  hydrated: 0,
  mediaEnrichedCount: 0,
  auth_required: 0,
  not_found: 0,
  rate_limited: 0,
  empty_content: 0,
  error: 0,
  stoppedEarlyReason: null,
};

let consecutiveRateLimits = 0;
const backfilledItems = [];

for (let i = 0; i < queue.length; i++) {
  if (stopRequested) {
    runStats.stoppedEarlyReason = "user_interrupt";
    break;
  }

  const row = queue[i];
  const fetched = await fetchPublicLinkedinPage(row.sourceUrl);
  runStats.attempted++;

  let record;
  let mediaNotes = [];
  if (fetched.kind === "html") {
    consecutiveRateLimits = 0;
    const extracted = extractPublicLinkedinPostHtml(fetched.html, row);
    if (extracted.status === "hydrated") {
      const enriched = await enrichHydratedPostMedia(extracted.item, extracted.media);
      mediaNotes = enriched.mediaNotes;
      if (mediaNotes.length > 0) runStats.mediaEnrichedCount++;
      runStats.hydrated++;
      record = {
        urn: row.urn,
        sourceUrl: row.sourceUrl,
        savedAt: row.savedAt,
        status: "hydrated",
        httpStatus: fetched.httpStatus,
        extractor: extracted.extractor,
        mediaEnriched: enableMedia,
        mediaNotes,
        item: enriched.item,
        checkedAt: new Date().toISOString(),
      };
      if (backfillMedia) backfilledItems.push(enriched.item);
    } else {
      runStats[extracted.status]++;
      record = {
        urn: row.urn,
        sourceUrl: row.sourceUrl,
        savedAt: row.savedAt,
        status: extracted.status,
        httpStatus: fetched.httpStatus,
        reason: extracted.reason,
        checkedAt: new Date().toISOString(),
      };
    }
  } else {
    if (fetched.kind === "rate_limited") {
      consecutiveRateLimits++;
      runStats.rate_limited++;
    } else if (fetched.kind === "auth_required") {
      consecutiveRateLimits = 0;
      runStats.auth_required++;
    } else if (fetched.kind === "not_found") {
      consecutiveRateLimits = 0;
      runStats.not_found++;
    } else {
      runStats.error++;
    }
    record = {
      urn: row.urn,
      sourceUrl: row.sourceUrl,
      savedAt: row.savedAt,
      status: fetched.kind,
      httpStatus: fetched.httpStatus,
      reason: fetched.reason,
      checkedAt: new Date().toISOString(),
    };
  }

  appendCheckpointRecord(checkpointPath, record);
  checkpoint.set(row.urn, record);

  const dateTag = (row.savedAt ?? row.snowflakePublishedAt)?.slice(0, 10) ?? "unknown";
  const mediaTag = mediaNotes.length ? ` · media[${mediaNotes.join(",")}]` : "";
  const detail =
    record.status === "hydrated"
      ? `${record.item.authorName ?? "Unknown"} · ${record.item.postType} (${record.item.bodyText.length} chars${mediaTag})`
      : `${record.reason ?? ""} [http ${record.httpStatus}]`;
  console.log(`[${i + 1}/${queue.length}] ${dateTag} · ${record.status.toUpperCase()} · ${detail}`);

  if (consecutiveRateLimits >= MAX_CONSECUTIVE_RATE_LIMITS) {
    runStats.stoppedEarlyReason = `consecutive_rate_limits_${consecutiveRateLimits}`;
    console.log(
      `\n[flaneur] Paused cleanly after ${consecutiveRateLimits} consecutive HTTP 429/999 responses to respect rate limits. Resume later.`,
    );
    break;
  }

  if (i + 1 < queue.length && !stopRequested) {
    await sleep(randomDelay(delayMinMs, delayMaxMs));
  }
}

const hitRate = runStats.attempted > 0 ? Math.round((runStats.hydrated / runStats.attempted) * 100) : 0;
console.log(
  `\n${JSON.stringify(
    {
      mode: backfillMedia ? "backfill_media" : probeMode ? "probe" : "hydrate",
      hitRatePercent: hitRate,
      ...runStats,
      checkpointPath,
      totalHydratedInCheckpoint: [...checkpoint.values()].filter((r) => r.status === "hydrated").length,
    },
    null,
    2,
  )}`,
);

if (runImport) {
  const hydratedItems = [...checkpoint.values()]
    .filter((r) => r.status === "hydrated" && r.item)
    .map((r) => r.item);
  if (hydratedItems.length === 0) {
    console.log("[flaneur] No hydrated items to import yet.");
    process.exit(0);
  }
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set — cannot run --import.");
    process.exit(1);
  }
  const importBundlePath = resolve(cacheDir, "import-saved-posts-cli.mjs");
  await esbuild.build({
    entryPoints: ["lib/import/saved-posts.ts"],
    outfile: importBundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    tsconfig: "tsconfig.json",
    logLevel: "error",
  });
  const { importSavedPosts } = await import(pathToFileURL(importBundlePath).href);
  const sql = postgres(databaseUrl, { max: 2, idle_timeout: 20, max_lifetime: 300 });
  try {
    console.log(`\n[flaneur] Importing ${hydratedItems.length} hydrated posts into Dormant Substratum...`);
    const summary = await importSavedPosts(sql, hydratedItems, {
      fileName: basename(checkpointPath),
      chunkSize,
      dryRun: false,
      onProgress({ chunkIndex, totalChunks, processed, totalRows, insertedCount, skippedCount }) {
        console.log(
          `[${chunkIndex}/${totalChunks}] ${processed}/${totalRows} · inserted ${insertedCount} · skipped ${skippedCount}`,
        );
      },
    });

    // If backfillMedia enriched already-imported dormant rows with richer body_text/post_type, update them cleanly
    let updatedExistingCount = 0;
    if (backfillMedia && backfilledItems.length > 0) {
      for (const item of backfilledItems) {
        if (!item.urn) continue;
        const updated = await sql`
          update public.artifact a
          set body_text = ${item.bodyText},
              post_type = ${item.postType ?? null},
              item_embedding = null,
              enrichment_prompt_version = null
          from public.object_ref r
          where r.id = a.id
            and r.attention_tier = 'dormant'
            and a.urn = ${item.urn}
            and length(${item.bodyText}) > coalesce(length(a.body_text), 0)
          returning a.id
        `;
        if (updated.length > 0) updatedExistingCount++;
      }
    }

    console.log(JSON.stringify({ ...summary, updatedExistingCount }, null, 2));
  } finally {
    await sql.end({ timeout: 5 });
  }
}
