import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID,webcrypto} from 'node:crypto';
import {build} from 'esbuild';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const bundle=await build({stdin:{contents:`export * from './extension/lib/capture-v2'; export * from './extension/lib/capture-queue';
export * from './extension/lib/capture-storage';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const body=()=>({version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:123/',
  html:'<p>Exact 🧪 source\nwith spacing </p>',reasonForNoticing:'  synthetic note 🧪  ',urn:'urn:li:activity:123',extensionVersion:'fixture',clientCapturedAt:'2026-11-09T00:00:00.000Z'});
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ordered=value=>Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0));
function store(){const items=new Map(),receipts=new Map();return {items,receipts,list:async()=>structuredClone([...items.values()]),
  put:async item=>items.set(item.requestId,structuredClone({...item,payload:ordered(item.payload)})),remove:async id=>items.delete(id),
  receipt:async id=>receipts.get(id)??null,saveReceipt:async receipt=>receipts.set(receipt.requestId,structuredClone(receipt))};}
test('validated hash is independent of key order and retains the existing normalized JSON digest',async()=>{
  const original=body(),expected=digest(original);
  assert.equal(await api.payloadHash(original),expected);
  assert.equal(await api.payloadHash(ordered(original)),expected);
  assert.equal(await api.payloadHash(Object.fromEntries(Object.entries(original).reverse())),expected);
  assert.notEqual(expected,digest(ordered(original)));
});
test('reordered pending storage survives accept/restart/pump with same UUID and exact content',async()=>{
  const storage=store(),original=body();let calls=0;
  await api.captureQueue(storage,()=>assert.fail('accept must not send')).accept(original);
  const queue=api.captureQueue(storage,async sent=>{calls++;assert.deepEqual(sent,original);return {state:'saved',requestId:sent.requestId};});
  assert.equal((await queue.accept(Object.fromEntries(Object.entries(original).reverse()))).state,'queued');
  await queue.pump();assert.equal(calls,1);assert.equal(storage.items.size,0);
  const receipt=storage.receipts.get(original.requestId);assert.equal(receipt.hashVersion,api.CAPTURE_HASH_VERSION);assert.equal(receipt.payloadHash,digest(original));
  assert.equal((await queue.accept(original)).state,'saved');assert.equal(calls,1);
});
test('both recognized unversioned legacy receipt encodings replay without sending or rewriting proof',async()=>{
  for(const legacyOrder of [value=>value,ordered]){
    const original=body(),storage=store();let calls=0;
    const receipt={requestId:original.requestId,payloadHash:digest(legacyOrder(original)),savedAt:1,processing:'queued'};
    storage.receipts.set(original.requestId,structuredClone(receipt));
    const queue=api.captureQueue(storage,()=>{calls++;throw Error();});
    assert.equal((await queue.accept(original)).state,'saved');assert.equal(calls,0);assert.deepEqual(storage.receipts.get(original.requestId),receipt);
  }
});
test('legacy receipt cannot acknowledge changed HTML, note, URL, clock, URN, adapter or version',async()=>{
  const original=body(),storage=store();storage.receipts.set(original.requestId,{requestId:original.requestId,payloadHash:digest(ordered(original)),savedAt:1,processing:'queued'});
  const queue=api.captureQueue(storage,()=>assert.fail('no network'));
  const changes=[{html:original.html+' '},{reasonForNoticing:original.reasonForNoticing.trim()},{sourceUrl:original.sourceUrl+'?trk=changed'},
    {clientCapturedAt:'2026-11-09T00:00:00Z'},{urn:'urn:li:activity:456'},{extensionVersion:'changed'},
    {adapterId:'web',kind:'article',sourceUrl:'https://example.invalid/project',urn:null}];
  for(const change of changes)await assert.rejects(queue.accept({...original,...change}),/CAPTURE_ID_CONFLICT/);
  assert.equal(storage.items.size,0);
});
test('versioned receipts cannot silently use legacy hashes; unknown versions and hashes fail closed',async()=>{
  const original=body(),storage=store();const queue=api.captureQueue(storage,()=>assert.fail());
  for(const receipt of [{payloadHash:digest(ordered(original)),hashVersion:api.CAPTURE_HASH_VERSION},
    {payloadHash:digest(original),hashVersion:'future-version'}, {payloadHash:'0'.repeat(64)}]){
    storage.receipts.set(original.requestId,{requestId:original.requestId,savedAt:1,processing:'queued',...receipt});
    await assert.rejects(queue.accept(original),/CAPTURE_ID_CONFLICT/);
  }
});
test('pending payload conflicting with acknowledged receipt is retained instead of deleted',async()=>{
  const original=body(),storage=store();await storage.put({requestId:original.requestId,payload:{...original,reasonForNoticing:'different'},state:'queued',attempts:0,nextAttemptAt:0,lastErrorCode:null});
  storage.receipts.set(original.requestId,{requestId:original.requestId,payloadHash:digest(ordered(original)),savedAt:1,processing:'queued'});
  await assert.rejects(api.captureQueue(storage,()=>assert.fail()).pump(),/CAPTURE_ID_CONFLICT/);assert.equal(storage.items.size,1);
});
test('known legacy receipt permits safe cleanup of identical pending leftover without another send',async()=>{
  const original=body(),storage=store();await storage.put({requestId:original.requestId,payload:original,state:'queued',attempts:0,nextAttemptAt:0,lastErrorCode:null});
  storage.receipts.set(original.requestId,{requestId:original.requestId,payloadHash:digest(ordered(original)),savedAt:1,processing:'queued'});
  await api.captureQueue(storage,()=>assert.fail()).pump();assert.equal(storage.items.size,0);
});
