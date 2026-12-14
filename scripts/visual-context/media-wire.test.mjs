import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { api as server, mediaFixture } from './media-fixture.mjs';
const bundle = await build({ stdin: { contents: `export * from './extension/lib/media-wire';
export * from './lib/capture/v2-contract';`, resolveDir: process.cwd() }, bundle: true, write: false, platform: 'node', format: 'esm' });
const wire = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
async function fixture() {
  const f = mediaFixture();
  const envelope = { version: 2, requestId: f.parent.requestId, adapterId: 'linkedin', kind: 'social_post',
    sourceUrl: f.parent.sourceUrl, html: `<div role="listitem" componentkey="update-card-focus-fixture"><p>Synthetic source</p><img src="${f.src}"></div>`,
    reasonForNoticing: '  Synthetic note — exact whitespace  ', urn: 'urn:li:activity:1234567890', extensionVersion: 'fixture', clientCapturedAt: f.at };
  const prepared = await wire.prepareMediaWire(envelope, f.input.selection, f.input.intentId, f.at, ['https://media.invalid']);
  f.parent.payloadHash = wire.captureFingerprint(wire.captureV2.parse(envelope));
  return { ...f, envelope, prepared };
}
test('browser wire hashes match server canonical domains, preserving exact parent bytes and note', async () => {
  const f = await fixture(), p = f.prepared;
  assert.deepEqual(p.envelope, f.envelope);
  assert.equal(p.registration.parentPayloadHash, f.parent.payloadHash);
  assert.equal(p.registration.snapshotContentHash, f.parent.contentHash);
  assert.equal(p.registrationHash, server.hashContract('media-registration-v1', server.mediaRegistration.parse(p.registration)));
  assert.equal(p.selectionHash, server.hashContract('media-selection-v1', p.registration.selection));
  assert.notEqual(p.localPayloadHash, p.registration.parentPayloadHash);
  const reordered = Object.fromEntries(Object.entries(f.envelope).reverse());
  assert.deepEqual(await wire.prepareMediaWire(reordered, f.input.selection, f.input.intentId.toUpperCase(), f.at, ['https://media.invalid']), p);
});
test('real disabled handler factory accepts synthetic wire registration/upload and browser verifies returned receipt', async () => {
  const f = await fixture(); let decoded = 0;
  const handlers = server.mediaHandlers({ store: f.store, origins: ['https://media.invalid'], enabled: () => true,
    captureAuthorized: () => true, ownerAuthorized: async () => null, decode: async () => { decoded++; return f.decoded; } });
  const registration = await handlers.register(new Request('https://app.invalid/media', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(f.prepared.registration) }));
  assert.equal(registration.status, 200);
  const ack = await registration.json(); assert.equal(ack.snapshotId, f.parent.snapshotId);
  assert.equal(ack.registrationHash, f.prepared.registrationHash); assert.equal(ack.selectionHash, f.prepared.selectionHash);
  const upload = await handlers.upload(new Request('https://app.invalid/media', { method: 'PUT',
    headers: { 'content-type': 'image/png', 'x-media-upload': JSON.stringify(f.upload) }, body: f.bytes }), f.input.intentId);
  assert.equal(upload.status, 200); assert.equal(decoded, 1);
  const result = await upload.json(); assert.equal(result.state, 'stored');
  assert.equal(await wire.verifyMediaWireReceipt(f.prepared, ack.snapshotId, f.upload, f.bytes, 'image/png', result.receipt), true);
});
test('wire resource validation rejects lab URLs, unreviewed origins and ambiguous selection shapes', async () => {
  const f = await fixture();
  for (const selection of [ { ...f.input.selection, src: 'chrome-extension://lab/image.png', resolvedUrl: 'chrome-extension://lab/image.png' },
    { ...f.input.selection, src: 'http://media.invalid/image.png', resolvedUrl: 'http://media.invalid/image.png' },
    { ...f.input.selection, src: 'https://user:secret@media.invalid/image.png', resolvedUrl: 'https://user:secret@media.invalid/image.png' },
    { ...f.input.selection, src: f.src + '#fragment', resolvedUrl: f.src + '#fragment' },
    { ...f.input.selection, resolvedUrl: 'https://media.invalid/different.png' },
    { ...f.input.selection, path: [] }, { ...f.input.selection, path: [4096] },
    { ...f.input.selection, path: [0.5] }, { ...f.input.selection, base: 'https://media.invalid' } ]) {
    await assert.rejects(wire.prepareMediaWire(f.envelope, selection, f.input.intentId, f.at, ['https://media.invalid']));
  }
  await assert.rejects(wire.prepareMediaWire(f.envelope, f.input.selection, f.input.intentId, f.at, []));
  await assert.rejects(wire.prepareMediaWire({ ...f.envelope, kind: 'profile_page', urn: null }, f.input.selection, f.input.intentId, f.at, ['https://media.invalid']));
});
test('server independently rejects wrong cleaned-node path and local hash substituted for server hash', async () => {
  const f = await fixture();
  await assert.rejects(server.registerMedia(f.store, { ...f.prepared.registration, selection: { ...f.input.selection, path: [0] } }, ['https://media.invalid']), /media_selection_unbound/);
  await assert.rejects(server.registerMedia(f.store, { ...f.prepared.registration, parentPayloadHash: f.prepared.localPayloadHash }, ['https://media.invalid']), /media_parent_binding_conflict/);
  assert.equal(f.rows().length, 0);
});
test('receipt proof rejects changed identities, bytes, generation metadata and forged digest', async () => {
  const f = await fixture();
  await server.registerMedia(f.store, f.prepared.registration, ['https://media.invalid']);
  const receipt = await server.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);
  for (const patch of [{ intentId: randomUUID() }, { requestId: randomUUID() }, { snapshotId: randomUUID() },
    { registrationHash: 'a'.repeat(64) }, { selectionHash: 'b'.repeat(64) }, { byteHash: 'c'.repeat(64) },
    { byteLength: 1 }, { mime: 'image/jpeg' }, { width: 0 }, { height: 16_000_001 }, { validation: '' },
    { acquiredAt: '2026-11-09T01:00:00.000Z' }, { storedAt: 'invalid' }, { receiptHash: 'd'.repeat(64) }, { extra: true }]) {
    assert.equal(await wire.verifyMediaWireReceipt(f.prepared, f.parent.snapshotId, f.upload, f.bytes, 'image/png', { ...receipt, ...patch }), false);
  }
  assert.equal(await wire.verifyMediaWireReceipt(f.prepared, f.parent.snapshotId, f.upload, Buffer.from('changed'), 'image/png', receipt), false);
  assert.equal(await wire.verifyMediaWireReceipt(f.prepared, f.parent.snapshotId, { ...f.upload, expectedGeneration: 0 }, f.bytes, 'image/png', receipt), false);
  assert.equal(await wire.verifyMediaWireReceipt({ ...f.prepared, localPayloadHash: 'a'.repeat(64) }, f.parent.snapshotId, f.upload, f.bytes, 'image/png', receipt), false);
});
test('handler remains disabled by default and calls no decoder or store mutation', async () => {
  const f = await fixture();
  const handlers = server.mediaHandlers({ store: f.store, origins: [], captureAuthorized: () => true,
    ownerAuthorized: async () => null, decode: async () => assert.fail('must stay disabled') });
  const response = await handlers.register(new Request('https://app.invalid/media', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(f.prepared.registration) }));
  assert.equal(response.status, 503); assert.equal(f.rows().length, 0);
});
