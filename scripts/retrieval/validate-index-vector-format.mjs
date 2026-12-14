import assert from 'node:assert/strict';
import { build } from 'esbuild';
import postgres from 'postgres';
import { databaseUrl, safeFailure } from '../phase0/environment.mjs';

// Only synthetic constants are sent to Postgres. No tables or providers accessed.
if (process.argv[2] !== '--live') {
  console.log(JSON.stringify({ status: 'prepared', databaseAccess: false, providerCalls: false }));
} else {
  let db;
  try {
    const bundled = await build({ stdin: { contents: "export {storedVectorDigest} from './lib/processing/index-receipt';", resolveDir: process.cwd() },
      bundle: true, write: false, platform: 'node', format: 'esm' });
    const { storedVectorDigest } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
    db = postgres(databaseUrl('DIRECT_URL'), { max: 1, connect_timeout: 15, onnotice: () => {} });
    const cases = [[0.1, -0.2, 0.3], [1, 0, -0], [1.00000001, 1.0000001, -1.0000001],
      [3.4028234663852886e38, -3.4028234663852886e38, 1], [1.1754943508222875e-38, 1, -1],
      Array.from({ length: 768 }, (_, i) => Math.sin(i + 1) / 10)];
    let checks = 0;
    await db.begin('isolation level repeatable read read only', async sql => {
      await sql`set local statement_timeout='15s'`;
      const [mode] = await sql`show transaction_read_only`;
      assert.equal(mode.transaction_read_only, 'on'); checks++;
      for (const values of cases) {
        const literal = JSON.stringify(values);
        const [row] = await sql`select (${literal}::vector)::text as value, vector_dims(${literal}::vector) as dimensions`;
        const stored = JSON.parse(row.value);
        assert.equal(row.dimensions, values.length); checks++;
        assert.equal(storedVectorDigest(stored, 'synthetic-model', values.length),
          storedVectorDigest(values, 'synthetic-model', values.length)); checks++;
        assert.deepEqual(stored.map(v => Math.fround(v) || 0), values.map(v => Math.fround(v) || 0)); checks++;
      }
    });
    console.log(JSON.stringify({ status: 'passed', checks, syntheticVectors: cases.length,
      databaseReadOnly: true, tableAccess: false, providerCalls: false, rawSourceIncluded: false }));
  } catch (error) { safeFailure(error); process.exitCode = 1; }
  finally { if (db) await db.end({ timeout: 2 }); }
}
