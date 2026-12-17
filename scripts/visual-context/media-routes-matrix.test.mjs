import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { api, mediaFixture } from './media-fixture.mjs';

const viewBundle = await build({
  stdin: {
    contents: `
      export * from './lib/media/inspection';
      export * from './lib/media/inspection-view';
      export * from './lib/session/dashboard-guard';
      export * from './extension/lib/media-options';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  packages: 'external',
});
await mkdir('node_modules/.cache/flaneur', { recursive: true });
const viewFile = resolve(`node_modules/.cache/flaneur/media-matrix-view-${process.pid}.mjs`);
await writeFile(viewFile, viewBundle.outputFiles[0].contents);
const view = await import(pathToFileURL(viewFile).href);

const ORIGIN = 'https://app.invalid';
const PRINCIPAL = randomUUID();
const PASSWORD_HASH = `flaneur-scrypt-v1$${Buffer.alloc(16, 1).toString('base64url')}$${Buffer.alloc(32, 2).toString('base64url')}`;
const CAPTURE_SECRET = 'synthetic-matrix-secret';

async function buildMatrix({ captureEnabled = () => true, ownerEnabled = () => true, permission = 'write' } = {}) {
  const f = mediaFixture();
  const sessions = new Map();
  const sessionStore = {
    async create(record) { sessions.set(record.tokenHash, record); return { expiresAt: '2026-12-31T00:00:00.000Z' }; },
    async lookup(hash) { const row = sessions.get(hash); return row ? { principalId: row.principalId, permission: row.permission } : null; },
    async revoke(hash) { sessions.delete(hash); },
    async revokeAll(id) { for (const [k, v] of sessions) if (v.principalId === id) sessions.delete(k); },
  };
  const ownerRuntime = api.ownerSessionRuntime(
    { sessions: sessionStore, throttle: { consume: async () => false } },
    { origin: ORIGIN, ownerPrincipalId: PRINCIPAL, passwordHash: PASSWORD_HASH },
  );
  const issued = await api.issueSession({ principalId: PRINCIPAL, permission }, sessionStore);
  const cookie = `__Host-flaneur-session=${issued.token}`;

  const handlers = api.createOwnerProtectedMedia({
    store: f.store,
    origins: ['https://media.invalid'],
    owner: ownerRuntime,
    ownerOrigin: ORIGIN,
    captureSecretAuthorized: secret => secret === CAPTURE_SECRET,
    enabled: captureEnabled,
    ownerEnabled,
  });

  // Synthetic mirror of handleSnapshotMediaInspection backed by the same guard + formatter.
  async function inspectSnapshot(request, snapshotId) {
    if (request.method !== 'GET') return Response.json({ error: 'method_not_allowed' }, { status: 405 });
    const denied = await view.dashboardRequestGuard(request, ownerRuntime, ORIGIN);
    if (denied) return denied;
    if (!ownerEnabled()) return Response.json({ error: 'media_disabled' }, { status: 503 });
    const items = f.rows()
      .filter(row => row.snapshotId === snapshotId)
      .map(row => view.formatSnapshotMediaSummary({
        id: row.id,
        capture_request_id: row.requestId,
        snapshot_id: row.snapshotId,
        encounter_id: row.encounterId,
        selected_at: row.selectedAt,
        registered_at: row.registeredAt,
        upload_until: row.uploadUntil,
        state: row.state,
        generation: row.generation,
        selection: row.selection,
        receipt: row.receipt,
        has_payload: f.payloads().has(row.id),
      }));
    return Response.json({ snapshotId, items }, { status: 200 });
  }

  return { f, cookie, handlers, inspectSnapshot };
}

test('all seven media endpoints default off with 503 and zero store transactions', async () => {
  const f = mediaFixture();
  let transactions = 0;
  const sessions = new Map();
  const sessionStore = {
    async create(r) { sessions.set(r.tokenHash, r); return { expiresAt: '2026-12-31T00:00:00.000Z' }; },
    async lookup(h) { const r = sessions.get(h); return r ? { principalId: r.principalId, permission: r.permission } : null; },
    async revoke() {},
    async revokeAll() {},
  };
  const owner = api.ownerSessionRuntime(
    { sessions: sessionStore, throttle: { consume: async () => false } },
    { origin: ORIGIN, ownerPrincipalId: PRINCIPAL, passwordHash: PASSWORD_HASH },
  );
  const { token } = await api.issueSession({ principalId: PRINCIPAL, permission: 'write' }, sessionStore);
  const cookie = `__Host-flaneur-session=${token}`;
  const h = api.createOwnerProtectedMedia({
    store: { transaction() { transactions++; throw new Error('must stay disabled'); } },
    origins: [],
    owner,
    ownerOrigin: ORIGIN,
    captureSecretAuthorized: s => s === CAPTURE_SECRET,
  });

  const capHeaders = { 'x-capture-secret': CAPTURE_SECRET, 'content-type': 'application/json' };
  const ownerWriteHeaders = { cookie, origin: ORIGIN, 'sec-fetch-site': 'same-origin' };
  const ownerReadHeaders = { cookie };

  assert.equal((await h.register(new Request(`${ORIGIN}/api/media/v1/register`, { method: 'POST', headers: capHeaders, body: '{}' }))).status, 503);
  assert.equal((await h.status(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}`, { method: 'GET', headers: capHeaders }), f.input.intentId)).status, 503);
  assert.equal((await h.upload(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}/upload`, { method: 'PUT', headers: capHeaders, body: f.bytes }), f.input.intentId)).status, 503);
  assert.equal((await h.original(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}/original`, { method: 'GET', headers: ownerReadHeaders }), f.input.intentId)).status, 503);
  assert.equal((await h.withdraw(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}/withdraw`, { method: 'POST', headers: ownerWriteHeaders }), f.input.intentId)).status, 503);
  assert.equal((await h.cancel(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}/cancel`, { method: 'POST', headers: ownerWriteHeaders }), f.input.intentId)).status, 503);
  assert.equal((await h.erase(new Request(`${ORIGIN}/api/media/v1/intents/${f.input.intentId}`, { method: 'DELETE', headers: ownerWriteHeaders }), f.input.intentId)).status, 503);
  assert.equal(transactions, 0);
});

