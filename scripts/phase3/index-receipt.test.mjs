import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './lib/processing/index-receipt';", resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm' });
const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hash = text => createHash('sha256').update(text).digest('hex');
const input = { targetId: id(1), snapshotId: id(2), representationId: id(3), textHash: hash('source'),
  parseFingerprint: hash('parse'), indexFingerprint: hash('index'), text: 'Captured source 😀',
  notes: [{ id: id(4), body: 'my reason' }], model: 'fixture-model@3', dimensions: 3 };
const binding = api.indexBinding(input), vector = [0.1, -0.2, 0.3];
const lease = { jobId: id(5), token: id(6), snapshotId: input.snapshotId, inputFingerprint: binding.indexFingerprint };
const receipt = { ...binding, jobId: lease.jobId, runId: id(7), leaseToken: lease.token,
  vectorDigest: api.storedVectorDigest(vector, input.model, 3), digestVersion: api.VECTOR_DIGEST_VERSION,
  recordedAt: '2026-11-04T01:00:00.000Z' };
const state = { binding, jobId: lease.jobId, runId: id(7), leaseToken: lease.token,
  jobOutcome: 'succeeded', runOutcome: 'succeeded', indexHead: binding.indexFingerprint,
  parseHead: binding.parseFingerprint, sourceEligible: true, prospectiveContract: true,
  storedModel: input.model, storedVector: vector.map(Math.fround) };
const denied = (r, s, reason) => assert.deepEqual(api.verifyIndexReceipt(r, s), { verified: false, reason });

