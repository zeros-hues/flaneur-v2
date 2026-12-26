// CLI entrypoint for semantic distillation (`synthesis:dormant_post_v1`) + enriched re-embedding
// of Dormant Substratum saved posts (Groq primary + Gemini 3.5 Flash-Lite automatic fallback).
//
// Usage:
//   node scripts/import/synthesize-dormant-posts.mjs [--limit=100] [--since=2025-01-01] [--provider=auto|groq|gemini] [--rpm=15] [--no-embed] [--dry-run]
import * as esbuild from "esbuild";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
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
const flag = (prefix) => args.find((arg) => arg.startsWith(`${prefix}=`))?.slice(prefix.length + 1);

const limit = flag("--limit") ? Number(flag("--limit")) : 50;
const since = flag("--since") ?? null;
const provider = flag("--provider") ?? "auto";
const rpm = flag("--rpm") ? Number(flag("--rpm")) : 15;
const dryRun = args.includes("--dry-run");
const reembed = !args.includes("--no-embed");

loadEnv();

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const cacheDir = resolve("node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });
const outfile = resolve(cacheDir, "synthesize-dormant-posts-cli.mjs");

await esbuild.build({
  entryPoints: ["lib/processing/dormant-post-synthesis.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "error",
});

const { runDormantPostSynthesisBatch } = await import(pathToFileURL(outfile).href);

const sql = postgres(databaseUrl, { max: 2 });
try {
  console.log(
    `[flaneur] Dormant post synthesis (provider=${provider}, limit=${limit}, since=${since ?? "all"}, rpm=${rpm}, reembed=${reembed})`,
  );
  const summary = await runDormantPostSynthesisBatch(sql, {
    limit,
    since,
    provider,
    requestsPerMinute: rpm,
    reembed,
    dryRun,
    onProgress({ index, total, authorHeadline, archetype, thesis, model }) {
      const who = (authorHeadline ?? "Unknown").slice(0, 32);
      console.log(`[${index}/${total}] ${who} · ${archetype} (${model}) -> ${thesis.slice(0, 90)}`);
    },
  });
  console.log(`\n${JSON.stringify(summary, null, 2)}`);
} finally {
  await sql.end({ timeout: 5 });
}
