import test from 'node:test';
import assert from 'node:assert/strict';
import { registerModel, commitModel, retireModel, exportModel, byteHash } from './preservation-model.mjs';

function fixture() {
  const parent = { requestId: 'synthetic-parent', snapshotId: 'synthetic-snapshot', payloadHash: 'canonical-parent-hash',
    contentHash: 'stored-html-hash', active: true, enrolled: true };
  const selection = { path: [1, 1], src: 'https://media.invalid/selected.png', url: 'https://media.invalid/selected.png' };
  const request = { intentId: 'synthetic-intent', parentRequestId: parent.requestId,
    parentPayloadHash: parent.payloadHash, snapshotContentHash: parent.contentHash, selection };
  let rows = new Map(), tail = Promise.resolve(), failWrite = false;
  const clone = row => row ? { ...structuredClone(row), bytes: row.bytes ? Buffer.from(row.bytes) : null } : null;
  const store = {
    transaction(work) {
      const run = tail.then(async () => {
        const pending = new Map([...rows].map(([id, row]) => [id, clone(row)]));
        const result = await work({
          parent: async id => id === parent.requestId ? { ...parent } : null,
          selectionBound: async (_, supplied) => JSON.stringify(supplied) === JSON.stringify(selection),
          byId: async id => clone(pending.get(id)),
          byParent: async id => clone([...pending.values()].find(row => row.requestId === id)),
          put: async row => { pending.set(row.id, clone(row)); if (failWrite) throw new Error('SYNTHETIC_COMMIT_FAILURE'); },
        });
        rows = pending; return clone(result);
      });
      tail = run.catch(() => {}); return run;
    },
  };
  const bytes = Buffer.from('synthetic-decoder-output-placeholder');
  const validated = { bytes, byteHash: byteHash(bytes), mime: 'image/png', width: 12, height: 8, acquiredAt: '2026-11-09T00:00:00Z' };
  return { parent, request, store, validated, rows: () => [...rows.values()].map(clone), fail: () => { failWrite = true; } };
}
test('concurrent same-intent registration remains one bound record', async () => {
  const f = fixture(); const [a, b] = await Promise.all([registerModel(f.store, f.request), registerModel(f.store, f.request)]);
  assert.equal(a.fingerprint, b.fingerprint); assert.equal(f.rows().length, 1);
  assert.equal(a.snapshotId, f.parent.snapshotId);
});
test('a second intent ID cannot attach a replacement to the same Save', async () => {
  const f = fixture(); await registerModel(f.store, f.request);
  await assert.rejects(registerModel(f.store, { ...f.request, intentId: 'replacement' }), /MEDIA_PARENT_ALREADY_HAS_INTENT/);
});
test('parent hash, stored source hash, selection and unapproved parent fail closed', async () => {
  const f = fixture();
  for (const key of ['parentPayloadHash', 'snapshotContentHash'])
    await assert.rejects(registerModel(f.store, { ...f.request, [key]: 'wrong' }), /MEDIA_PARENT_BINDING_CONFLICT/);
  await assert.rejects(registerModel(f.store, { ...f.request, selection: { path: [0], src: 'other' } }), /MEDIA_SELECTION_UNBOUND/);
  f.parent.enrolled = false;
  await assert.rejects(registerModel(f.store, f.request), /MEDIA_PARENT_UNAVAILABLE/); assert.equal(f.rows().length, 0);
});
test('same intent cannot change its immutable registration fingerprint', async () => {
  const f = fixture(); await registerModel(f.store, f.request);
  await assert.rejects(registerModel(f.store, { ...f.request, extra: 'changed-payload' }), /MEDIA_INTENT_CONFLICT/);
});
test('concurrent byte commits and lost-ack replay preserve one receipt', async () => {
  const f = fixture(); await registerModel(f.store, f.request);
  const [a, b] = await Promise.all([commitModel(f.store, f.request.intentId, 1, f.validated), commitModel(f.store, f.request.intentId, 1, f.validated)]);
  assert.deepEqual(a.receipt, b.receipt); assert.equal(f.rows().length, 1); assert.equal(a.state, 'stored');
});
test('changed successful byte payload conflicts; supplied hash must match actual bytes', async () => {
  const f = fixture(); await registerModel(f.store, f.request); await commitModel(f.store, f.request.intentId, 1, f.validated);
  const bytes = Buffer.from('different');
  await assert.rejects(commitModel(f.store, f.request.intentId, 1, { ...f.validated, bytes, byteHash: byteHash(bytes) }), /MEDIA_BYTES_CONFLICT/);
  await assert.rejects(commitModel(f.store, f.request.intentId, 1, { ...f.validated, byteHash: 'false' }), /MEDIA_BYTES_MISMATCH/);
  assert.equal(f.rows()[0].receipt.byteHash, f.validated.byteHash);
});
test('withdrawal while decoder runs fences its eventual commit', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request);
  await retireModel(f.store, row.id, 'withdraw');
  await assert.rejects(commitModel(f.store, row.id, row.generation, f.validated), /MEDIA_STALE_GENERATION/);
  assert.equal(f.rows()[0].bytes, null);
});
test('parent archival before commit prevents attaching bytes', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request); f.parent.active = false;
  await assert.rejects(commitModel(f.store, row.id, 1, f.validated), /MEDIA_PARENT_UNAVAILABLE/);
  assert.equal(f.rows()[0].state, 'registered');
});
test('commit failure after staging bytes rolls back bytes and receipt', async () => {
  const f = fixture(); await registerModel(f.store, f.request); f.fail();
  await assert.rejects(commitModel(f.store, f.request.intentId, 1, f.validated), /SYNTHETIC_COMMIT_FAILURE/);
  assert.equal(f.rows()[0].state, 'registered'); assert.equal(f.rows()[0].receipt, null); assert.equal(f.rows()[0].bytes, null);
});
test('erasure removes bytes and delayed upload/register cannot revive intent or Save', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request); await commitModel(f.store, row.id, 1, f.validated);
  const erased = await retireModel(f.store, row.id, 'erase'); assert.equal(erased.bytes, null);
  await assert.rejects(commitModel(f.store, row.id, 1, f.validated), /MEDIA_GONE/);
  await assert.rejects(registerModel(f.store, f.request), /MEDIA_GONE/);
  await assert.rejects(registerModel(f.store, { ...f.request, intentId: 'replacement' }), /MEDIA_PARENT_ALREADY_HAS_INTENT/);
  assert.equal((await retireModel(f.store, row.id, 'erase')).generation, erased.generation);
});
test('withdrawn media retains exportable source bytes; erasure is explicit absence', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request); await commitModel(f.store, row.id, 1, f.validated);
  await retireModel(f.store, row.id, 'withdraw');
  assert.equal(JSON.parse(exportModel(f.rows(), 10000)).rows[0].bytes, f.validated.bytes.toString('hex'));
  await retireModel(f.store, row.id, 'erase');
  const exported = JSON.parse(exportModel(f.rows(), 10000)).rows[0];
  assert.equal(exported.bytes, null); assert.equal(exported.state, 'erased'); assert.ok(exported.receipt);
});
test('missing/corrupt stored bytes fail export rather than silently omit them', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request); await commitModel(f.store, row.id, 1, f.validated);
  for (const bytes of [null, Buffer.from('corrupt')])
    assert.throws(() => exportModel([{ ...f.rows()[0], bytes }], 10000), /MEDIA_EXPORT_INCOMPLETE/);
});
test('export size bound fails explicitly; no partial success document', async () => {
  const f = fixture(); await registerModel(f.store, f.request);
  assert.throws(() => exportModel(f.rows(), 10), /MEDIA_EXPORT_SIZE_LIMIT/);
});
test('cancellation fences an unstored intent; stored bytes require explicit erasure', async () => {
  const f = fixture(); const row = await registerModel(f.store, f.request);
  await retireModel(f.store, row.id, 'cancel');
  await assert.rejects(commitModel(f.store, row.id, 1, f.validated), /MEDIA_GONE/);
  const g = fixture(); await registerModel(g.store, g.request); await commitModel(g.store, row.id, 1, g.validated);
  await assert.rejects(retireModel(g.store, row.id, 'cancel'), /MEDIA_CANCEL_REQUIRES_UNSTORED/);
  assert.ok(g.rows()[0].bytes);
});
