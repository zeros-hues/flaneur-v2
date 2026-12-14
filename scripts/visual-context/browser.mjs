import { serialise } from '../../extension/lib/serialise.ts';
import { validateCapture } from '../../extension/lib/capture-v2.ts';
import { acknowledge, digest, freezeSelection, openJournal, resourceAllowed, resolveSelection, validateSyntheticBytes } from './contracts.mjs';

// Synthetic only: canvas pixels, reserved .invalid policy inputs, a local IndexedDB.
const results = [];
function assert(value, message = 'assertion failed') { if (!value) throw new Error(message); }
async function rejects(action, code) {
  try { await action(); } catch (error) { assert(!code || error.message === code, `expected ${code}, received ${error.message}`); return; }
  throw new Error(`expected rejection: ${code}`);
}
async function check(name, action) {
  try { await action(); results.push({ name, passed: true }); }
  catch (error) { results.push({ name, passed: false, error: error.message }); }
}
const parent = { version: 2, requestId: crypto.randomUUID(), adapterId: 'linkedin', kind: 'social_post',
  sourceUrl: 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890/', html: '',
  reasonForNoticing: null, urn: 'urn:li:activity:1234567890', extensionVersion: '0.3.0', clientCapturedAt: new Date().toISOString() };
const canvas = document.createElement('canvas'); canvas.width = 12; canvas.height = 8;
const ctx = canvas.getContext('2d'); ctx.fillStyle = '#e27644'; ctx.fillRect(0, 0, 12, 8);
const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
const imageURL = URL.createObjectURL(blob);
const root = document.createElement('article');
root.innerHTML = `<script type="text/plain">removed</script><div data-tracking-test="yes"><img src="${imageURL}"></div><a href="https://example.invalid/profile"><img src="${imageURL}"></a><section><p>Synthetic selected post</p><img src="${imageURL}"></section><div hidden><img src="${imageURL}"></div>`;
document.body.append(root);
const images = [...root.querySelectorAll('img')]; await Promise.all(images.map(img => img.decode()));
const selected = images[2]; let frozen, media;
await check('cleaned locator survives removed preceding subtree and strips temporary marker', async () => {
  frozen = await freezeSelection(root, selected, parent, serialise);
  assert(JSON.stringify(frozen.descriptor.path) === '[1,1]');
  assert(resolveSelection(frozen.envelope.html, frozen.descriptor).getAttribute('src') === imageURL);
  assert(!frozen.envelope.html.includes('data-flaneur-a0-selection'));
  assert(!root.querySelector('[data-flaneur-a0-selection]'));
});
await check('existing strict V2 validator accepts unchanged text-only parent shape', () => {
  assert(validateCapture(frozen.envelope).requestId === parent.requestId);
  assert(Object.keys(frozen.envelope).length === Object.keys(parent).length);
});
await check('avatar, hidden, neighboring and serializer-removed selections fail closed', async () => {
  await rejects(() => freezeSelection(root, images[1], parent, serialise), 'SELECTION_UNSUPPORTED');
  await rejects(() => freezeSelection(root, images[3], parent, serialise), 'SELECTION_UNSUPPORTED');
  await rejects(() => freezeSelection(root, document.createElement('img'), parent, serialise), 'SELECTION_OUTSIDE_ROOT');
  await rejects(() => freezeSelection(root, images[0], parent, serialise), 'SELECTION_REMOVED');
});
await check('responsive selection is explicitly unsupported rather than guessed', async () => {
  selected.setAttribute('srcset', `${imageURL} 1x`);
  await rejects(() => freezeSelection(root, selected, parent, serialise), 'RESPONSIVE_UNSUPPORTED');
  selected.removeAttribute('srcset');
});
await check('live URL replacement and card unmount do not alter frozen parent or selection', async () => {
  const hash = frozen.parentHash; selected.src = 'data:image/png;base64,broken'; root.remove();
  assert(await digest(JSON.stringify(frozen.envelope)) === hash);
  assert(resolveSelection(frozen.envelope.html, frozen.descriptor).getAttribute('src') === imageURL);
  const altered = new DOMParser().parseFromString(frozen.envelope.html, 'text/html');
  const boundImage = frozen.descriptor.path.reduce((node, index) => node.children[index], altered.body.firstElementChild);
  boundImage.setAttribute('src', 'https://other.invalid/replaced.png');
  await rejects(() => resolveSelection(altered.body.innerHTML, frozen.descriptor), 'SELECTION_BINDING_INVALID');
});
await check('resource policy binds exact synthetic HTTPS URL including signed query', () => {
  const descriptor = { url: 'https://media.invalid/picture.png?token=synthetic' };
  assert(resourceAllowed(descriptor, 'https://media.invalid', descriptor.url));
  for (const url of ['https://media.invalid/other.png', 'https://media.invalid/picture.png?token=changed',
    'https://other.invalid/picture.png?token=synthetic', 'http://media.invalid/picture.png',
    'https://owner:secret@media.invalid/picture.png', 'https://127.0.0.1/image.png', 'file:///image.png', descriptor.url + '#fragment'])
    assert(!resourceAllowed(descriptor, 'https://media.invalid', url));
  assert(!resourceAllowed(descriptor, 'https://unapproved.invalid', descriptor.url));
});
await check('actual browser decodes synthetic PNG and hashes exact original bytes', async () => {
  media = await validateSyntheticBytes(blob);
  assert(media.width === 12 && media.height === 8 && media.size === blob.size);
  assert(media.hash === await digest(await blob.arrayBuffer()));
});
await check('HTML, MIME mismatch, corrupt data and encoded over-limit inputs fail', async () => {
  const original = await blob.arrayBuffer();
  await rejects(() => validateSyntheticBytes(new Blob(['<html>'], { type: 'image/png' })), 'IMAGE_TYPE_INVALID');
  await rejects(() => validateSyntheticBytes(new Blob([original], { type: 'text/html' })), 'IMAGE_TYPE_INVALID');
  await rejects(() => validateSyntheticBytes(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })), 'IMAGE_CORRUPT');
  await rejects(() => validateSyntheticBytes(new Blob([new Uint8Array(2_000_001)], { type: 'image/png' })), 'IMAGE_BYTE_LIMIT');
});
await check('APNG marker and excessive decoded dimensions fail before decoding', async () => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const animated = bytes.slice(); animated.set(new TextEncoder().encode('acTL'), 12);
  await rejects(() => validateSyntheticBytes(new Blob([animated], { type: 'image/png' })), 'ANIMATION_UNSUPPORTED');
  const oversized = bytes.slice(); new DataView(oversized.buffer).setUint32(16, 16_000_001);
  await rejects(() => validateSyntheticBytes(new Blob([oversized], { type: 'image/png' })), 'IMAGE_PIXEL_LIMIT');
});
const name = `flaneur-a0-synthetic-${crypto.randomUUID()}`, id = crypto.randomUUID();
let journal = await openJournal(name);
await check('journal atomically retains exact parent and stable intent before parent delivery', async () => {
  await journal.create({ id, frozen, state: 'queued', blob: null, media: null, snapshotId: null });
  const row = await journal.get(id);
  assert(row.id === id && row.frozen.parentHash === frozen.parentHash && row.state === 'queued');
  await rejects(() => journal.create({ id, frozen, state: 'replacement' }));
  assert((await journal.get(id)).state === 'queued');
});
await check('closing and reopening IndexedDB recovers byte-identical parent after lost parent ack', async () => {
  journal.close(); journal = await openJournal(name);
  const row = await journal.get(id);
  assert(JSON.stringify(row.frozen.envelope) === JSON.stringify(frozen.envelope));
  assert(row.frozen.envelope.requestId === parent.requestId);
});
await check('stored Blob survives connection restart; image remains pending after parent ack', async () => {
  await journal.mutate(id, row => ({ ...row, state: 'image-pending', snapshotId: 'synthetic-snapshot', blob, media }));
  journal.close(); journal = await openJournal(name);
  const row = await journal.get(id);
  assert(row.state === 'image-pending' && row.blob instanceof Blob);
  assert(await digest(await row.blob.arrayBuffer()) === media.hash);
});
const receipt = { intentId: id, requestId: parent.requestId, snapshotId: 'synthetic-snapshot', selectionHash: frozen?.selectionHash, byteHash: media?.hash };
await check('wrong child acknowledgment aborts journal change and retains original bytes', async () => {
  for (const key of Object.keys(receipt)) {
    await rejects(() => journal.mutate(id, row => acknowledge(row, { ...receipt, [key]: 'wrong' })), 'ACK_MISMATCH');
    assert((await journal.get(id)).blob instanceof Blob);
  }
});
await check('lost child ack permits identical retry; matching ack alone releases Blob', async () => {
  const retry = await journal.get(id);
  assert(retry.id === id && retry.media.hash === media.hash && retry.blob.size === blob.size);
  await journal.mutate(id, row => acknowledge(row, receipt));
  const row = await journal.get(id); assert(row.state === 'saved' && row.blob === null);
});
await check('cancelled intent cannot revive on delayed acknowledgment', async () => {
  await journal.mutate(id, row => ({ ...row, state: 'cancelled', blob: null }));
  await rejects(() => journal.mutate(id, row => acknowledge(row, receipt)), 'INTENT_CANCELLED');
  assert((await journal.get(id)).state === 'cancelled');
});
journal.close();
await new Promise((resolve, reject) => { const request = indexedDB.deleteDatabase(name); request.onsuccess = resolve; request.onerror = reject; });
URL.revokeObjectURL(imageURL);
const report = { stage: 'A0_SYNTHETIC_ONLY', browser: navigator.userAgent, passed: results.filter(x => x.passed).length, failed: results.filter(x => !x.passed).length,
  realSourceDownloads: 0, providerCalls: 0, appDatabaseAccess: false, productionIntegration: false, tests: results };
document.body.textContent = JSON.stringify(report);
await fetch('/result', { method: 'POST', body: JSON.stringify(report) });
