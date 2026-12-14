import test from 'node:test';
import assert from 'node:assert/strict';
import {api,mediaFixture} from './media-fixture.mjs';
const register=f=>api.registerMedia(f.store,f.input,['https://media.invalid']);
const commit=f=>api.commitMedia(f.store,f.input.intentId,f.upload,f.bytes,f.decoded);
const download=(f,extra={})=>api.mediaOriginalDownload({store:f.store,authorize:async()=>null,enabled:()=>true,...extra});
test('owner original download is disabled by default and checks authorization before storage',async()=>{
  const f=mediaFixture();let reads=0;const store={transaction(){reads++;throw Error();}};
  const disabled=download(f,{store,enabled:undefined});assert.equal((await disabled(new Request('https://app.invalid'),f.input.intentId)).status,503);
  const denied=download(f,{store,authorize:async()=>Response.json({error:'unauthorised'},{status:401})});
  assert.equal((await denied(new Request('https://app.invalid',{headers:{'x-capture-secret':'synthetic-capture'}}),f.input.intentId)).status,401);assert.equal(reads,0);
});
test('owner download returns exact digest-verified original, attachment and private no-store headers',async()=>{
  const f=mediaFixture();await register(f);await commit(f);
  const response=await download(f)(new Request('https://app.invalid'),f.input.intentId);
  assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),f.bytes);
  assert.equal(response.headers.get('content-type'),'image/png');assert.equal(response.headers.get('content-length'),String(f.bytes.length));
  assert.match(response.headers.get('content-disposition'),/attachment; filename="flaneur-image-.*[.]png"/);
  assert.match(response.headers.get('cache-control'),/private, no-store/);assert.equal(response.headers.get('x-content-type-options'),'nosniff');
});
test('withdrawn/archived history remains owner-readable; erased originals are gone',async()=>{
  const f=mediaFixture();await register(f);await commit(f);await api.retireMedia(f.store,f.input.intentId,'withdraw');f.parent.active=false;
  assert.equal((await download(f)(new Request('https://app.invalid'),f.input.intentId)).status,200);
  await api.retireMedia(f.store,f.input.intentId,'erase');assert.equal((await download(f)(new Request('https://app.invalid'),f.input.intentId)).status,410);
});
test('uncommitted, missing and malformed IDs never return an original',async()=>{
  const f=mediaFixture();await register(f);const h=download(f);
  assert.equal((await h(new Request('https://app.invalid'),f.input.intentId)).status,404);
  assert.equal((await h(new Request('https://app.invalid'),'bad')).status,400);
  assert.equal((await h(new Request('https://app.invalid',{method:'POST'}),f.input.intentId)).status,405);
});
test('missing/corrupt bytes and changed receipt binding fail closed without source data in errors',async()=>{
  const f=mediaFixture();await register(f);await commit(f);
  for(const change of [()=>f.payloads().set(f.input.intentId,Buffer.from('corrupt')),()=>f.payloads().delete(f.input.intentId)]){
    change();const response=await download(f)(new Request('https://app.invalid'),f.input.intentId);assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:'media_unavailable'});
  }
  f.payloads().set(f.input.intentId,Buffer.from(f.bytes));f.rows()[0].receipt.selectionHash='b'.repeat(64);
  assert.equal((await download(f)(new Request('https://app.invalid'),f.input.intentId)).status,503);
});