test('float32 digest uses fixed byte framing, rounding and normalized signed zero', () => {
  const header = Buffer.from(JSON.stringify([api.VECTOR_DIGEST_VERSION, input.model, 'RETRIEVAL_DOCUMENT', 3]));
  const bytes = Buffer.alloc(4 + header.length + 12); bytes.writeUInt32BE(header.length); header.copy(bytes, 4);
  vector.forEach((v, i) => bytes.writeFloatBE(Math.fround(v), 4 + header.length + i * 4));
  assert.equal(receipt.vectorDigest, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(api.storedVectorDigest(vector, input.model, 3), api.storedVectorDigest(vector.map(Math.fround), input.model, 3));
  assert.equal(api.storedVectorDigest([1, 0, -0], input.model, 3), api.storedVectorDigest([1, -0, 0], input.model, 3));
  assert.notEqual(api.storedVectorDigest(vector, 'other-model', 3), receipt.vectorDigest);
});
test('malformed, non-finite, overflow and all-zero-after-rounding vectors fail', () => {
  for (const values of [[], [1, 2], [1, , 0], [0, 0, 0], [1e-100, 0, 0], [Infinity, 1, 0], [NaN, 1, 0], [1e100, 1, 0], ['1', 1, 0]])
    assert.throws(() => api.storedVectorDigest(values, input.model, 3), /INDEX_VECTOR_INVALID/);
});
test('provider input retains exact slicing, note ordering and UTF-16 semantics', () => {
  const sample = { text: 'x'.repeat(7999) + '😀tail', notes: [{ id: id(4), body: 'a'.repeat(6000) }] };
  const expected = sample.text.slice(0, 8000) + sample.notes.map(n => `\nOwner reason: ${n.body}`).join('').slice(0, 5000);
  assert.equal(api.captureDocumentText(sample), expected);
  assert.equal(expected.length, 13000);
  assert.notEqual(api.indexBinding({ ...input, notes: [...input.notes, { id: id(8), body: 'new note' }] }).providerInputDigest, binding.providerInputDigest);
});
test('current successful matching input/output verifies without granting relevance', () => {
  assert.deepEqual(api.verifyIndexReceipt(receipt, state), { verified: true });
  assert.equal('score' in api.verifyIndexReceipt(receipt, state), false);
});
test('missing, optimistic metadata, unknown version and forged shape fail closed', () => {
  denied(null, state, 'missing_receipt');
  for (const r of [{ currentIndexReceiptMatched: true, vectorBindingVerified: true },
    { ...receipt, contract: 'unknown' }, { ...receipt, digestVersion: 'unknown' }, { ...receipt, dimensions: 0 },
    { ...receipt, recordedAt: 'not-a-time' }, { ...receipt, extra: 'untrusted' }]) denied(r, state, 'invalid_receipt');
});
test('the real frozen metadata audit cannot become a verified output receipt', async () => {
  const audit = JSON.parse(await readFile('docs/phase4/fixtures/resurface-index-receipts-v1.json', 'utf8'));
  assert.equal(audit.rows.filter(row => row.currentIndexReceiptMatched).length, 19);
  for (const row of audit.rows) denied(row, state, 'invalid_receipt');
});
for (const key of ['targetId', 'snapshotId', 'representationId', 'textHash', 'parseFingerprint', 'indexFingerprint', 'providerInputDigest', 'model', 'dimensions']) {
  test(`changed ${key} rejects an old receipt`, () => {
    const value = key.endsWith('Id') ? id(99) : key === 'dimensions' ? 4 : key === 'model' ? 'other-model' : hash('changed');
    denied(receipt, { ...state, binding: { ...binding, [key]: value } }, 'input_changed');
  });
}
test('changed notes beyond provider truncation still invalidate via full input fingerprint', () => {
  const long = { ...input, notes: [{ id: id(4), body: 'x'.repeat(6000) }] };
  const old = api.indexBinding(long), changed = api.indexBinding({ ...long,
    notes: [{ id: id(4), body: 'x'.repeat(6000) + 'new' }], indexFingerprint: hash('changed full notes') });
  assert.equal(old.providerInputDigest, changed.providerInputDigest);
  denied({ ...receipt, ...old }, { ...state, binding: changed }, 'input_changed');
});
test('archive, alias, legacy capture, changed heads and unfinished run reject binding', () => {
  denied(receipt, { ...state, sourceEligible: false }, 'inactive_source');
  denied(receipt, { ...state, prospectiveContract: false }, 'legacy_contract');
  for (const key of ['indexHead', 'parseHead']) denied(receipt, { ...state, [key]: hash('new') }, 'head_changed');
  for (const key of ['jobOutcome', 'runOutcome']) for (const value of ['running', 'failed', 'superseded', 'quarantined'])
    denied(receipt, { ...state, [key]: value }, 'unfinished_run');
  for (const key of ['jobId', 'runId', 'leaseToken']) denied(receipt, { ...state, [key]: id(99) }, 'run_changed');
});
test('legacy overwrite or invalid stored vector disables the additional route', () => {
  denied(receipt, { ...state, storedModel: 'legacy-model' }, 'output_changed');
  for (const v of [[0.2, -0.2, 0.3], [], [0, 0, 0], [NaN, 0, 1]]) denied(receipt, { ...state, storedVector: v }, 'output_changed');
});

// Transactional contract simulator: no claim of PostgreSQL locking/concurrency proof.
function memoryStore(options = {}) {
  let persisted = { vector: [1, 0, 0], receipt: null, finished: false };
  let writes = 0;
  return { get saved() { return structuredClone(persisted); }, get writes() { return writes; },
    async transaction(work) {
      const draft = structuredClone(persisted);
      const result = await work({
        async lockCurrent() { return { binding: options.binding ?? binding, runId: id(7),
          leaseValid: options.leaseValid !== false && !draft.finished, prospectiveContract: options.prospectiveContract !== false }; },
        async writeVector(_target, values, model) {
          writes++; draft.vector = options.changedOutput ? [1, 0, 0] : values.map(Math.fround);
          return { vector: draft.vector, model };
        },
        async insertReceipt(row) {
          if (options.insertFailure || draft.receipt) throw new Error('RECEIPT_CONFLICT');
          draft.receipt = { ...row, recordedAt: receipt.recordedAt };
        },
        async finish() { if (options.expiredAtFinish) return false; draft.finished = true; return true; },
      });
      persisted = draft; return result;
    } };
}
test('one transaction persists actual float32 output, immutable receipt and completion', async () => {
  const store = memoryStore();
  assert.equal(await api.commitIndexReceipt(store, lease, binding, vector), 'committed');
  assert.deepEqual(store.saved.vector, vector.map(Math.fround));
  assert.deepEqual(store.saved.receipt, receipt);
  assert.equal(store.saved.finished, true);
  await assert.rejects(api.commitIndexReceipt(store, lease, binding, vector), /STALE/);
  assert.equal(store.writes, 1);
});
test('stale lease/input, wrong snapshot and non-opted-in capture never write', async () => {
  for (const options of [{ leaseValid: false }, { prospectiveContract: false }, { binding: { ...binding, textHash: hash('changed') } }]) {
    const store = memoryStore(options);
    await assert.rejects(api.commitIndexReceipt(store, lease, binding, vector), /STALE/);
    assert.equal(store.writes, 0);
  }
  const store = memoryStore();
  await assert.rejects(api.commitIndexReceipt(store, { ...lease, snapshotId: id(99) }, binding, vector), /STALE/);
  assert.equal(store.writes, 0);
});
test('output mismatch, receipt insert failure and lease loss roll back all outputs', async () => {
  for (const options of [{ changedOutput: true }, { insertFailure: true }, { expiredAtFinish: true }]) {
    const store = memoryStore(options), before = store.saved;
    await assert.rejects(api.commitIndexReceipt(store, lease, binding, vector));
    assert.deepEqual(store.saved, before);
  }
});
