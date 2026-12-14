// Synthetic installed-extension laboratory only; never reads .env or app databases.
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {startLabChrome} from './chrome.mjs';
import {build} from 'esbuild';
import sharp from 'sharp';
import assert from 'node:assert/strict';
if(process.argv.length!==2)throw Error('LAB_ARGUMENTS_INVALID');
const directory=resolve('node_modules/.cache/flaneur/mv3-media-lab');await mkdir(directory,{recursive:true});
await writeFile(join(directory,'manifest.json'),JSON.stringify({manifest_version:3,name:'Flaneur Synthetic Media Lab',version:'0.0.1',
  permissions:['storage'],host_permissions:[],background:{service_worker:'worker.js',type:'module'},
  content_security_policy:{extension_pages:"default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; object-src 'none'"}}));
await writeFile(join(directory,'lab.html'),'<!doctype html><script type="module" src="page.js"></script><p>Synthetic media lab</p>');
for(const [entry,out] of [['page.mjs','page.js'],['worker.mjs','worker.js']]){
  const bundle=await build({entryPoints:[`scripts/visual-context/mv3/${entry}`],bundle:true,write:false,platform:'browser',format:'esm'});
  await writeFile(join(directory,out),bundle.outputFiles[0].contents);
}
await writeFile(join(directory,'untrusted.html'),'<!doctype html><p>Synthetic message-denial page</p>');
await writeFile(join(directory,'synthetic.png'),await sharp({create:{width:12,height:8,channels:3,background:'#e27644'}}).png().toBuffer());
const profile=await mkdtemp(join(tmpdir(),'flaneur-mv3-lab-'));let chrome;
const results=[];let page,extensionId;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function check(name,work){try{await work();results.push({name,passed:true});}catch(error){results.push({name,passed:false,error:error.message});}}
async function openPage(file='lab.html'){
  const p=await chrome.page(`chrome-extension://${extensionId}/${file}`);
  const expression=file==='lab.html'?'window.labReady===true':'document.readyState==="complete"';
  for(let index=0;index<100;index++){if(await p.evaluate(expression))return p;await pause(50);}
  throw Error('LAB_PAGE_NOT_READY');
}
const invoke=(message,target=page)=>target.evaluate(`chrome.runtime.sendMessage(${JSON.stringify(message)})`);
async function ok(message,target=page){const result=await invoke(message,target);assert.equal(result.ok,true,result.code);return result.value;}
async function prepare(){const frozen=await page.evaluate('window.lab.freeze()');return {frozen,ticket:await ok({kind:'issue',frozen})};}
async function commit(ticket,failpoint){return invoke({kind:'commit',...ticket,...(failpoint?{failpoint}:{})});}
async function stopWorker(){
  await chrome.send('ServiceWorker.enable',{},page.sessionId);
  const before=(await chrome.send('Target.getTargets')).targetInfos.filter(t=>t.type==='service_worker'&&t.url.startsWith(`chrome-extension://${extensionId}/`));
  assert.ok(before.length>0);
  await chrome.send('ServiceWorker.stopAllWorkers',{},page.sessionId);
  for(let i=0;i<100;i++){
    const remaining=(await chrome.send('Target.getTargets')).targetInfos.some(t=>before.some(old=>old.targetId===t.targetId));
    if(!remaining)return;await pause(30);
  }
  throw Error('LAB_WORKER_NOT_STOPPED');
}
try{
  chrome=await startLabChrome(profile);
  const extension=await chrome.send('Extensions.loadUnpacked',{path:directory});
  extensionId=extension.id;page=await openPage();
  await check('installed synthetic MV3 package has storage only and no host permissions',async()=>{
    const permissions=await page.evaluate('chrome.permissions.getAll()');assert.deepEqual(permissions.origins,[]);assert.deepEqual(permissions.permissions,['storage']);
  });
  await check('actual sender URL boundary rejects another packaged page',async()=>{
    const untrusted=await openPage('untrusted.html');assert.equal((await invoke({kind:'diagnostics'},untrusted)).code,'LAB_SENDER_DENIED');
    await chrome.send('Target.closeTarget',{targetId:untrusted.targetId});
  });
  await check('arbitrary resource and mismatched frozen binding are rejected',async()=>{
    const frozen=await page.evaluate('window.lab.freeze()');frozen.descriptor.url='https://media.invalid/not-allowed.png';
    assert.equal((await invoke({kind:'issue',frozen})).code,'LAB_SELECTION_INVALID');
  });
  await check('token bound to actual sender document rejects another same-URL document',async()=>{
    const {ticket}=await prepare(),other=await openPage();
    assert.equal((await invoke({kind:'commit',...ticket},other)).code,'LAB_TOKEN_SCOPE');
    await chrome.send('Target.closeTarget',{targetId:other.targetId});
  });
  let first;
  await check('one-use token journals real Blob before parent delivery and rejects replay',async()=>{
    first=await prepare();assert.equal((await commit(first.ticket)).ok,true);
    assert.equal((await commit(first.ticket)).code,'LAB_TOKEN_EXPIRED');
    const state=await ok({kind:'status',id:first.ticket.id});assert.equal(state.hasBlob,true);assert.equal(state.label,'queued on device');
  });
  await check('real Chrome storage reorders keys; shared queue replays without lab normalization',async()=>{
    const stored=await page.evaluate(`(async()=> (await chrome.storage.local.get(${JSON.stringify('flaneur-outbox-v2:'+first.frozen.envelope.requestId)}))[${JSON.stringify('flaneur-outbox-v2:'+first.frozen.envelope.requestId)}].payload)()`);
    assert.notDeepEqual(Object.keys(stored),Object.keys(first.frozen.envelope));
    const diagnostics=await ok({kind:'pump'});assert.equal(diagnostics.normalizationAdapter,false);
    assert.equal((await ok({kind:'status',id:first.ticket.id})).label,'image saved');
  });
  for(const [mode,marker] of [['normalized',false],['stored',false],['stored',true]])await check(
    `actual Chrome unversioned ${mode} ${marker?'marker':'receipt'} replays without sending or changing proof`,async()=>{
      const frozen=await page.evaluate('window.lab.freeze()'),result=await ok({kind:'legacy-probe',frozen,mode,marker});
      assert.equal(result.state,'saved');assert.equal(result.changedRejected,true);assert.equal(result.hashPreserved,true);
      assert.equal(result.unversioned,true);assert.equal(result.sends,0);
    });
  for(const [mode,code] of [['tagged-legacy','CAPTURE_ID_CONFLICT'],['unknown-version','OUTBOX_RECEIPT_INVALID']])await check(
    `actual Chrome ${mode} receipt fails closed`,async()=>{
      const frozen=await page.evaluate('window.lab.freeze()'),result=await ok({kind:'legacy-probe',frozen,mode});
      assert.equal(result.errorCode,code);assert.equal(result.sends,0);
    });
  await check('actual Chrome conflicting pending source is retained despite an old saved receipt',async()=>{
    const frozen=await page.evaluate('window.lab.freeze()'),result=await ok({kind:'legacy-probe',frozen,mode:'conflicting-pending'});
    assert.equal(result.code,'CAPTURE_ID_CONFLICT');assert.equal(result.retained,true);assert.equal(result.sends,0);
  });
  await check('browser canonical parent hash matches existing server captureFingerprint contract',async()=>{
    const reference=await build({stdin:{contents:"export {captureFingerprint,captureV2} from './lib/capture/v2-contract';",resolveDir:process.cwd()},
      bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
    const file=resolve('node_modules/.cache/flaneur/mv3-parent-reference.mjs');await writeFile(file,reference.outputFiles[0].contents);
    const server=await import(pathToFileURL(file).href);
    assert.equal((await ok({kind:'status',id:first.ticket.id})).canonicalParentHash,server.captureFingerprint(server.captureV2.parse(first.frozen.envelope)));
  });
  await check('forced service-worker termination recovers persisted receipts without duplicate Saves',async()=>{
    const before=await ok({kind:'diagnostics'});await stopWorker();
    const state=await ok({kind:'status',id:first.ticket.id});assert.equal(state.state,'saved');
    const after=await ok({kind:'diagnostics'});assert.equal(after.parents,before.parents);assert.equal(after.images,before.images);
  });
  await check('interruption after journal commit preserves text Save and never re-fetches missing bytes',async()=>{
    const before=await ok({kind:'diagnostics'}),{ticket}=await prepare();
    assert.equal((await commit(ticket,'after-journal')).code,'LAB_INTERRUPTED_AFTER_JOURNAL');await stopWorker();
    const state=await ok({kind:'status',id:ticket.id});assert.equal(state.label,'post saved; image unavailable');
    const after=await ok({kind:'diagnostics'});assert.equal(after.acquisitions,before.acquisitions);assert.equal(after.parents,before.parents+1);
  });
  await check('interruption after Blob commit recovers exact bytes before parent queue publication',async()=>{
    const {ticket}=await prepare();assert.equal((await commit(ticket,'after-blob')).code,'LAB_INTERRUPTED_AFTER_BLOB');
    const before=await ok({kind:'status',id:ticket.id});assert.equal(before.hasBlob,true);await stopWorker();
    const after=await ok({kind:'status',id:ticket.id});assert.equal(after.state,'saved');assert.equal(after.byteHash,before.byteHash);assert.equal(after.hasBlob,false);
  });
  await check('lost parent acknowledgment keeps Blob and replay reuses one remote parent',async()=>{
    const before=await ok({kind:'diagnostics'}),{ticket}=await prepare();await ok({kind:'control',flags:{dropParent:true}});await commit(ticket);await ok({kind:'pump'});
    const pending=await ok({kind:'status',id:ticket.id});assert.equal(pending.label,'queued on device');assert.equal(pending.hasBlob,true);
    await ok({kind:'retry',id:ticket.id});const after=await ok({kind:'diagnostics'});assert.equal(after.parents,before.parents+1);assert.equal(after.images,before.images+1);
  });
  await check('lost child acknowledgment retains Blob through actual worker termination and idempotent retry',async()=>{
    const before=await ok({kind:'diagnostics'}),{ticket}=await prepare();await ok({kind:'control',flags:{dropImage:true}});await commit(ticket);await ok({kind:'pump'});
    const pending=await ok({kind:'status',id:ticket.id});assert.equal(pending.label,'post saved; image pending');assert.equal(pending.hasBlob,true);
    await stopWorker();const after=await ok({kind:'status',id:ticket.id});assert.equal(after.state,'saved');assert.equal(after.byteHash,pending.byteHash);
    const counts=await ok({kind:'diagnostics'});assert.equal(counts.parents,before.parents+1);assert.equal(counts.images,before.images+1);
  });
  await check('mismatched image acknowledgment cannot release Blob or claim image saved',async()=>{
    const {ticket}=await prepare();await ok({kind:'control',flags:{corruptImage:true}});await commit(ticket);await ok({kind:'pump'});
    assert.equal((await ok({kind:'status',id:ticket.id})).hasBlob,true);await ok({kind:'pump'});assert.equal((await ok({kind:'status',id:ticket.id})).state,'saved');
  });
  await check('local cancellation fences an in-flight acknowledgment without claiming remote erasure',async()=>{
    const before=await ok({kind:'diagnostics'}),{ticket}=await prepare();await ok({kind:'control',flags:{holdImage:true}});await commit(ticket);
    await page.evaluate('window.pendingPump=window.lab.send({kind:"pump"});true');
    for(let i=0;i<100;i++){if((await ok({kind:'diagnostics'})).images>before.images)break;await pause(20);}
    await ok({kind:'cancel',id:ticket.id});await ok({kind:'release'});await page.evaluate('window.pendingPump');
    const state=await ok({kind:'status',id:ticket.id});assert.equal(state.state,'cancelled-local');assert.equal(state.hasBlob,false);assert.match(state.label,/remote state unknown/);
  });
  await check('non-durable selection token expires on worker restart without inventing a Save',async()=>{
    const before=await ok({kind:'diagnostics'}),{ticket}=await prepare();await stopWorker();
    assert.equal((await commit(ticket)).code,'LAB_TOKEN_EXPIRED');assert.equal((await ok({kind:'diagnostics'})).parents,before.parents);
  });
  await check('whole-browser restart preserves Blob journal, request identity and idempotent remote receipts',async()=>{
    const {ticket}=await prepare();await commit(ticket,'after-blob');const state=await ok({kind:'status',id:ticket.id});assert.equal(state.hasBlob,true);
    const before=await ok({kind:'diagnostics'});await chrome.close();chrome=await startLabChrome(profile);
    const loaded=await chrome.send('Extensions.loadUnpacked',{path:directory});assert.equal(loaded.id,extensionId);page=await openPage();
    const restored=await ok({kind:'status',id:ticket.id});assert.equal(restored.state,'saved');assert.equal(restored.requestId,state.requestId);assert.equal(restored.byteHash,state.byteHash);
    const after=await ok({kind:'diagnostics'});assert.equal(after.parents,before.parents+1);assert.equal(after.images,before.images+1);
  });
  await check('corrupt local Blob is retained as local error without upload or blocking another Save',async()=>{
    const {ticket}=await prepare();await commit(ticket,'after-blob');const before=await ok({kind:'diagnostics'});
    await page.evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.open('flaneur-synthetic-media-lab',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('journal','readwrite'),s=tx.objectStore('journal'),q=s.get(${JSON.stringify(ticket.id)});q.onsuccess=()=>s.put({...q.result,blob:new Blob(['corrupt'],{type:'image/png'})});tx.oncomplete=()=>{db.close();resolve(true);};tx.onabort=reject;};})`);
    await ok({kind:'pump'});const broken=await ok({kind:'status',id:ticket.id});assert.equal(broken.state,'local-error');assert.equal(broken.hasBlob,true);
    assert.equal((await ok({kind:'diagnostics'})).images,before.images);
    const next=await prepare();await commit(next.ticket);await ok({kind:'pump'});assert.equal((await ok({kind:'status',id:next.ticket.id})).state,'saved');
  });
  const report={stage:'MV3_SYNTHETIC_ONLY',recordedAt:new Date().toISOString(),browser:(await chrome.send('Browser.getVersion')).product,
    backend:'mock IndexedDB only',queueNormalization:'shared validated-envelope-v1; no lab adapter',passed:results.filter(r=>r.passed).length,failed:results.filter(r=>!r.passed).length,
    realCaptures:0,appDatabaseAccess:false,providerCalls:0,realHostPermissions:[],extensionSourceChanged:true,installedUserExtensionChanged:false,tests:results};
  await writeFile(resolve('node_modules/.cache/flaneur/mv3-media-lab-results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;
}catch(error){console.error(JSON.stringify({status:'failed',code:error.message}));process.exitCode=1;}
finally{
  await chrome?.close();
  const target=resolve(profile),base=resolve(tmpdir());
  if(dirname(target)===base&&target.startsWith(join(base,'flaneur-mv3-lab-')))await rm(target,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
}
