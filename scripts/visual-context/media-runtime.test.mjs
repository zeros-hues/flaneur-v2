import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { mediaFixture } from './media-fixture.mjs';
import { inspectMediaTrialReadiness } from './media-trial-preflight.mjs';

const serverBundle = await build({
  stdin: {
    contents: `
      export * from './lib/media/runtime-config';
      export * from './lib/media/inspection';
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
const srvFile = resolve(`node_modules/.cache/flaneur/media-runtime-srv-${process.pid}.mjs`);
await writeFile(srvFile, serverBundle.outputFiles[0].contents);
const srv = await import(pathToFileURL(srvFile).href);

const extBundle = await build({
  stdin: {
    contents: `
      export * from './extension/lib/media-post-capture';
      export * from './extension/lib/media-wire';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const ext = await import('data:text/javascript;base64,' + Buffer.from(extBundle.outputFiles[0].contents).toString('base64'));

test('parseMediaRuntimeConfig defaults off and fails closed on missing or invalid env settings', () => {
  const off = srv.parseMediaRuntimeConfig({});
  assert.deepEqual(off, { captureEnabled: false, ownerEnabled: false, enrollmentId: null, origins: [] });
  assert.equal(Object.isFrozen(off), true);

  for (const badId of [undefined, '', 'not-a-uuid', 'a'.repeat(64)]) {
    const res = srv.parseMediaRuntimeConfig({
      MEDIA_PRESERVATION_ENABLED: 'true',
      MEDIA_OWNER_ENABLED: 'true',
      MEDIA_PRESERVATION_ENROLLMENT_ID: badId,
      MEDIA_PRESERVATION_ORIGINS: 'https://media.invalid',
    });
    assert.equal(res.captureEnabled, false);
    assert.equal(res.ownerEnabled, false);
    assert.equal(res.enrollmentId, null);
    assert.deepEqual(res.origins, []);
  }

  const id = randomUUID().toUpperCase();
  for (const badOrigins of [undefined, '', 'http://media.invalid', 'https://media.invalid/path', 'https://u:p@media.invalid', 'https://media.invalid,']) {
    const res = srv.parseMediaRuntimeConfig({
      MEDIA_PRESERVATION_ENABLED: 'true',
      MEDIA_OWNER_ENABLED: 'true',
      MEDIA_PRESERVATION_ENROLLMENT_ID: id,
      MEDIA_PRESERVATION_ORIGINS: badOrigins,
    });
    assert.equal(res.captureEnabled, false);
    assert.equal(res.ownerEnabled, true);
    assert.equal(res.enrollmentId, id.toLowerCase());
    assert.deepEqual(res.origins, []);
  }

  const valid = srv.parseMediaRuntimeConfig({
    MEDIA_PRESERVATION_ENABLED: 'true',
    MEDIA_OWNER_ENABLED: 'false',
    MEDIA_PRESERVATION_ENROLLMENT_ID: ` ${id} `,
    MEDIA_PRESERVATION_ORIGINS: 'https://media.invalid, https://cdn.invalid , https://media.invalid',
  });
  assert.equal(valid.captureEnabled, true);
  assert.equal(valid.ownerEnabled, false);
  assert.equal(valid.enrollmentId, id.toLowerCase());
  assert.deepEqual(valid.origins, ['https://media.invalid', 'https://cdn.invalid']);
  assert.equal(Object.isFrozen(valid.origins), true);
});

test('parseMediaCaptureWindow enforces default-off, canonical permalink, and <=30m duration', () => {
  const id = randomUUID();
  const url = 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890/';
  const base = {
    MEDIA_CAPTURE_ENROLLMENT_ENABLED: 'true',
    MEDIA_PRESERVATION_ENROLLMENT_ID: id,
    MEDIA_CAPTURE_ENROLLMENT_SOURCE_URL: url,
    MEDIA_CAPTURE_ENROLLMENT_FROM: '2026-12-15T00:00:00.000Z',
    MEDIA_CAPTURE_ENROLLMENT_UNTIL: '2026-12-15T00:25:00.000Z',
  };
  assert.equal(srv.parseMediaCaptureWindow({}), null);
  assert.equal(srv.parseMediaCaptureWindow({ ...base, MEDIA_CAPTURE_ENROLLMENT_ENABLED: 'false' }), null);
  assert.equal(srv.parseMediaCaptureWindow({ ...base, MEDIA_CAPTURE_ENROLLMENT_UNTIL: '2026-12-15T00:31:00.000Z' }), null);
  assert.equal(srv.parseMediaCaptureWindow({ ...base, MEDIA_CAPTURE_ENROLLMENT_SOURCE_URL: url + '?trk=x' }), null);

  const window = srv.parseMediaCaptureWindow(base);
  assert.ok(window);
  assert.equal(window.id, id);
  assert.equal(window.sourceUrl, url);
});

test('parseDecoderBinding accepts exact staged binding shape and fails closed on drift', () => {
  const valid = {
    version: 1,
    contract: 'media-decoder-package-v1',
    manifestHash: 'a'.repeat(64),
    platform: 'linux',
    arch: 'x64',
    libc: 'glibc',
    nodeAbi: '127',
    sharpVersion: '0.35.4',
    fileCount: 130,
  };
  assert.deepEqual(srv.parseDecoderBinding(valid), valid);

  for (const patch of [
    { version: 2 },
    { contract: 'wrong' },
    { manifestHash: 'short' },
    { sharpVersion: '0.34.0' },
    { fileCount: 2 },
    { extra: true },
  ]) {
    assert.equal(srv.parseDecoderBinding({ ...valid, ...patch }), null);
  }
});

test('formatSnapshotMediaSummary redacts signed URL tokens and gates originalPath on retained payload', () => {
  const f = mediaFixture();
  assert.equal(srv.redactMediaOrigin('https://media.invalid/path/img.png?sig=secret-token'), 'https://media.invalid');
  assert.equal(srv.redactMediaOrigin('http://media.invalid/img.png'), null);
  assert.equal(srv.redactMediaOrigin('https://user:pass@media.invalid/img.png'), null);

  const receipt = {
    ...f.decoded,
    intentId: f.input.intentId,
    requestId: f.parent.requestId,
    snapshotId: f.parent.snapshotId,
    registrationHash: 'b'.repeat(64),
    selectionHash: 'c'.repeat(64),
    acquiredAt: f.at,
    storedAt: f.at,
    method: 'linked-image-response',
    receiptHash: 'd'.repeat(64),
  };

  const stored = srv.formatSnapshotMediaSummary({
    id: f.input.intentId,
    capture_request_id: f.parent.requestId,
    snapshot_id: f.parent.snapshotId,
    encounter_id: f.parent.encounterId,
    selected_at: f.at,
    registered_at: f.at,
    upload_until: '2026-11-10T00:00:00.000Z',
    state: 'stored',
    generation: 1,
    selection: f.input.selection,
    receipt,
    has_payload: true,
  });
  assert.equal(stored.sourceOrigin, 'https://media.invalid');
  assert.equal(JSON.stringify(stored).includes('synthetic-token'), false);
  assert.equal(stored.originalPath, `/api/media/v1/intents/${f.input.intentId}/original`);
  assert.equal(stored.receipt?.byteHash, f.decoded.byteHash);

  const erased = srv.formatSnapshotMediaSummary({
    id: f.input.intentId,
    capture_request_id: f.parent.requestId,
    snapshot_id: f.parent.snapshotId,
    encounter_id: f.parent.encounterId,
    selected_at: f.at,
    registered_at: f.at,
    upload_until: '2026-11-10T00:00:00.000Z',
    state: 'erased',
    generation: 2,
    selection: null,
    receipt,
    has_payload: false,
  });
  assert.equal(erased.sourceOrigin, null);
  assert.equal(erased.originalPath, null);
});

test('createMediaPostCaptureSession defaults off, preserves frozen epoch across note edits, and falls back to text Save', async () => {
  const f = mediaFixture();
  const baseEnvelope = {
    version: 2,
    requestId: f.parent.requestId,
    adapterId: 'linkedin',
    kind: 'social_post',
    sourceUrl: f.parent.sourceUrl,
    html: `<div role="listitem" componentkey="update-card-focus-fixture"><p>Synthetic</p><img src="${f.src}"></div>`,
    reasonForNoticing: null,
    urn: 'urn:li:activity:1234567890',
    extensionVersion: '0.3.1',
    clientCapturedAt: f.at,
  };

  // Disabled session does zero freeze/message calls and delivers ordinary text Save.
  let freezeCalls = 0;
  let sentMessages = [];
  let textDeliveries = [];
  const offSession = ext.createMediaPostCaptureSession({
    enabled: () => false,
    reviewedOrigins: ['https://media.invalid'],
    baseEnvelope,
    sendMessage: async m => { sentMessages.push(m); return { ok: false, error: 'MEDIA_DISABLED' }; },
    deliverText: async env => { textDeliveries.push(env); return 'Saved to Flaneur.'; },
    freeze: async () => { freezeCalls++; throw new Error('must not freeze'); },
  });
  assert.deepEqual(await offSession.selectFromClick({}, {}, {}), { selected: false, reason: 'MEDIA_DISABLED' });
  assert.equal(await offSession.submit('ordinary note'), 'Saved to Flaneur.');
  assert.equal(freezeCalls, 0);
  assert.equal(sentMessages.length, 0);
  assert.equal(textDeliveries[0].reasonForNoticing, 'ordinary note');

  // Enabled session freezes once, re-hashes with note without re-reading DOM, and commits cleanly.
  const prepared = await ext.prepareMediaWire(baseEnvelope, f.input.selection, f.input.intentId, f.at, ['https://media.invalid']);
  sentMessages = [];
  textDeliveries = [];
  let tokenCounter = 0;
  const onSession = ext.createMediaPostCaptureSession({
    enabled: () => true,
    reviewedOrigins: ['https://media.invalid'],
    baseEnvelope,
    freeze: async () => { freezeCalls++; return prepared; },
    sendMessage: async m => {
      sentMessages.push(m);
      if (m.kind === 'media-issue') return { ok: true, token: `tok-${++tokenCounter}`, id: m.prepared.registration.intentId };
      if (m.kind === 'media-commit') {
        return {
          ok: true,
          summary: { id: prepared.registration.intentId, requestId: baseEnvelope.requestId, state: 'pending', generation: 1, hasBlob: true, byteHash: f.decoded.byteHash, receiptVerified: false, lastErrorCode: null },
        };
      }
      return { ok: false, error: 'UNEXPECTED' };
    },
    deliverText: async env => { textDeliveries.push(env); return 'Saved to Flaneur.'; },
  });
  const picked = await onSession.selectFromClick({}, {}, {});
  assert.deepEqual(picked, { selected: true, intentId: prepared.registration.intentId, sourceOrigin: 'https://media.invalid' });
  const feedback = await onSession.submit('added after selection');
  assert.equal(feedback, 'Saved to Flaneur. Image queued.');
  assert.equal(freezeCalls, 1);
  assert.equal(sentMessages.map(m => m.kind).join(','), 'media-issue,media-issue,media-commit');
  assert.equal(sentMessages[1].prepared.envelope.reasonForNoticing, 'added after selection');
  assert.equal(sentMessages[1].prepared.envelope.html, prepared.envelope.html);
  assert.equal(sentMessages[2].token, 'tok-2');
  assert.equal(textDeliveries.length, 0);

  // Commit failure falls back cleanly to durable text Save.
  const fallbackSession = ext.createMediaPostCaptureSession({
    enabled: () => true,
    reviewedOrigins: ['https://media.invalid'],
    baseEnvelope,
    freeze: async () => prepared,
    sendMessage: async m => m.kind === 'media-issue'
      ? { ok: true, token: 'tok-fallback', id: prepared.registration.intentId }
      : { ok: false, error: 'MEDIA_DISABLED' },
    deliverText: async env => { textDeliveries.push(env); return 'Saved to Flaneur.'; },
  });
  await fallbackSession.selectFromClick({}, {}, {});
  assert.equal(await fallbackSession.submit(null), 'Saved to Flaneur.');
  assert.equal(textDeliveries.length, 1);
});

test('all seven /api/media/v1/* routes use Node runtime, isolate decoder to upload only, and preflight confirms live media is off', async () => {
  const routes = [
    ['app/api/media/v1/register/route.ts', false],
    ['app/api/media/v1/intents/[id]/route.ts', false],
    ['app/api/media/v1/intents/[id]/upload/route.ts', true],
    ['app/api/media/v1/intents/[id]/original/route.ts', false],
    ['app/api/media/v1/intents/[id]/withdraw/route.ts', false],
    ['app/api/media/v1/intents/[id]/cancel/route.ts', false],
    ['app/api/media/v1/snapshots/[snapshotId]/route.ts', false],
  ];
  for (const [path, expectsDecoder] of routes) {
    const src = await readFile(path, 'utf8');
    assert.match(src, /export const runtime = "nodejs";/, `${path} must set nodejs runtime`);
    assert.match(src, /export const dynamic = "force-dynamic";/, `${path} must set force-dynamic`);
    assert.equal(src.includes('withDecoder: true'), expectsDecoder, `${path} decoder flag mismatch`);
    if (expectsDecoder) assert.match(src, /export const maxDuration = 30;/);
  }

  const captureRoute = await readFile('app/api/capture/v2/route.ts', 'utf8');
  assert.equal(captureRoute.includes('mediaCaptureWindow'), false);
  assert.equal(captureRoute.includes('lib/media'), false);

  const readiness = await inspectMediaTrialReadiness({ env: {} });
  assert.equal(readiness.status, 'ok');
  assert.equal(readiness.databaseAccess, false);
  assert.equal(readiness.networkCalls, 0);
  assert.equal(readiness.gates.migration0019Registered, true);
  assert.equal(readiness.gates.mediaRoutesRegistered, true);
  assert.equal(readiness.gates.mediaRouteCount, 7);
  assert.equal(readiness.gates.captureV2MediaEnrollmentWired, false);
  assert.equal(readiness.gates.extensionMediaEnabled, false);
  assert.equal(readiness.gates.extensionCdnHostPermissionsCount, 0);
  assert.equal(readiness.liveMediaActive, false);
});
