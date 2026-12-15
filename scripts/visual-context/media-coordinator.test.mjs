import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { api as server, mediaFixture } from './media-fixture.mjs';

const bundle = await build({
  stdin: {
    contents: `
      export * from './extension/lib/media-wire';
      export * from './extension/lib/media-journal';
      export * from './extension/lib/media-delivery';
      export * from './extension/lib/media-coordinator';
      export * from './extension/lib/capture-queue';
      export * from './extension/lib/capture-v2';
      export * from './extension/lib/messages';
      export * from './lib/capture/v2-contract';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const ext = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

function memoryCaptureStore() {
  const items = new Map();
  const receipts = new Map();
  return {
    async list() { return [...items.values()].map(item => structuredClone(item)); },
    async put(item) { items.set(item.requestId, structuredClone(item)); },
    async remove(id) { items.delete(id); },
    async receipt(id) { return receipts.has(id) ? structuredClone(receipts.get(id)) : null; },
    async saveReceipt(value) { receipts.set(value.requestId, structuredClone(value)); },
  };
}

const VALID_SENDER = {
  extensionId: 'ext-synthetic-id',
  url: 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890/',
  frameId: 0,
  documentId: 'doc-1',
};

async function makeFixture({
  enabled = () => true,
  reviewedOrigins = ['https://media.invalid'],
  serverEnabled = () => true,
  parentEnrolled = true,
  secret = 'synthetic-secret',
  acquireImage,
  onUpload,
} = {}) {
  const f = mediaFixture();
  f.parent.enrolled = parentEnrolled;
  const envelope = {
    version: 2,
    requestId: f.parent.requestId,
    adapterId: 'linkedin',
    kind: 'social_post',
    sourceUrl: f.parent.sourceUrl,
    html: `<div role="listitem" componentkey="update-card-focus-fixture"><p>Synthetic source</p><img src="${f.src}"></div>`,
    reasonForNoticing: '  Synthetic note — exact whitespace  ',
    urn: 'urn:li:activity:1234567890',
    extensionVersion: '0.3.1',
    clientCapturedAt: f.at,
  };
  const prepared = await ext.prepareMediaWire(envelope, f.input.selection, f.input.intentId, f.at, ['https://media.invalid']);
  f.parent.payloadHash = ext.captureFingerprint(ext.captureV2.parse(envelope));

  let now = Date.parse('2026-11-09T00:01:00.000Z');
  const clock = () => now;
  const advance = ms => { now += ms; };

  const captureStore = memoryCaptureStore();
  let parentSaves = 0;
  const queue = ext.captureQueue(captureStore, async payload => {
    parentSaves++;
    return { state: 'saved', requestId: payload.requestId, processing: 'queued' };
  }, clock);
  const parent = {
    accept: env => queue.accept(env),
    pump: () => queue.pump(),
    hasReceipt: async id => (await captureStore.receipt(id)) !== null,
  };

  let decodedCalls = 0;
  const handlers = server.mediaHandlers({
    store: f.store,
    origins: ['https://media.invalid'],
    enabled: serverEnabled,
    captureAuthorized: req => req.headers.get('x-capture-secret') === secret,
    ownerAuthorized: async () => null,
    decode: async () => { decodedCalls++; return f.decoded; },
  });

  let registerCalls = 0;
  let uploadCalls = 0;
  const transport = async (url, init) => {
    const parsed = new URL(url);
    const request = new Request(parsed.href, init);
    if (parsed.pathname === '/api/media/v1/register') {
      registerCalls++;
      return handlers.register(request);
    }
    const match = parsed.pathname.match(/^\/api\/media\/v1\/intents\/([^/]+)\/upload$/);
    if (match) {
      uploadCalls++;
      if (onUpload) return onUpload(request, decodeURIComponent(match[1]), handlers.upload);
      return handlers.upload(request, decodeURIComponent(match[1]));
    }
    return new Response(null, { status: 404 });
  };

  const journal = ext.memoryMediaJournal();
  let acquisitions = 0;
  const defaultAcquire = async (src, origins) => {
    acquisitions++;
    return ext.fetchReviewedImage(src, origins, async (targetUrl, init) => {
      assert.equal(init.credentials, 'omit');
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      assert.equal(targetUrl, f.src);
      return new Response(f.bytes, { status: 200, headers: { 'content-type': 'image/png' } });
    });
  };

  const coordinator = ext.createMediaCoordinator({
    enabled,
    reviewedOrigins,
    journal: async () => journal,
    parent: async () => parent,
    remote: ext.createHttpsMediaRemote('https://app.invalid', async () => secret, transport),
    acquireImage: acquireImage ?? defaultAcquire,
    expectedExtensionId: VALID_SENDER.extensionId,
    clock,
  });

  return {
    f, envelope, prepared, journal, captureStore, queue, parent, coordinator, advance,
    counts: () => ({ parentSaves, decodedCalls, registerCalls, uploadCalls, acquisitions }),
  };
}

test('coordinator defaults off and fails closed without storage or network activity', async () => {
  const { prepared } = await makeFixture();
  let storageCalls = 0;
  let remoteCalls = 0;
  let acquireCalls = 0;
  const makeDisabled = (overrides = {}) => ext.createMediaCoordinator({
    reviewedOrigins: ['https://media.invalid'],
    journal: async () => { storageCalls++; throw new Error('must not touch journal'); },
    parent: async () => { storageCalls++; throw new Error('must not touch parent'); },
    remote: {
      register: async () => { remoteCalls++; throw new Error('must not register'); },
      upload: async () => { remoteCalls++; throw new Error('must not upload'); },
    },
    acquireImage: async () => { acquireCalls++; throw new Error('must not acquire'); },
    ...overrides,
  });

  for (const coordinator of [
    makeDisabled({ enabled: undefined }),
    makeDisabled({ enabled: () => false }),
    makeDisabled({ enabled: () => { throw new Error('config fault'); } }),
    makeDisabled({ enabled: () => true, reviewedOrigins: [] }),
  ]) {
    assert.equal(coordinator.isEnabled(), false);
    await assert.rejects(coordinator.issue(prepared, VALID_SENDER), /MEDIA_DISABLED/);
    await assert.rejects(coordinator.commit(randomUUID(), VALID_SENDER), /MEDIA_DISABLED/);
    await assert.rejects(coordinator.status(prepared.registration.intentId), /MEDIA_DISABLED/);
    await assert.rejects(coordinator.cancel(prepared.registration.intentId), /MEDIA_DISABLED/);
    await coordinator.pump();
    await coordinator.recover();
  }
  assert.equal(storageCalls, 0);
  assert.equal(remoteCalls, 0);
  assert.equal(acquireCalls, 0);

  for (const badOrigin of ['http://media.invalid', 'https://media.invalid/path', 'https://u:p@media.invalid']) {
    assert.throws(() => makeDisabled({ reviewedOrigins: [badOrigin] }), /MEDIA_ORIGIN_CONFIG_INVALID/);
  }
});

test('shipping manifest and background keep media default-off with zero CDN permissions', async () => {
  const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'));
  assert.deepEqual(manifest.host_permissions, []);
  const bg = await readFile('extension/background.ts', 'utf8');
  assert.match(bg, /const MEDIA_PRESERVATION_ENABLED\s*=\s*false;/);
  assert.equal(ext.isMediaMessage({ kind: 'media-issue', prepared: {} }), true);
  assert.equal(ext.isMediaMessage({ kind: 'capture', payload: {} }), false);
});

test('sender scope, one-use ticket, and TTL are enforced before journaling', async () => {
  const fx = await makeFixture();
  for (const badSender of [
    { ...VALID_SENDER, extensionId: 'other-ext' },
    { ...VALID_SENDER, url: 'https://example.com/post' },
    { ...VALID_SENDER, frameId: 1 },
    { ...VALID_SENDER, documentId: '' },
  ]) {
    await assert.rejects(fx.coordinator.issue(fx.prepared, badSender), /MEDIA_SENDER_DENIED/);
  }

  const tampered = structuredClone(fx.prepared);
  tampered.envelope.reasonForNoticing = 'tampered note';
  await assert.rejects(fx.coordinator.issue(tampered, VALID_SENDER), /MEDIA_WIRE_BINDING/);

  const first = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  await assert.rejects(
    fx.coordinator.commit(first.token, { ...VALID_SENDER, documentId: 'doc-other' }),
    /MEDIA_TOKEN_SCOPE/,
  );
  // Consumed on failed scope attempt: cannot replay even from original sender.
  await assert.rejects(fx.coordinator.commit(first.token, VALID_SENDER), /MEDIA_TOKEN_EXPIRED/);

  const second = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  fx.advance(31_000);
  await assert.rejects(fx.coordinator.commit(second.token, VALID_SENDER), /MEDIA_TOKEN_EXPIRED/);
  assert.equal((await fx.journal.list()).length, 0);
});

test('end-to-end enabled coordinator saves parent V2 capture, uploads media, verifies receipt, and releases Blob', async () => {
  const fx = await makeFixture();
  const originalHash = await ext.payloadHash(fx.envelope);
  const ticket = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  const committed = await fx.coordinator.commit(ticket.token, VALID_SENDER);
  assert.equal(committed.state, 'pending');
  assert.equal(committed.hasBlob, true);
  assert.equal(committed.receiptVerified, false);

  await fx.coordinator.pump();
  const saved = await fx.coordinator.status(ticket.id);
  assert.equal(saved.state, 'saved');
  assert.equal(saved.hasBlob, false);
  assert.equal(saved.receiptVerified, true);
  assert.equal(saved.byteHash, fx.f.decoded.byteHash);

  const receipt = await fx.captureStore.receipt(fx.envelope.requestId);
  assert.ok(receipt);
  assert.equal(receipt.payloadHash, originalHash);
  assert.equal(fx.counts().parentSaves, 1);
  assert.equal(fx.counts().decodedCalls, 1);
  assert.equal(fx.counts().registerCalls, 1);
  assert.equal(fx.counts().uploadCalls, 1);
});

test('image acquisition failure preserves durable parent text Save and rejects invalid resource responses', async () => {
  await assert.rejects(
    ext.fetchReviewedImage('https://unreviewed.invalid/a.png', ['https://media.invalid'], async () => assert.fail('must not fetch')),
    /MEDIA_ORIGIN_UNREVIEWED/,
  );
  await assert.rejects(
    ext.fetchReviewedImage('https://media.invalid/a.png', ['https://media.invalid'], async () => new Response('nope', { status: 403 })),
    /MEDIA_RESOURCE_AUTH_REQUIRED/,
  );
  await assert.rejects(
    ext.fetchReviewedImage('https://media.invalid/a.svg', ['https://media.invalid'], async () => new Response('<svg/>', { status: 200, headers: { 'content-type': 'image/svg+xml' } })),
    /MEDIA_RESOURCE_TYPE_INVALID/,
  );
  await assert.rejects(
    ext.fetchReviewedImage('https://media.invalid/big.png', ['https://media.invalid'], async () => new Response(new Uint8Array(2_000_001), { status: 200, headers: { 'content-type': 'image/png' } })),
    /MEDIA_BODY_LIMIT/,
  );

  const fx = await makeFixture({
    acquireImage: async () => { throw new Error('MEDIA_RESOURCE_AUTH_REQUIRED'); },
  });
  const ticket = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  const committed = await fx.coordinator.commit(ticket.token, VALID_SENDER);
  assert.equal(committed.state, 'unavailable');
  assert.equal(committed.hasBlob, false);
  assert.equal(committed.lastErrorCode, 'MEDIA_RESOURCE_AUTH_REQUIRED');

  await fx.coordinator.pump();
  assert.ok(await fx.captureStore.receipt(fx.envelope.requestId));
  assert.equal(fx.counts().parentSaves, 1);
  assert.equal(fx.counts().registerCalls, 0);
});

test('recover marks missing-Blob pending rows unavailable without background re-acquisition and keeps text Save', async () => {
  const fx = await makeFixture();
  await fx.journal.mutate(fx.prepared.registration.intentId, () => ({
    id: fx.prepared.registration.intentId,
    prepared: fx.prepared,
    generation: 1,
    state: 'pending',
    blob: null,
    byteHash: null,
    mime: null,
    upload: null,
    snapshotId: null,
    receiptVerified: false,
    lastErrorCode: null,
    attempts: 0,
    nextAttemptAt: 0,
  }));

  await fx.coordinator.recover();
  const after = await fx.coordinator.status(fx.prepared.registration.intentId);
  assert.equal(after.state, 'unavailable');
  assert.equal(after.hasBlob, false);
  assert.equal(after.lastErrorCode, 'MEDIA_BYTES_MISSING');
  assert.equal(fx.counts().acquisitions, 0);
  assert.ok(await fx.captureStore.receipt(fx.envelope.requestId));
});

test('forged receipt digest keeps Blob and honest retry completes cleanly', async () => {
  let corruptOnce = true;
  const fx = await makeFixture({
    onUpload: async (request, id, realUpload) => {
      const response = await realUpload(request, id);
      if (!corruptOnce) return response;
      corruptOnce = false;
      const body = await response.json();
      return Response.json({ state: 'stored', receipt: { ...body.receipt, registrationHash: '0'.repeat(64) } });
    },
  });
  const ticket = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  await fx.coordinator.commit(ticket.token, VALID_SENDER);

  await fx.coordinator.pump();
  const afterForged = await fx.coordinator.status(ticket.id);
  assert.equal(afterForged.state, 'pending');
  assert.equal(afterForged.hasBlob, true);
  assert.equal(afterForged.receiptVerified, false);
  assert.equal(afterForged.lastErrorCode, 'INVALID_MEDIA_RECEIPT');

  fx.advance(5_000);
  await fx.coordinator.pump();
  const afterRetry = await fx.coordinator.status(ticket.id);
  assert.equal(afterRetry.state, 'saved');
  assert.equal(afterRetry.hasBlob, false);
  assert.equal(afterRetry.receiptVerified, true);
});

test('atomic generation check fences a matching receipt arriving after local cancellation', async () => {
  let releaseUpload;
  const uploadStarted = new Promise(resolve => { releaseUpload = { signal: resolve }; });
  let unblockUpload;
  const holdUpload = new Promise(resolve => { unblockUpload = resolve; });

  const fx = await makeFixture({
    onUpload: async (request, id, realUpload) => {
      const response = await realUpload(request, id);
      releaseUpload.signal();
      await holdUpload;
      return response;
    },
  });
  const ticket = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  await fx.coordinator.commit(ticket.token, VALID_SENDER);

  const pumping = fx.coordinator.pump();
  await uploadStarted;
  const cancelled = await fx.coordinator.cancel(ticket.id);
  assert.equal(cancelled.state, 'cancelled-local');
  assert.equal(cancelled.generation, 2);
  assert.equal(cancelled.hasBlob, false);

  unblockUpload();
  await pumping;
  const final = await fx.coordinator.status(ticket.id);
  assert.equal(final.state, 'cancelled-local');
  assert.equal(final.generation, 2);
  assert.equal(final.receiptVerified, false);
  assert.equal(final.hasBlob, false);
});

test('unenrolled parent terminates cleanly without retrying forever', async () => {
  const fx = await makeFixture({ parentEnrolled: false });
  const ticket = await fx.coordinator.issue(fx.prepared, VALID_SENDER);
  await fx.coordinator.commit(ticket.token, VALID_SENDER);
  await fx.coordinator.pump();
  const state = await fx.coordinator.status(ticket.id);
  assert.equal(state.state, 'unavailable');
  assert.equal(state.hasBlob, false);
  assert.equal(state.lastErrorCode, 'MEDIA_PARENT_UNAVAILABLE');
});

test('media SQL draft and Postgres adapter both enforce graph-then-media advisory lock order (1 -> 3)', async () => {
  for (const path of ['docs/database/drafts/snapshot_media_v1.sql', 'lib/media/postgres.ts']) {
    const source = await readFile(path, 'utf8');
    const first = source.indexOf('pg_advisory_xact_lock(1790703955,1)');
    const second = source.indexOf('pg_advisory_xact_lock(1790703955,3)');
    assert.ok(first !== -1, `${path} missing graph advisory lock (1790703955,1)`);
    assert.ok(second !== -1, `${path} missing media advisory lock (1790703955,3)`);
    assert.ok(first < second, `${path} must acquire graph lock (1) strictly before media lock (3)`);
  }
});
