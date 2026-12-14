// Synthetic installed MV3 wire/gesture acceptance. No .env, real hosts, DB or providers.
import {mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {startLabChrome} from './chrome.mjs';
import {build} from 'esbuild';
import sharp from 'sharp';
import assert from 'node:assert/strict';
if(process.argv.length!==2)throw Error('LAB_ARGUMENTS_INVALID');
const directory=resolve('node_modules/.cache/flaneur/mv3-wire-lab');await mkdir(directory,{recursive:true});
const png=await sharp({create:{width:12,height:8,channels:3,background:'#e27644'}}).png().toBuffer();
await writeFile(join(directory,'synthetic.png'),png);
await writeFile(join(directory,'manifest.json'),JSON.stringify({manifest_version:3,name:'Flaneur Synthetic Wire Lab',version:'0.0.1',
  permissions:['storage'],host_permissions:[],background:{service_worker:'worker.js',type:'module'},
  content_security_policy:{extension_pages:"default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' https://media.invalid; object-src 'none'"}}));
await writeFile(join(directory,'wire.html'),'<!doctype html><script type="module" src="page.js"></script><p>Synthetic wire lab</p>');
await writeFile(join(directory,'untrusted.html'),'<!doctype html><p>Untrusted synthetic sender</p>');
for(const [entry,out] of [['wire-page.mjs','page.js'],['wire-worker.mjs','worker.js']]){
  const result=await build({entryPoints:[`scripts/visual-context/mv3/${entry}`],bundle:true,write:false,platform:'browser',format:'esm'});
  await writeFile(join(directory,out),result.outputFiles[0].contents);
}
const reference=await build({stdin:{contents:"export * from './lib/media/contracts'; export * from './lib/media/selection'; export * from './lib/capture/v2-contract';",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
const ref=resolve('node_modules/.cache/flaneur/wire-server-reference.mjs');await writeFile(ref,reference.outputFiles[0].contents);
const server=await import(pathToFileURL(ref).href);
const profile=await mkdtemp(join(tmpdir(),'flaneur-mv3-wire-lab-'));let chrome,page,extensionId;
const results=[],interceptionErrors=[];let fixtureResponses=0;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const invoke=(message,target=page)=>target.evaluate(`chrome.runtime.sendMessage(${JSON.stringify(message)})`);
async function ok(message,target=page){const result=await invoke(message,target);assert.equal(result.ok,true,result.code);return result.value;}
async function check(name,work){console.log(JSON.stringify({check:name,status:'running'}));try{await work();results.push({name,passed:true});}catch(e){results.push({name,passed:false,error:e.message});}console.log(JSON.stringify(results.at(-1)));}
async function openPage(file='wire.html'){
  const target=await chrome.page('about:blank');
  // Fulfill the reserved HTTPS fixture inside CDP before navigation. It never leaves Chrome.
  chrome.onEvent(message=>{
    if(message.method!=='Fetch.requestPaused'||message.sessionId!==target.sessionId)return;
    const {requestId,request}=message.params;
    const work=request.url==='https://media.invalid/selected.png?fixture=wire-v1'
      ?chrome.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'image/png'},{name:'Cache-Control',value:'no-store'}],body:png.toString('base64')},target.sessionId).then(()=>{fixtureResponses++;})
      :chrome.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'},target.sessionId);
    void work.catch(()=>interceptionErrors.push('LAB_FIXTURE_INTERCEPTION_FAILED'));
  });
  await chrome.send('Fetch.enable',{patterns:[{urlPattern:'https://media.invalid/*',requestStage:'Request'}]},target.sessionId);
  await chrome.send('Page.navigate',{url:`chrome-extension://${extensionId}/${file}`},target.sessionId);
  for(let i=0;i<100;i++){
    if(await target.evaluate(file==='wire.html'?'window.wireReady===true':'document.readyState==="complete"'))return target;
    await pause(50);
  }
  throw Error('LAB_WIRE_PAGE_NOT_READY');
}
async function click(){
  const p=await page.evaluate('window.wire.rect()');
  await chrome.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1},page.sessionId);
  await chrome.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1},page.sessionId);
  return page.evaluate('(async()=>{if(window.wire.error)return {error:window.wire.error};return await window.wire.pending;})()');
}
async function prepare(){
  await page.evaluate('window.wire.reset()');const prepared=await click();assert.ok(prepared?.registration,prepared?.error);
  return {prepared,ticket:await ok({kind:'issue',prepared})};
}
async function stopWorker(){
  await chrome.send('ServiceWorker.enable',{},page.sessionId);
  const before=(await chrome.send('Target.getTargets')).targetInfos.filter(t=>t.type==='service_worker'&&t.url.startsWith(`chrome-extension://${extensionId}/`));
  assert.ok(before.length);await chrome.send('ServiceWorker.stopAllWorkers',{},page.sessionId);
  for(let i=0;i<100;i++){
    if(!(await chrome.send('Target.getTargets')).targetInfos.some(t=>before.some(old=>old.targetId===t.targetId)))return;
    await pause(30);
  }
  throw Error('LAB_WIRE_WORKER_NOT_STOPPED');
}
try{
  chrome=await startLabChrome(profile);extensionId=(await chrome.send('Extensions.loadUnpacked',{path:directory})).id;page=await openPage();
  await check('isolated package has storage only and no host grants',async()=>{
    const p=await page.evaluate('chrome.permissions.getAll()');assert.deepEqual(p.origins,[]);assert.deepEqual(p.permissions,['storage']);
    assert.ok(fixtureResponses>0);assert.deepEqual(interceptionErrors,[]);
  });
  await check('script-created click is denied without a frozen selection',async()=>{
    await page.evaluate('window.wire.reset()');assert.equal(await page.evaluate('window.wire.untrusted()'),'MEDIA_SELECTION_UNSUPPORTED');
    assert.equal(await page.evaluate('window.wire.prepared'),null);
  });
  let first;
  await check('trusted CDP browser click freezes cleaned path and exact server-compatible parent',async()=>{
    first=await prepare();const p=first.prepared;
    assert.deepEqual(p.registration.selection.path,[1]);assert.equal(p.envelope.html.includes('data-flaneur-media-selection'),false);
    assert.equal(p.envelope.html.includes('Removed preceding subtree'),false);
    assert.equal(p.registration.parentPayloadHash,server.captureFingerprint(server.captureV2.parse(p.envelope)));
    const parent={requestId:p.envelope.requestId,sourceUrl:p.envelope.sourceUrl,payloadHash:p.registration.parentPayloadHash,
      contentHash:p.registration.snapshotContentHash,contentGzip:gzipSync(p.envelope.html)};
    server.verifyMediaSelection(parent,server.mediaRegistration.parse(p.registration),['https://media.invalid']);
  });
  await check('sender URL and document scope deny untrusted and second-document commits',async()=>{
    const untrusted=await openPage('untrusted.html');assert.equal((await invoke({kind:'diagnostics'},untrusted)).code,'LAB_WIRE_SENDER_DENIED');
    const other=await openPage();assert.equal((await invoke({kind:'commit',token:first.ticket.token},other)).code,'LAB_WIRE_TOKEN_SCOPE');
    await chrome.send('Target.closeTarget',{targetId:untrusted.targetId});await chrome.send('Target.closeTarget',{targetId:other.targetId});
  });
  await check('one-use ticket journals Blob; complete matching wire receipt alone releases it',async()=>{
    const state=await ok({kind:'commit',token:first.ticket.token});assert.equal(state.hasBlob,true);
    assert.equal((await invoke({kind:'commit',token:first.ticket.token})).code,'LAB_WIRE_TOKEN_EXPIRED');
    await ok({kind:'pump'});const saved=await ok({kind:'status',id:first.ticket.id});assert.equal(saved.state,'saved');assert.equal(saved.receiptVerified,true);assert.equal(saved.hasBlob,false);
    const receipt=server.mediaReceipt.parse(await ok({kind:'proof',id:first.ticket.id}));
    const {receiptHash,storedAt,...binding}=receipt;assert.equal(receiptHash,server.hashContract('media-receipt-v1',binding));
    assert.equal(receipt.registrationHash,first.prepared.registrationHash);
  });
  await check('later live DOM, resource and note changes cannot replace the frozen epoch',async()=>{
    const {prepared}=await prepare();
    await page.evaluate('window.wire.mutateEpoch()');
    assert.deepEqual(await page.evaluate('window.wire.prepared'),prepared);
    await page.evaluate('window.wire.restoreEpoch()');
  });
  for(const mode of ['responsive','hidden','avatar','removed'])await check(`${mode} IMG is rejected at the trusted DOM boundary`,async()=>{
    await page.evaluate(`window.wire.reset();window.wire.variant(${JSON.stringify(mode)})`);
    const result=await click();assert.equal(result.error,'MEDIA_SELECTION_UNSUPPORTED');
    await page.evaluate('window.wire.variant("restore")');
  });
  await check('modified frozen parent or unreviewed descriptor is denied before journaling',async()=>{
    const {prepared}=await prepare(),before=await ok({kind:'diagnostics'});
    assert.equal((await invoke({kind:'issue',prepared:{...prepared,envelope:{...prepared.envelope,reasonForNoticing:'changed'}}})).code,'LAB_WIRE_BINDING');
    const changed=structuredClone(prepared);changed.registration.selection.src='https://other.invalid/image.png';
    assert.equal((await invoke({kind:'issue',prepared:changed})).ok,false);assert.deepEqual(await ok({kind:'diagnostics'}),before);
  });
  await check('interruption after Blob commit recovers wire contract and original byte identity',async()=>{
    const {ticket}=await prepare();assert.equal((await invoke({kind:'commit',token:ticket.token,failpoint:'after-blob'})).code,'LAB_WIRE_INTERRUPTED');
    const before=await ok({kind:'status',id:ticket.id});assert.equal(before.hasBlob,true);await stopWorker();
    const after=await ok({kind:'status',id:ticket.id});assert.equal(after.state,'saved');assert.equal(after.byteHash,before.byteHash);assert.equal(after.requestId,before.requestId);
  });
  await check('journal-only interruption preserves text without reacquiring image bytes',async()=>{
    const {ticket}=await prepare(),before=await ok({kind:'diagnostics'});await invoke({kind:'commit',token:ticket.token,failpoint:'after-journal'});await stopWorker();
    const state=await ok({kind:'status',id:ticket.id});assert.equal(state.state,'unavailable');assert.equal(state.hasBlob,false);
    const after=await ok({kind:'diagnostics'});assert.equal(after.acquisitions,before.acquisitions);assert.equal(after.parents,before.parents+1);
  });
  await check('lost wire receipt keeps Blob and restart replays one mock parent/image',async()=>{
    const {ticket}=await prepare(),before=await ok({kind:'diagnostics'});await ok({kind:'control',flags:{drop:true}});
    await ok({kind:'commit',token:ticket.token});await ok({kind:'pump'});assert.equal((await ok({kind:'status',id:ticket.id})).hasBlob,true);
    await stopWorker();assert.equal((await ok({kind:'status',id:ticket.id})).state,'saved');
    const after=await ok({kind:'diagnostics'});assert.equal(after.parents,before.parents+1);assert.equal(after.images,before.images+1);
  });
  await check('forged registration digest cannot clear Blob, then matching replay succeeds',async()=>{
    const {ticket}=await prepare();await ok({kind:'control',flags:{corrupt:true}});await ok({kind:'commit',token:ticket.token});await ok({kind:'pump'});
    assert.equal((await ok({kind:'status',id:ticket.id})).hasBlob,true);await ok({kind:'pump'});assert.equal((await ok({kind:'status',id:ticket.id})).receiptVerified,true);
  });
  await check('atomic generation check fences a matching receipt arriving after local cancellation',async()=>{
    const {ticket}=await prepare(),before=await ok({kind:'diagnostics'});await ok({kind:'control',flags:{hold:true}});await ok({kind:'commit',token:ticket.token});
    await page.evaluate('window.pendingWirePump=window.wire.send({kind:"pump"});true');
    let held=false;for(let i=0;i<100;i++){if((await ok({kind:'diagnostics'})).images>before.images){held=true;break;}await pause(20);}assert.equal(held,true);
    await ok({kind:'cancel',id:ticket.id});await ok({kind:'release'});await page.evaluate('window.pendingWirePump');
    const state=await ok({kind:'status',id:ticket.id});assert.equal(state.state,'cancelled-local');assert.equal(state.generation,2);assert.equal(state.receiptVerified,false);
  });
  await check('whole browser restart retains wire journal and accepts only matching persisted receipt',async()=>{
    const {ticket}=await prepare();await invoke({kind:'commit',token:ticket.token,failpoint:'after-blob'});
    const before=await ok({kind:'status',id:ticket.id});await chrome.close();chrome=await startLabChrome(profile);
    assert.equal((await chrome.send('Extensions.loadUnpacked',{path:directory})).id,extensionId);page=await openPage();
    const after=await ok({kind:'status',id:ticket.id});assert.equal(after.state,'saved');assert.equal(after.byteHash,before.byteHash);assert.equal(after.receiptVerified,true);
  });
  const report={stage:'MV3_SYNTHETIC_WIRE_ONLY',recordedAt:new Date().toISOString(),browser:(await chrome.send('Browser.getVersion')).product,
    backend:'mock IndexedDB, server wire shape checked independently',gesture:'CDP-generated trusted browser clicks; not human or LinkedIn integration',
    image:'generated PNG; reserved HTTPS display intercepted by CDP, packaged mock acquisition',fixtureResponses,
    passed:results.filter(r=>r.passed).length,failed:results.filter(r=>!r.passed).length,
    realCaptures:0,appDatabaseAccess:false,providerCalls:0,realHostPermissions:[],installedUserExtensionChanged:false,tests:results};
  await writeFile(resolve('node_modules/.cache/flaneur/mv3-wire-results.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));if(report.failed)process.exitCode=1;
}catch(e){console.error(JSON.stringify({status:'failed',code:e.message}));process.exitCode=1;}
finally{
  await chrome?.close();const target=resolve(profile),base=resolve(tmpdir());
  if(dirname(target)===base&&target.startsWith(join(base,'flaneur-mv3-wire-lab-')))await rm(target,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
}
