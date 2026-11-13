import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {stageDecoderPackage} from './package-decoder.mjs';
import {api,mediaFixture} from './media-fixture.mjs';
const temporary=await mkdtemp(join(tmpdir(),'flaneur-media-composition-'));
after(async()=>{const target=resolve(temporary),parent=resolve(tmpdir());
  if(dirname(target)===parent&&target.startsWith(join(parent,'flaneur-media-composition-')))await rm(target,{recursive:true,force:true,maxRetries:5});});
const staged=await stageDecoderPackage(join(temporary,'package'));
const config={root:pathToFileURL(staged.directory),manifestHash:staged.manifestHash};
const bytes=await sharp({create:{width:24,height:16,channels:3,background:'#446677'}}).png().toBuffer();
const upload=f=>new Request('https://app.invalid/media',{method:'PUT',headers:{'content-type':'image/png','x-media-upload':JSON.stringify(f.upload)},body:bytes});
const registration=f=>new Request('https://app.invalid/media',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f.input)});
const owner=(method='GET')=>new Request('https://app.invalid/media',{method});
const compose=(f,extra={})=>api.createMediaComposition({store:f.store,origins:['https://media.invalid'],
  captureAuthorized:()=>true,ownerReadAuthorized:async()=>null,ownerWriteAuthorized:async()=>null,
  enabled:()=>true,ownerEnabled:()=>true,decoderPackage:config,...extra});

test('composition defaults off without store access or decoder configuration',async()=>{
  const f=mediaFixture();let transactions=0;
  const h=compose(f,{enabled:undefined,ownerEnabled:undefined,decoderPackage:undefined,store:{transaction(){transactions++;throw Error('must not access storage');}}});
  for(const [name,request] of [['register',registration(f)],['upload',upload(f)],['status',owner()],['original',owner()],['erase',owner('DELETE')]])
    assert.equal((await h[name](request,f.input.intentId)).status,503);
  assert.equal(transactions,0);
});
test('capture authentication cannot authorize owner read or write',async()=>{
  const f=mediaFixture();let reads=0,writes=0,storage=0;
  const h=compose(f,{store:{transaction(){storage++;throw Error();}},
    ownerReadAuthorized:async()=>{reads++;return Response.json({error:'unauthorised'},{status:401});},
    ownerWriteAuthorized:async()=>{writes++;return Response.json({error:'unauthorised'},{status:401});}});
  assert.equal((await h.original(owner(),f.input.intentId)).status,401);
  assert.equal((await h.erase(owner('DELETE'),f.input.intentId)).status,401);
  assert.equal(reads,1);assert.equal(writes,1);assert.equal(storage,0);
});
test('auth, preflight and body limit failures occur before missing-package initialization',async()=>{
  const f=mediaFixture(),missing={root:pathToFileURL(join(temporary,'does-not-exist')),manifestHash:'0'.repeat(64)};
  const denied=compose(f,{decoderPackage:missing,captureAuthorized:()=>false});
  assert.equal((await denied.upload(upload(f),f.input.intentId)).status,401);
  const h=compose(f,{decoderPackage:missing});assert.equal((await h.upload(upload(f),f.input.intentId)).status,404);
  await api.registerMedia(f.store,f.input,['https://media.invalid']);
  const tooLarge=upload(f);tooLarge.headers.set('content-length','2000001');
  assert.equal((await h.upload(tooLarge,f.input.intentId)).status,413);assert.equal(f.payloads().size,0);
});
test('composed native upload returns real receipt and owner receives exact original before erasure',async()=>{
  const f=mediaFixture(),h=compose(f);assert.equal((await h.register(registration(f))).status,200);
  const saved=await h.upload(upload(f),f.input.intentId);assert.equal(saved.status,200);
  const output=await saved.json();assert.equal(output.state,'stored');assert.equal(output.receipt.byteHash,api.hashBytes(bytes));
  assert.equal(output.receipt.width,24);assert.equal(output.receipt.height,16);assert.match(output.receipt.validation,/static-image-v1\/sharp-0.35.4/);
  const original=await h.original(owner(),f.input.intentId);assert.equal(original.status,200);assert.deepEqual(Buffer.from(await original.arrayBuffer()),bytes);
  assert.equal((await h.erase(owner('DELETE'),f.input.intentId)).status,200);
  assert.equal((await h.original(owner(),f.input.intentId)).status,410);assert.equal(f.payloads().size,0);
});
test('decoder package initialization failure is private and a later repaired package can retry',async()=>{
  const f=mediaFixture(),h=compose(f);await h.register(registration(f));
  const file=join(staged.directory,'decoder-manifest.json'),original=await readFile(file);
  try{
    await writeFile(file,'synthetic invalid manifest');
    const failed=await h.upload(upload(f),f.input.intentId);assert.equal(failed.status,503);
    assert.deepEqual(await failed.json(),{error:'media_unavailable'});assert.equal(f.payloads().size,0);
  }finally{await writeFile(file,original);}
  assert.equal((await h.upload(upload(f),f.input.intentId)).status,200);
});
test('throwing gate fails closed; invalid origin configuration is rejected without side effects',async()=>{
  const f=mediaFixture(),h=compose(f,{enabled:()=>{throw Error('private config failure');},ownerEnabled:()=>{throw Error('private config failure');}});
  assert.equal((await h.original(owner(),f.input.intentId)).status,503);
  assert.equal((await h.register(registration(f))).status,503);assert.equal(f.rows().length,0);
  for(const origin of ['http://media.invalid','https://media.invalid/path','https://user:secret@media.invalid'])
    assert.throws(()=>compose(f,{origins:[origin]}));
});
test('capture kill gate leaves separately authorized owner history and erasure available',async()=>{
  const f=mediaFixture();let captures=true;
  const h=compose(f,{enabled:()=>captures});await h.register(registration(f));
  assert.equal((await h.upload(upload(f),f.input.intentId)).status,200);captures=false;
  assert.equal((await h.upload(upload(f),f.input.intentId)).status,503);
  assert.equal((await h.original(owner(),f.input.intentId)).status,200);
  assert.equal((await h.erase(owner('DELETE'),f.input.intentId)).status,200);
  assert.equal((await h.original(owner(),f.input.intentId)).status,410);
});
