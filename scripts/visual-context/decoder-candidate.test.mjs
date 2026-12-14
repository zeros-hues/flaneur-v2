import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { inspectCandidate } from './decoder-candidate.mjs';

// All bytes generated here. No files, sources, network, DB, environment or models.
const create = () => sharp({ create: { width: 64, height: 48, channels: 3, background: '#e27644' } });
const png = await create().png().toBuffer(), jpeg = await create().jpeg().toBuffer();
function crc(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) { value ^= byte; for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0); }
  return (value ^ 0xffffffff) >>> 0;
}
function chunk(type, bytes) {
  const result = Buffer.alloc(bytes.length + 12); result.writeUInt32BE(bytes.length);
  result.write(type, 4, 'ascii'); bytes.copy(result, 8); result.writeUInt32BE(crc(result.subarray(4, -4)), result.length - 4); return result;
}
for (const [mime, bytes] of [['image/png', png], ['image/jpeg', jpeg]]) {
  test(`full decode and exact original digest: ${mime}`, async () => {
    const result = await inspectCandidate(bytes, mime);
    assert.equal(result.width, 64); assert.equal(result.height, 48); assert.equal(result.mime, mime);
    assert.equal(result.byteLength, bytes.length);
    assert.equal(result.byteHash, createHash('sha256').update(bytes).digest('hex'));
    assert.match(result.decoder, /^sharp-.*\/vips-/);
  });
}
test('HTML/SVG/GIF are rejected even when a supported MIME is claimed', async () => {
  for (const bytes of [Buffer.from('<html>'), Buffer.from('<svg/>'), Buffer.from('GIF89a')])
    await assert.rejects(inspectCandidate(bytes, 'image/png'), /MEDIA_TYPE_INVALID/);
});
test('declared MIME must match bytes', async () => {
  await assert.rejects(inspectCandidate(png, 'image/jpeg'), /MEDIA_TYPE_INVALID/);
  await assert.rejects(inspectCandidate(jpeg, 'text/html'), /MEDIA_TYPE_INVALID/);
});
test('empty/over-limit/wrong-type input is rejected before decode', async () => {
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(2_000_001), new Uint8Array(4)])
    await assert.rejects(inspectCandidate(bytes, 'image/png'), /MEDIA_BYTE_LIMIT/);
});
test('validly framed APNG control chunk is rejected', async () => {
  const control = Buffer.alloc(8); control.writeUInt32BE(2);
  const animated = Buffer.concat([png.subarray(0, 33), chunk('acTL', control), png.subarray(33)]);
  await assert.rejects(inspectCandidate(animated, 'image/png'), /MEDIA_ANIMATION_UNSUPPORTED/);
});
test('truncated PNG and trailing data do not pass framing', async () => {
  for (const bytes of [png.subarray(0, -8), Buffer.concat([png, Buffer.from('extra')])])
    await assert.rejects(inspectCandidate(bytes, 'image/png'), /MEDIA_CONTAINER_INVALID/);
});
test('metadata-readable PNG with corrupt pixel stream still fails full decode', async () => {
  const broken = Buffer.from(png); let offset = 8;
  while (offset < broken.length) {
    const length = broken.readUInt32BE(offset);
    if (broken.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      broken.fill(0, offset + 8, offset + 8 + length);
      broken.writeUInt32BE(crc(broken.subarray(offset + 4, offset + 8 + length)), offset + 8 + length); break;
    }
    offset += 12 + length;
  }
  const header = await sharp(broken).metadata(); assert.equal(header.width, 64);
  await assert.rejects(inspectCandidate(broken, 'image/png'));
});
test('huge PNG dimensions with a valid IHDR checksum hit decoder input limit', async () => {
  const huge = Buffer.from(png); huge.writeUInt32BE(100_000, 16); huge.writeUInt32BE(100_000, 20);
  huge.writeUInt32BE(crc(huge.subarray(12, 29)), 29);
  await assert.rejects(inspectCandidate(huge, 'image/png'), /pixel limit/i);
});
test('huge JPEG SOF dimensions hit decoder input limit', async () => {
  const huge = Buffer.from(jpeg); let found = false;
  for (let offset = 2; offset + 8 < huge.length;) {
    assert.equal(huge[offset], 255); const marker = huge[offset + 1];
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      huge.writeUInt16BE(10000, offset + 5); huge.writeUInt16BE(10000, offset + 7); found = true; break;
    }
    offset += 2 + huge.readUInt16BE(offset + 2);
  }
  assert.ok(found); await assert.rejects(inspectCandidate(huge, 'image/jpeg'), /pixel limit/i);
});
test('decode retains source digest rather than substituting normalized output', async () => {
  const withMetadata = await create().withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const result = await inspectCandidate(withMetadata, 'image/jpeg');
  assert.equal(result.orientation, 6); assert.equal(result.width, 64); assert.equal(result.height, 48);
  const stripped = await sharp(withMetadata).rotate().jpeg().toBuffer();
  assert.notEqual(result.byteHash, createHash('sha256').update(stripped).digest('hex'));
});
