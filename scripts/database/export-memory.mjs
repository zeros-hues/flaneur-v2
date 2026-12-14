// Administrative read-only opt-in. Default never loads .env or opens a database.
import { build } from 'esbuild';
import { mkdir, writeFile, realpath } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
if (process.argv.length === 2) {
  console.log(JSON.stringify({ status: 'prepared', databaseAccess: false, outputWritten: false }));
} else if (process.argv.length !== 5 || process.argv[2] !== '--read-only' || process.argv[3] !== '--name' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.json$/.test(process.argv[4])) {
  console.error(JSON.stringify({ status: 'failed', code: 'EXPORT_ARGUMENTS_INVALID' })); process.exitCode = 1;
} else {
  let client;
  try {
    const root = await realpath(process.cwd());
    let actual = root;
    // Verify each existing ancestor before creating a child; never follow a cache symlink outside the workspace.
    for (const segment of ['node_modules','.cache','flaneur','exports']) {
      const next = join(actual, segment);
      try { actual = await realpath(next); }
      catch (error) { if(error.code !== 'ENOENT')throw error; await mkdir(next); actual = await realpath(next); }
      if (!actual.startsWith(root + '\\') && !actual.startsWith(root + '/')) throw new Error('EXPORT_PATH_INVALID');
    }
    const bundle = await build({ entryPoints: ['scripts/database/export-memory.ts'], bundle: true, write: false, platform: 'node', format: 'esm', packages: 'external' });
    const modulePath = join(dirname(actual),'export-memory.mjs'); await writeFile(modulePath, bundle.outputFiles[0].contents);
    const { exportMemory } = await import(pathToFileURL(modulePath).href);
    const { default: postgres } = await import('postgres');
    const { databaseUrl } = await import('../phase0/environment.mjs');
    client = postgres(databaseUrl('DIRECT_URL'), { max: 1, connect_timeout: 15, onnotice: () => {} });
    const result = await exportMemory(client, join(actual, process.argv[4]));
    console.log(JSON.stringify({ status: 'exported', readOnly: true, ...result }));
  } catch {
    console.error(JSON.stringify({ status: 'failed', code: 'MEMORY_EXPORT_FAILED' })); process.exitCode = 1;
  } finally { await client?.end({ timeout: 2 }); }
}