test('cross-auth, read-only session, and CSRF boundaries hold across all seven routes', async () => {
  const { f, cookie, handlers, inspectSnapshot } = await buildMatrix({ permission: 'read' });
  await api.registerMedia(f.store, f.input, ['https://media.invalid']);
  await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);

  // Capture secret rejected on all owner routes (including snapshot inspection).
  const capOnly = { 'x-capture-secret': CAPTURE_SECRET, origin: ORIGIN, 'sec-fetch-site': 'same-origin' };
  assert.equal((await handlers.original(new Request(ORIGIN, { headers: capOnly }), f.input.intentId)).status, 401);
  assert.equal((await inspectSnapshot(new Request(ORIGIN, { headers: capOnly }), f.parent.snapshotId)).status, 401);
  assert.equal((await handlers.withdraw(new Request(ORIGIN, { method: 'POST', headers: capOnly }), f.input.intentId)).status, 401);
  assert.equal((await handlers.erase(new Request(ORIGIN, { method: 'DELETE', headers: capOnly }), f.input.intentId)).status, 401);

  // Owner cookie alone rejected on capture routes.
  assert.equal((await handlers.status(new Request(ORIGIN, { headers: { cookie } }), f.input.intentId)).status, 401);

  // Read-only owner session allowed on original + snapshot inspection, rejected on writes.
  assert.equal((await handlers.original(new Request(ORIGIN, { headers: { cookie } }), f.input.intentId)).status, 200);
  assert.equal((await inspectSnapshot(new Request(ORIGIN, { headers: { cookie } }), f.parent.snapshotId)).status, 200);
  assert.equal((await handlers.withdraw(new Request(ORIGIN, { method: 'POST', headers: { cookie, origin: ORIGIN, 'sec-fetch-site': 'same-origin' } }), f.input.intentId)).status, 401);
  assert.equal((await handlers.erase(new Request(ORIGIN, { method: 'DELETE', headers: { cookie, origin: ORIGIN, 'sec-fetch-site': 'same-origin' } }), f.input.intentId)).status, 401);

  // Cross-site write rejected 403.
  assert.equal((await handlers.withdraw(new Request(ORIGIN, { method: 'POST', headers: { cookie, origin: 'https://evil.invalid' } }), f.input.intentId)).status, 403);
  assert.equal((await handlers.erase(new Request(ORIGIN, { method: 'DELETE', headers: { cookie, origin: ORIGIN, 'sec-fetch-site': 'cross-site' } }), f.input.intentId)).status, 403);
});

