import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {api,mediaFixture} from './media-fixture.mjs';
const origin='https://app.invalid',principalId=randomUUID();
const passwordHash=`flaneur-scrypt-v1$${Buffer.alloc(16,1).toString('base64url')}$${Buffer.alloc(32,2).toString('base64url')}`;
async function fixture(permission='write',who=principalId){
  const f=mediaFixture(),sessions=new Map();let lookups=0,failing=false;
  const store={async create(record){sessions.set(record.tokenHash,record);return {expiresAt:'2026-11-10T00:00:00.000Z'};},
    async lookup(hash){lookups++;if(failing)throw Error('SYNTHETIC_PRIVATE_STORE_DETAIL');const row=sessions.get(hash);return row?{principalId:row.principalId,permission:row.permission}:null;},
    async revoke(hash){sessions.delete(hash);},async revokeAll(id){for(const [key,row] of sessions)if(row.principalId===id)sessions.delete(key);}};
  const runtime=api.ownerSessionRuntime({sessions:store,throttle:{consume:async()=>false}},
    {origin,ownerPrincipalId:principalId,passwordHash});
  const session=await api.issueSession({principalId:who,permission},store),cookie=`__Host-flaneur-session=${session.token}`;
  const h=api.createOwnerProtectedMedia({store:f.store,origins:['https://media.invalid'],owner:runtime,ownerOrigin:origin,
    captureSecretAuthorized:secret=>secret==='synthetic-capture',enabled:()=>true,ownerEnabled:()=>true});
  const request=(method='GET',headers={})=>new Request(origin+'/media',{method,headers:{cookie,...headers}});
  await api.registerMedia(f.store,f.input,['https://media.invalid']);await api.commitMedia(f.store,f.input.intentId,f.upload,f.bytes,f.decoded);
  return {...f,h,request,cookie,session,store,lookups:()=>lookups,fail:()=>{failing=true;}};
}
test('capture secret and legacy headers never authorize media owner reads or writes',async()=>{
  const f=await fixture();
  const headers={'x-capture-secret':'synthetic-capture',authorization:'Bearer synthetic-capture',origin};
  assert.equal((await f.h.original(new Request(origin,{headers}),f.input.intentId)).status,401);
  assert.equal((await f.h.erase(new Request(origin,{method:'DELETE',headers}),f.input.intentId)).status,401);
  assert.equal(f.lookups(),0);assert.equal(f.payloads().size,1);
});
test('real read-only session permits original download but cannot erase',async()=>{
  const f=await fixture('read');
  assert.equal((await f.h.original(f.request(),f.input.intentId)).status,200);
  assert.equal((await f.h.erase(f.request('DELETE',{origin}),f.input.intentId)).status,401);assert.equal(f.payloads().size,1);
});
test('configured owner identity is required even for a valid write session',async()=>{
  const f=await fixture('write',randomUUID());
  assert.equal((await f.h.original(f.request(),f.input.intentId)).status,401);
  assert.equal((await f.h.erase(f.request('DELETE',{origin}),f.input.intentId)).status,401);
});
test('owner erasure requires same-origin write request before session lookup',async()=>{
  const f=await fixture();
  for(const headers of [{},{origin:'https://other.invalid'},{origin,'sec-fetch-site':'cross-site'},{origin,'sec-fetch-site':'same-site'}])
    assert.equal((await f.h.erase(f.request('DELETE',headers),f.input.intentId)).status,403);
  assert.equal(f.lookups(),0);assert.equal(f.payloads().size,1);
  assert.equal((await f.h.erase(f.request('DELETE',{origin,'sec-fetch-site':'same-origin'}),f.input.intentId)).status,200);
  assert.equal(f.payloads().size,0);
});
test('revocation is checked on each owner request and store failures stay private',async()=>{
  const f=await fixture();assert.equal((await f.h.original(f.request(),f.input.intentId)).status,200);
  await api.revokeSession(f.session.token,f.store);
  assert.equal((await f.h.original(f.request(),f.input.intentId)).status,401);
  f.fail();const response=await f.h.original(f.request(),f.input.intentId);assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:'session_unavailable'});
});
test('capture operations accept only the existing capture-secret header contract',async()=>{
  const f=await fixture();
  assert.equal((await f.h.status(f.request(),f.input.intentId)).status,401);
  assert.equal((await f.h.status(f.request('GET',{authorization:'Bearer synthetic-capture'}),f.input.intentId)).status,401);
  assert.equal((await f.h.status(f.request('GET',{'x-capture-secret':'synthetic-capture'}),f.input.intentId)).status,200);
  assert.equal(f.lookups(),0);
});
test('guard-bound composition remains off by default without media storage or decoder access',async()=>{
  const f=await fixture();let transactions=0;
  const h=api.createOwnerProtectedMedia({store:{transaction(){transactions++;throw Error();}},origins:[],ownerOrigin:origin,
    owner:api.ownerSessionRuntime({sessions:f.store,throttle:{consume:async()=>false}},{origin,ownerPrincipalId:principalId,passwordHash}),
    captureSecretAuthorized:secret=>secret==='synthetic-capture'});
  assert.equal((await h.original(f.request(),f.input.intentId)).status,503);
  assert.equal((await h.status(f.request('GET',{'x-capture-secret':'synthetic-capture'}),f.input.intentId)).status,503);
  assert.equal(transactions,0);
});
