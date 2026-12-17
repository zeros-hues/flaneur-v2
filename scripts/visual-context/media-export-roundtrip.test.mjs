import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { api, completeSource, mediaFixture } from './media-fixture.mjs';

function tableRows(doc, name) {
  const table = doc.tables.find(t => t.name === name);
  assert.ok(table, `missing table ${name}`);
  return table.rows.map(row => Object.fromEntries(table.columns.map((c, i) => [c.name, row[i]])));
}

test('v5 memory export round-trips all five media lifecycle states with exact binary and tombstone fidelity', async () => {
  // 1. registered
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    const doc = await api.buildMemoryExport(completeSource(f).source);
    assert.equal(doc.version, 5);
    assert.equal(doc.schemaTag, 'media-preservation-v1');
    assert.equal(doc.tables.length, 46);
    assert.equal(tableRows(doc, 'snapshot_media_state')[0].state, 'registered');
    assert.equal(tableRows(doc, 'snapshot_media_receipt').length, 0);
    assert.equal(tableRows(doc, 'snapshot_media_payload').length, 0);
  }

  // 2. stored
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    const doc = await api.buildMemoryExport(completeSource(f).source);
    assert.equal(doc.version, 5);
    const payloads = tableRows(doc, 'snapshot_media_payload');
    assert.equal(payloads.length, 1);
    const restored = Buffer.from(payloads[0].bytes.slice(2), 'hex');
    assert.deepEqual(restored, f.bytes);
    assert.equal(api.hashBytes(restored), f.decoded.byteHash);
  }

  // 3. withdrawn (retains original bytes + receipt, generation = 2)
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    await api.retireMedia(f.store, f.input.intentId, 'withdraw');
    const doc = await api.buildMemoryExport(completeSource(f).source);
    assert.equal(tableRows(doc, 'snapshot_media_state')[0].state, 'withdrawn');
    assert.equal(tableRows(doc, 'snapshot_media_state')[0].generation, '2');
    assert.equal(tableRows(doc, 'snapshot_media_payload').length, 1);
    assert.equal(tableRows(doc, 'snapshot_media_receipt').length, 1);
  }

  // 4. erased (strips selection + payload, retains tombstone + receipt)
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    await api.retireMedia(f.store, f.input.intentId, 'erase');
    const doc = await api.buildMemoryExport(completeSource(f).source);
    const state = tableRows(doc, 'snapshot_media_state')[0];
    assert.equal(state.state, 'erased');
    assert.equal(state.generation, '2');
    assert.equal(state.selection, null);
    assert.equal(tableRows(doc, 'snapshot_media_payload').length, 0);
    assert.equal(tableRows(doc, 'snapshot_media_receipt').length, 1);
  }

  // 5. cancelled (strips selection, 0 receipts, 0 payloads, retains tombstone)
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.retireMedia(f.store, f.input.intentId, 'cancel');
    const doc = await api.buildMemoryExport(completeSource(f).source);
    const state = tableRows(doc, 'snapshot_media_state')[0];
    assert.equal(state.state, 'cancelled');
    assert.equal(state.generation, '2');
    assert.equal(state.selection, null);
    assert.equal(tableRows(doc, 'snapshot_media_receipt').length, 0);
    assert.equal(tableRows(doc, 'snapshot_media_payload').length, 0);
  }
});

test('v5 export verifier rejects tampered bytes, missing payload, stale selection, and partial catalogs', async () => {
  // Tampered payload bytes fail digest check.
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    const cs = completeSource(f);
    cs.records.snapshot_media_payload[0].bytes = '\\x' + Buffer.from('corrupted bytes of different value').toString('hex');
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_MEDIA_INCOMPLETE/);
  }

  // Stored row missing payload fails closed.
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    const cs = completeSource(f);
    cs.records.snapshot_media_payload = [];
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_MEDIA_INCOMPLETE/);
  }

  // Erased row retaining payload fails closed.
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
    await api.retireMedia(f.store, f.input.intentId, 'erase');
    const cs = completeSource(f);
    cs.records.snapshot_media_payload.push({ intent_id: f.input.intentId, bytes: '\\x' + f.bytes.toString('hex') });
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_MEDIA_INCOMPLETE/);
  }

  // Erased row retaining private selection fails closed.
  {
    const f = mediaFixture();
    await api.registerMedia(f.store, f.input, ['https://media.invalid']);
    await api.retireMedia(f.store, f.input.intentId, 'erase');
    const cs = completeSource(f);
    cs.records.snapshot_media_state[0].selection = JSON.stringify(f.input.selection);
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_MEDIA_INCOMPLETE/);
  }

  // Partial media catalog fails closed with EXPORT_SCHEMA_UNREVIEWED.
  {
    const f = mediaFixture();
    const cs = completeSource(f);
    cs.tables.splice(cs.tables.findIndex(t => t.name === 'snapshot_media_payload'), 1);
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_SCHEMA_UNREVIEWED/);
  }

  // Media tables without 0018 processing_index_receipt fail closed.
  {
    const f = mediaFixture();
    const cs = completeSource(f);
    cs.tables.splice(cs.tables.findIndex(t => t.name === 'processing_index_receipt'), 1);
    await assert.rejects(api.buildMemoryExport(cs.source), /EXPORT_SCHEMA_UNREVIEWED/);
  }
});

test('writeLocalMemoryExport publishes verified v5 file atomically and refuses to overwrite existing files', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'flaneur-v5-export-'));
  t.after(async () => {
    const target = resolve(dir), base = resolve(tmpdir());
    if (dirname(target) === base && target.startsWith(join(base, 'flaneur-v5-export-'))) {
      await rm(target, { recursive: true, force: true, maxRetries: 5 });
    }
  });

  const f = mediaFixture();
  await api.registerMedia(f.store, f.input, ['https://media.invalid']);
  await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
  const destination = join(dir, 'notebook-v5.json');

  const written = await api.writeLocalMemoryExport(completeSource(f).source, destination);
  assert.equal(written.version, 5);
  assert.ok(written.bytes > 0);

  const parsed = JSON.parse(await readFile(destination, 'utf8'));
  assert.equal(parsed.version, 5);
  assert.equal(parsed.schemaTag, 'media-preservation-v1');
  const restored = Buffer.from(tableRows(parsed, 'snapshot_media_payload')[0].bytes.slice(2), 'hex');
  assert.deepEqual(restored, f.bytes);

  // Second write to the same destination must fail rather than overwrite.
  await assert.rejects(api.writeLocalMemoryExport(completeSource(f).source, destination), /EEXIST/);
});