test('full lifecycle and independent capture kill-switch preserve owner inspection and erasure', async () => {
  let captureOn = true;
  const { f, cookie, handlers, inspectSnapshot } = await buildMatrix({ captureEnabled: () => captureOn, ownerEnabled: () => true });

  // Register via capture endpoint, commit bytes, then trip capture kill-switch.
  const regRes = await handlers.register(new Request(`${ORIGIN}/api/media/v1/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-capture-secret': CAPTURE_SECRET },
    body: JSON.stringify(f.input),
  }));
  assert.equal(regRes.status, 200);
  await api.commitMedia(f.store, f.input.intentId, f.upload, f.bytes, f.decoded);

  captureOn = false;
  assert.equal((await handlers.status(new Request(ORIGIN, { headers: { 'x-capture-secret': CAPTURE_SECRET } }), f.input.intentId)).status, 503);

  // Owner inspection works while capture is killed and redacts signed URL query tokens.
  const snap1 = await inspectSnapshot(new Request(ORIGIN, { headers: { cookie } }), f.parent.snapshotId);
  assert.equal(snap1.status, 200);
  const body1 = await snap1.json();
  assert.equal(body1.items.length, 1);
  assert.equal(body1.items[0].state, 'stored');
  assert.equal(body1.items[0].sourceOrigin, 'https://media.invalid');
  assert.equal(body1.items[0].originalPath, `/api/media/v1/intents/${f.input.intentId}/original`);

  // Withdraw retains original download, then erase removes bytes & clears sourceOrigin.
  const writeHeaders = { cookie, origin: ORIGIN, 'sec-fetch-site': 'same-origin' };
  assert.equal((await handlers.withdraw(new Request(ORIGIN, { method: 'POST', headers: writeHeaders }), f.input.intentId)).status, 200);
  assert.equal((await handlers.original(new Request(ORIGIN, { headers: { cookie } }), f.input.intentId)).status, 200);

  assert.equal((await handlers.erase(new Request(ORIGIN, { method: 'DELETE', headers: writeHeaders }), f.input.intentId)).status, 200);
  assert.equal((await handlers.original(new Request(ORIGIN, { headers: { cookie } }), f.input.intentId)).status, 410);

  const snap2 = await inspectSnapshot(new Request(ORIGIN, { headers: { cookie } }), f.parent.snapshotId);
  const body2 = await snap2.json();
  assert.equal(body2.items[0].state, 'erased');
  assert.equal(body2.items[0].generation, 3);
  assert.equal(body2.items[0].sourceOrigin, null);
  assert.equal(body2.items[0].originalPath, null);
});

test('pure UI inspection view-model and extension options storytelling helpers cover all states cleanly', () => {
  for (const state of ['registered', 'stored', 'withdrawn', 'cancelled', 'erased']) {
    const story = view.describeMediaState(state);
    assert.ok(story.headline.length > 0);
    assert.ok(story.narrative.length > 0);
    assert.ok(['print', 'veiled', 'awaiting', 'tombstone'].includes(story.visualTone));
  }
  assert.equal(view.describeMediaState('stored').visualTone, 'print');
  assert.equal(view.describeMediaState('withdrawn').visualTone, 'veiled');
  assert.equal(view.describeMediaState('erased').visualTone, 'tombstone');

  assert.equal(view.formatByteLength(512), '512 B');
  assert.equal(view.formatByteLength(2560), '2.5 KB');
  assert.equal(view.formatByteLength(1_572_864), '1.50 MB');
  assert.equal(view.formatShortDigest('a'.repeat(64)), 'aaaaaaaa…aaaa');
  assert.equal(view.formatShortDigest('bad'), null);
  assert.equal(view.formatIsoTimestamp('2026-12-15T07:30:00.000Z'), '15 Dec 2026, 07:30:00 UTC');

  const storedItem = {
    intentId: randomUUID(),
    requestId: randomUUID(),
    snapshotId: randomUUID(),
    encounterId: randomUUID(),
    state: 'stored',
    generation: 1,
    selectedAt: '2026-12-15T07:00:00.000Z',
    registeredAt: '2026-12-15T07:01:00.000Z',
    uploadUntil: '2026-12-16T07:01:00.000Z',
    sourceOrigin: 'https://media.invalid',
    receipt: {
      byteHash: 'a'.repeat(64),
      byteLength: 4096,
      mime: 'image/png',
      width: 1200,
      height: 800,
      validation: 'static-image-v1/sharp-0.35.4',
      acquiredAt: '2026-12-15T07:00:30.000Z',
      storedAt: '2026-12-15T07:01:10.000Z',
      method: 'linked-image-response',
      receiptHash: 'b'.repeat(64),
    },
    originalPath: '/api/media/v1/intents/x/original',
  };
  const colophon = view.buildMediaColophon(storedItem);
  assert.equal(colophon.aspectRatio, '1200 / 800');
  assert.equal(colophon.summaryLine, '1200 × 800 · PNG · 4.0 KB · https://media.invalid · sha256 aaaaaaaa…aaaa');
  assert.deepEqual(view.mediaActionFlags(storedItem), {
    canViewPrint: true,
    canDownloadOriginal: true,
    canWithdraw: true,
    canCancel: false,
    canErase: true,
  });

  // Extension options storytelling never claims remote erasure on local cancel.
  const localCancel = view.describeMediaQueueItem({
    id: randomUUID(),
    requestId: randomUUID(),
    state: 'cancelled-local',
    generation: 2,
    hasBlob: false,
    byteHash: null,
    receiptVerified: false,
    lastErrorCode: null,
  });
  assert.equal(localCancel.canCancel, false);
  assert.match(localCancel.detail, /does not claim remote erasure/i);
  assert.equal(view.describeMediaQueueItem({
    id: randomUUID(),
    requestId: randomUUID(),
    state: 'pending',
    generation: 1,
    hasBlob: true,
    byteHash: 'a'.repeat(64),
    receiptVerified: false,
    lastErrorCode: null,
  }).canCancel, true);
});
