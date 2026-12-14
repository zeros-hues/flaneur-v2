import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
const bundle=await build({stdin:{contents:`export * from './lib/capture/index-receipt-policy';
export {receiptIndexProcessor} from './lib/processing/receipt-index-worker';
export {receiptIndexFingerprint,receiptBindingFromInput} from './lib/processing/receipt-index-input';
export {semanticFingerprint} from './lib/processing/capture-semantic';
export {captureDocumentText} from './lib/processing/index-receipt';`,resolveDir:process.cwd()},
bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const env={CAPTURE_INDEX_RECEIPT_ENABLED:'true',CAPTURE_INDEX_RECEIPT_SOURCE_URL:'https://example.test/project',
 CAPTURE_INDEX_RECEIPT_FROM:'2026-11-07T12:00:00Z',CAPTURE_INDEX_RECEIPT_UNTIL:'2026-11-07T12:10:00Z'};
const input={snapshotId:id(1),artifactId:id(2),representationId:id(3),text:'Source text 😀',textHash:'a'.repeat(64),
 parseFingerprint:'b'.repeat(64),notes:[{id:id(4),body:'Precise owner context'}]};
const binding=api.receiptBindingFromInput(input);
const lease={jobId:id(5),token:id(6),snapshotId:input.snapshotId,inputFingerprint:binding.indexFingerprint,kind:'index',expiresAt:Date.now()+300000};
const vector=Array.from({length:768},(_,i)=>i===0?1:0);

test('operator command defaults to prepared with no database/provider access',()=>{
 const result=spawnSync(process.execPath,['scripts/processing/receipt-acceptance.mjs'],{encoding:'utf8'});
 assert.equal(result.status,0);const report=JSON.parse(result.stdout);
 assert.equal(report.status,'prepared');assert.equal(report.databaseAccess,false);assert.equal(report.providerCalls,false);
});
test('operator command rejects missing or malformed scope before loading credentials/providers',()=>{
 for(const args of [['--process-approved'],['--process-approved','--request-id','bad-id']]){
  const result=spawnSync(process.execPath,['scripts/processing/receipt-acceptance.mjs',...args],{encoding:'utf8'});
  assert.equal(result.status,1);assert.equal(JSON.parse(result.stderr).code,'INDEX_RECEIPT_REQUEST_INVALID');
 }
});

test('receipt opt-in defaults off and requires every private control',()=>{
 assert.equal(api.receiptCaptureWindow({}),null);
 for(const key of Object.keys(env)){const missing={...env};delete missing[key];assert.equal(api.receiptCaptureWindow(missing),null);}
 for(const value of ['TRUE','1','false'])assert.equal(api.receiptCaptureWindow({...env,CAPTURE_INDEX_RECEIPT_ENABLED:value}),null);
});
test('receipt window rejects broad URLs, credentials, invalid dates and excess duration',()=>{
 for(const url of ['http://example.test/project','https://u:p@example.test/project','https://example.test/project#part','*.example.test','https://example.test'])
  assert.equal(api.receiptCaptureWindow({...env,CAPTURE_INDEX_RECEIPT_SOURCE_URL:url}),null);
 for(const until of ['2026-11-07T12:00:00Z','2026-11-07T11:59:00Z','2026-11-07T13:00:00Z','2026-02-31T12:05:00Z','yesterday'])
  assert.equal(api.receiptCaptureWindow({...env,CAPTURE_INDEX_RECEIPT_UNTIL:until}),null);
});
test('only exact canonical URL and server receipt time match the bounded window',()=>{
 const window=api.receiptCaptureWindow(env);assert.ok(window);
 assert.equal(api.receiptCaptureMatches(window,env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,new Date(env.CAPTURE_INDEX_RECEIPT_FROM),env.CAPTURE_INDEX_RECEIPT_FROM),true);
 for(const time of ['2026-11-07T11:59:59Z',env.CAPTURE_INDEX_RECEIPT_UNTIL,'2026-11-08T12:05:00Z'])
  assert.equal(api.receiptCaptureMatches(window,env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,new Date(time),env.CAPTURE_INDEX_RECEIPT_FROM),false);
 for(const url of ['https://other.test/project','https://example.test/project/','https://example.test/project?other=1'])
  assert.equal(api.receiptCaptureMatches(window,url,new Date('2026-11-07T12:05:00Z'),env.CAPTURE_INDEX_RECEIPT_FROM),false);
 assert.equal(api.receiptCaptureMatches(null,env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,new Date(),env.CAPTURE_INDEX_RECEIPT_FROM),false);
});
test('an older queued Save cannot consume the fresh window when delivered now',()=>{
 const window=api.receiptCaptureWindow(env),now=new Date('2026-11-07T12:05:00Z');
 for(const savedAt of ['2026-11-06T12:05:00Z','2026-11-07T11:59:59Z',env.CAPTURE_INDEX_RECEIPT_UNTIL,'bad-clock',undefined])
  assert.equal(api.receiptCaptureMatches(window,env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,now,savedAt),false);
 assert.equal(api.receiptCaptureMatches(window,env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,now,'2026-11-07T12:04:59Z'),true);
});
test('equivalent window clocks share one consumption identity and different scopes do not',()=>{
 assert.equal(api.receiptCaptureWindow(env).id,api.receiptCaptureWindow({...env,CAPTURE_INDEX_RECEIPT_FROM:'2026-11-07T17:30:00+05:30'}).id);
 assert.notEqual(api.receiptCaptureWindow(env).id,api.receiptCaptureWindow({...env,CAPTURE_INDEX_RECEIPT_SOURCE_URL:'https://example.test/other'}).id);
});
test('receipt index fingerprint differs from legacy, preserving old index/enrich contracts',()=>{
 const before={index:api.semanticFingerprint(input,'index'),enrich:api.semanticFingerprint(input,'enrich')};
 assert.notEqual(api.receiptIndexFingerprint(input),before.index);
 assert.equal(binding.indexFingerprint,api.receiptIndexFingerprint(input));
 assert.deepEqual(before,{index:api.semanticFingerprint(input,'index'),enrich:api.semanticFingerprint(input,'enrich')});
});
test('worker embeds exact source/owner text once as document, without Concept calls',async()=>{
 const calls=[];
 const process=api.receiptIndexProcessor(async()=>({input,binding}),{async embed(texts,task){calls.push({texts,task});return [vector];}});
 let renewals=0;const result=await process(lease,async()=>{renewals++;return true;});
 assert.deepEqual(calls,[{texts:[api.captureDocumentText(input)],task:'RETRIEVAL_DOCUMENT'}]);
 assert.equal(renewals,2);assert.equal(result.outcome,'succeeded');assert.deepEqual(result.result.binding,binding);
 assert.deepEqual(result.result.vector,vector);assert.notEqual(result.result.vector,vector);
});
test('wrong kind, missing opt-in, stale fingerprint and mismatched provider input never call provider',async()=>{
 let calls=0;const providers={async embed(){calls++;return [vector];}};
 for(const [job,read] of [
  [{...lease,kind:'enrich'},async()=>({input,binding})],
  [lease,async()=>null],
  [{...lease,inputFingerprint:'f'.repeat(64)},async()=>({input,binding})],
  [lease,async()=>({input:{...input,text:'changed'},binding})],
 ])await assert.rejects(api.receiptIndexProcessor(read,providers)(job,async()=>true));
 assert.equal(calls,0);
});
test('lease loss before provider stops export; loss after provider prevents completion',async()=>{
 let calls=0;const process=api.receiptIndexProcessor(async()=>({input,binding}),{async embed(){calls++;return [vector];}});
 await assert.rejects(process(lease,async()=>false),/LEASE_LOST/);assert.equal(calls,0);
 let renewals=0;await assert.rejects(process(lease,async()=>++renewals===1),/LEASE_LOST/);assert.equal(calls,1);
});
test('provider failure and malformed/zero outputs produce no successful receipt result',async()=>{
 for(const output of [[],[[]],[Array(768).fill(0)],[vector,vector]]){
  const process=api.receiptIndexProcessor(async()=>({input,binding}),{async embed(){return output;}});
  await assert.rejects(process(lease,async()=>true));
 }
 await assert.rejects(api.receiptIndexProcessor(async()=>({input,binding}),{async embed(){throw new Error('fixture failure');}})(lease,async()=>true),/fixture failure/);
});
