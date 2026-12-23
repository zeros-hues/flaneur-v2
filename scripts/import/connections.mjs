// CLI entrypoint for bulk-importing LinkedIn Connections.csv into the Dormant Substratum.
// Usage: node scripts/import/connections.mjs <path/to/Connections.csv> [--dry-run] [--chunk-size=40]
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
  console.error("Usage: node scripts/import/connections.mjs <path/to/Connections.csv> [--dry-run] [--chunk-size=40]");
  process.exit(1);
}

const dryRun = args.includes("--dry-run");
const chunkArg = args.find((arg) => arg.startsWith("--chunk-size="));
const chunkSize = chunkArg ? Number(chunkArg.split("=")[1]) : undefined;

loadEnv();

const cacheDir = resolve("node_modules/.cache/flaneur");
mkdirSync(cacheDir, { recursive: true });
const outfile = resolve(cacheDir, "import-connections-cli.mjs");
await esbuild.build({
  entryPoints: ["lib/import/connections-csv.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  tsconfig: "tsconfig.json",
  logLevel: "error",
});

const { importConnectionsCsv } = await import(pathToFileURL(outfile).href);
const csvText = readFileSync(resolve(filePath), "utf8");

if (dryRun) {
  const summary = await importConnectionsCsv(null, csvText, {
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

const sql = postgres(databaseUrl, { max: 2 });
try {
  const summary = await importConnectionsCsv(sql, csvText, {
    fileName: basename(filePath),
    chunkSize,
    dryRun: false,
  });
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await sql.end({ timeout: 5 });
}
