// CLI entrypoint for batched, RPM-paced Gemini embedding of Dormant Substratum records.
// Usage: node scripts/import/embed-dormant.mjs [--target=both|person|artifact] [--batch-size=80] [--rpm=30] [--max-batches=N] [--dry-run] [--after-person=<uuid>] [--after-artifact=<uuid>]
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

const target = flag("--target") ?? "both";
const batchSize = flag("--batch-size") ? Number(flag("--batch-size")) : undefined;
const requestsPerMinute = flag("--rpm") ? Number(flag("--rpm")) : undefined;
const maxBatches = flag("--max-batches") ? Number(flag("--max-batches")) : undefined;
const personAfterId = flag("--after-person") ?? null;
const artifactAfterId = flag("--after-artifact") ?? null;
const dryRun = args.includes("--dry-run");

loadEnv();

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const cacheDir = resolve("node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });
const outfile = resolve(cacheDir, "embed-dormant-cli.mjs");
await esbuild.build({
  entryPoints: ["lib/processing/batch-embed.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "error",
});

const { runDormantBatchEmbed } = await import(pathToFileURL(outfile).href);
const sql = postgres(databaseUrl, { max: 2 });
try {
  const result = await runDormantBatchEmbed(sql, {
    target,
    batchSize,
    requestsPerMinute,
    maxBatches,
    dryRun,
    cursor: { personAfterId, artifactAfterId },
  });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
