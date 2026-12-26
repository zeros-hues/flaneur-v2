// CLI entrypoint for bulk-importing LinkedIn Saved Posts JSON or JSONL into the Dormant Substratum.
// Usage: node scripts/import/saved-posts.mjs <path/to/saved-posts.json|jsonl> [--dry-run] [--chunk-size=25]
import * as esbuild from "esbuild";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";

function loadEnv() {
  if (!existsSync(".env")) return;
  process.loadEnvFile(".env");
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const key = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
    const value = key ? process.env[key] : undefined;
    if (key && value) process.env[key] = value.trim().replace(/^"(.*)"$/, "$1");
  }
}

const args = process.argv.slice(2);
const filePath = args.find((arg) => !arg.startsWith("--"));
if (!filePath) {
  console.error("Usage: node scripts/import/saved-posts.mjs <path/to/saved-posts.json> [--dry-run] [--chunk-size=40]");
  process.exit(1);
}

const dryRun = args.includes("--dry-run");
const chunkArg = args.find((arg) => arg.startsWith("--chunk-size="));
const chunkSize = chunkArg ? Number(chunkArg.split("=")[1]) : 25;

loadEnv();

const cacheDir = resolve("node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });
const outfile = resolve(cacheDir, "import-saved-posts-cli.mjs");
await esbuild.build({
  entryPoints: ["lib/import/saved-posts.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "error",
});

function loadSavedPostItems(resolvedPath) {
  const rawText = readFileSync(resolvedPath, "utf8").trim();
  if (!rawText) return [];

  if (resolvedPath.toLowerCase().endsWith(".jsonl")) {
    const items = [];
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let row;
      try {
        row = JSON.parse(trimmed);
      } catch {
        continue;
      }
      if (row && typeof row === "object" && row.status === "hydrated" && row.item) {
        items.push(row.item);
      } else if (row && typeof row === "object" && typeof row.sourceUrl === "string" && typeof row.bodyText === "string") {
        items.push(row);
      }
    }
    return items;
  }

  const rawJson = JSON.parse(rawText);
  if (Array.isArray(rawJson)) return rawJson;
  if (Array.isArray(rawJson?.items)) return rawJson.items;
  return null;
}

const { importSavedPosts } = await import(pathToFileURL(outfile).href);
const items = loadSavedPostItems(resolve(filePath));
if (!items) {
  console.error("Expected a JSON array, { items: [...] }, or hydrator JSONL file.");
  process.exit(1);
}

if (dryRun) {
  const summary = await importSavedPosts(null, items, {
    fileName: basename(filePath),
    chunkSize,
    dryRun: true,
  });
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const sql = postgres(databaseUrl, { max: 2, idle_timeout: 20, max_lifetime: 300 });
try {
  const summary = await importSavedPosts(sql, items, {
    fileName: basename(filePath),
    chunkSize,
    dryRun: false,
    onProgress({ chunkIndex, totalChunks, processed, totalRows, insertedCount, skippedCount }) {
      console.log(
        `[${chunkIndex}/${totalChunks}] ${processed}/${totalRows} · inserted ${insertedCount} · skipped ${skippedCount}`,
      );
    },
  });
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
