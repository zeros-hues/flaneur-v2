import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readMigrationFiles } from 'drizzle-orm/migrator';

function normalizeSql(text) {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter(line => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !trimmed.startsWith('--') && trimmed !== '--> statement-breakpoint';
    })
    .join('\n')
    .trim();
}

test('migration 0019_snapshot_media is registered in _journal.json and splits into 19 DDL statements', async () => {
  const journal = JSON.parse(await readFile('db/migrations/meta/_journal.json', 'utf8'));
  assert.equal(journal.entries.length, 20);
  const entry = journal.entries[19];
  assert.equal(entry.idx, 19);
  assert.equal(entry.tag, '0019_snapshot_media');
  assert.equal(entry.breakpoints, true);
  assert.ok(entry.when > journal.entries[18].when);

  const raw = await readFile('db/migrations/0019_snapshot_media.sql');
  const expectedHash = createHash('sha256').update(raw).digest('hex');

  const migrations = readMigrationFiles({ migrationsFolder: 'db/migrations' });
  assert.equal(migrations.length, 20);
  const m19 = migrations[19];
  assert.equal(m19.hash, expectedHash);
  assert.equal(m19.folderMillis, entry.when);
  assert.equal(m19.sql.length, 19);
  assert.ok(m19.sql.every(stmt => stmt.trim().length > 0));

  const counts = {
    table: m19.sql.filter(s => /\bCREATE TABLE\b/.test(s)).length,
    func: m19.sql.filter(s => /\bCREATE FUNCTION\b/.test(s)).length,
    trigger: m19.sql.filter(s => /\bCREATE TRIGGER\b/.test(s)).length,
    constraintTrigger: m19.sql.filter(s => /\bCREATE CONSTRAINT TRIGGER\b/.test(s)).length,
  };
  assert.deepEqual(counts, { table: 4, func: 3, trigger: 8, constraintTrigger: 4 });
});

test('migration 0019_snapshot_media SQL matches the verified snapshot_media_v1.sql draft verbatim', async () => {
  const [draft, promoted] = await Promise.all([
    readFile('docs/database/drafts/snapshot_media_v1.sql', 'utf8'),
    readFile('db/migrations/0019_snapshot_media.sql', 'utf8'),
  ]);
  assert.equal(normalizeSql(promoted), normalizeSql(draft));

  const lock1 = promoted.indexOf('pg_advisory_xact_lock(1790703955,1)');
  const lock3 = promoted.indexOf('pg_advisory_xact_lock(1790703955,3)');
  assert.ok(lock1 !== -1 && lock3 !== -1 && lock1 < lock3);
});
