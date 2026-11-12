import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
const bundle = await build({ stdin: { contents: `export * from './lib/media/contracts'; export * from './lib/media/service';
export * from './lib/media/handler'; export * from './lib/media/export'; export * from './lib/export/v2';
export * from './lib/export/local-file'; export * from './lib/media/download'; export * from './lib/media/decoder-process';
export * from './lib/media/decoder-package'; export * from './lib/media/composition';
export * from './lib/media/owner-composition'; export * from './lib/session/owner-runtime';
export * from './lib/session/service';`, resolveDir: process.cwd() }, bundle: true, write: false,
  platform: 'node', format: 'esm', packages: 'external' });
await mkdir('node_modules/.cache/flaneur', { recursive: true });
const file = resolve(`node_modules/.cache/flaneur/media-test-${process.pid}.mjs`);
await writeFile(file, bundle.outputFiles[0].contents);
export const api = await import(pathToFileURL(file).href);

export function mediaFixture() {
  const at = '2026-11-09T00:00:00.000Z', id = randomUUID(), snapshotId = randomUUID(), encounterId = randomUUID();
  const src = 'https://media.invalid/selected.png?synthetic-token=one';
  const html = `<div role="listitem" componentkey="update-card-focus-fixture"><p>Synthetic source</p><img src="${src}"></div>`;
  const parent = { requestId: id, snapshotId, encounterId, payloadHash: 'a'.repeat(64), contentHash: api.hashBytes(html),
    contentGzip: gzipSync(html), sourceUrl: 'https://www.linkedin.com/feed/update/urn:li:activity:1234567890/', receivedAt: at, active: true, enrolled: true };
  const input = { version: 1, intentId: randomUUID(), captureRequestId: id, parentPayloadHash: parent.payloadHash,
    snapshotContentHash: parent.contentHash, selectedAt: at, selection: { version: 1, path: [1], src, resolvedUrl: src } };
  const upload = { version: 1, expectedGeneration: 1, method: 'linked-image-response', acquiredAt: at };
  const bytes = Buffer.from('Synthetic fixture; decoder is injected separately');
  const decoded = { byteHash: api.hashBytes(bytes), byteLength: bytes.length, mime: 'image/png', width: 12, height: 8, validation: 'synthetic-stub-v1' };
  let state = new Map(), payloads = new Map(), tail = Promise.resolve(), now = at, fail = false, budget = null;
  const store = { transaction(work) {
    const run = tail.then(async () => {
      const rows = new Map([...state].map(([id,row]) => [id,structuredClone(row)]));
      const raw = new Map([...payloads].map(([id,bytes]) => [id,Buffer.from(bytes)]));
      const output = await work({
        now: async () => now, parent: async id => id === parent.requestId ? { ...parent } : null,
        find: async id => rows.get(id) ?? null, findParent: async id => [...rows.values()].find(row => row.requestId === id) ?? null,
        payload: async id => raw.get(id) ?? null,
        insert: async record => { rows.set(record.id,structuredClone(record)); },
        capacity: async () => budget ?? { images: raw.size, bytes: [...raw.values()].reduce((sum,b) => sum+b.length,0) },
        store: async (record,receipt,bytes) => { rows.set(record.id,{...record,state:'stored',receipt}); raw.set(record.id,Buffer.from(bytes)); if(fail)throw new Error('synthetic failure'); },
        retire: async (id,next,generation,erase) => { rows.set(id,{...rows.get(id),state:next,generation,selection:erase?null:rows.get(id).selection}); if(erase)raw.delete(id); },
      }); state=rows; payloads=raw; return structuredClone(output);
    }); tail=run.catch(()=>{}); return run;
  } };
  return { parent,input,upload,bytes,decoded,store,at,src,
    rows: () => [...state.values()], payloads: () => payloads, clock: value => {now=value;}, fault: () => {fail=true;}, capacity: value => {budget=value;} };
}
export function completeSource(f) {
  const tables = api.EXPORT_TABLES.map(name => ({name,primaryKey:['id'],columns:[{name:'id',type:'uuid',nullable:false}]}));
  const replace = (name, columns) => { tables.find(t=>t.name===name).columns=columns.map(([name,type])=>({name,type,nullable:false})); };
  replace('capture_request',[['id','uuid'],['snapshot_id','uuid'],['encounter_id','uuid'],['payload_hash','text'],['source_url','text']]);
  replace('snapshot',[['id','uuid'],['content_hash','text'],['content_gzip','bytea']]);
  replace('encounter',[['id','uuid'],['snapshot_id','uuid']]);
  tables.find(t=>t.name==='person').columns.push({name:'profile_url',type:'text',nullable:true});
  tables.push(...structuredClone(api.EXPORT_WALK_CATALOG),structuredClone(api.EXPORT_INDEX_RECEIPT_CATALOG),...structuredClone(api.EXPORT_MEDIA_CATALOG));
  const records = {capture_request:[{id:f.parent.requestId,snapshot_id:f.parent.snapshotId,encounter_id:f.parent.encounterId,payload_hash:f.parent.payloadHash,source_url:f.parent.sourceUrl}],
    snapshot:[{id:f.parent.snapshotId,content_hash:f.parent.contentHash,content_gzip:'\\x'+f.parent.contentGzip.toString('hex')}],
    encounter:[{id:f.parent.encounterId,snapshot_id:f.parent.snapshotId}], snapshot_media_intent:[],snapshot_media_state:[],snapshot_media_receipt:[],snapshot_media_payload:[]};
  for(const r of f.rows()) {
    records.snapshot_media_intent.push({id:r.id,capture_request_id:r.requestId,snapshot_id:r.snapshotId,encounter_id:r.encounterId,
      parent_hash:r.parentHash,content_hash:r.contentHash,registration_hash:r.registrationHash,selection_hash:r.selectionHash,selected_at:r.selectedAt,registered_at:r.registeredAt});
    records.snapshot_media_state.push({intent_id:r.id,state:r.state,generation:String(r.generation),upload_until:r.uploadUntil,selection:r.selection===null?null:JSON.stringify(r.selection)});
    if(r.receipt)records.snapshot_media_receipt.push({intent_id:r.id,body:JSON.stringify(r.receipt),byte_hash:r.receipt.byteHash,byte_length:String(r.receipt.byteLength)});
    if(f.payloads().has(r.id))records.snapshot_media_payload.push({intent_id:r.id,bytes:'\\x'+f.payloads().get(r.id).toString('hex')});
  }
  return { tables,records,source:{async transaction(work){return work({capturedAt:async()=>f.at,catalog:async()=>tables,
    async *rows(table){for(const row of records[table.name]??[])yield table.columns.map(c=>row[c.name]??null);}});}} };
}
