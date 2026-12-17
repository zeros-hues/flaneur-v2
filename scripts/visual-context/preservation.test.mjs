import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { api,mediaFixture,completeSource } from './media-fixture.mjs';
const register = f => api.registerMedia(f.store,f.input,['https://media.invalid']);
const commit = f => api.commitMedia(f.store,f.input.intentId,f.upload,f.bytes,f.decoded);
const configured = (f, extra={}) => api.mediaHandlers({store:f.store,origins:['https://media.invalid'],captureAuthorized:()=>true,
  ownerAuthorized:async()=>null,decode:async()=>f.decoded,enabled:()=>true,...extra});

test('strict registration rejects unknown keys, non-HTTPS and unsupported descriptors',async()=>{
  for(const change of [{snapshotId:randomUUID()},{selection:{version:1,path:[1],src:'http://media.invalid/a',resolvedUrl:'http://media.invalid/a'}},
    {selection:{...mediaFixture().input.selection,path:[-1]}}]){
    const f=mediaFixture();await assert.rejects(api.registerMedia(f.store,{...f.input,...change},['https://media.invalid']));assert.equal(f.rows().length,0);
  }
});
test('server parent hash differs from A0 JSON hash; source is checked after decompression',async()=>{
  const f=mediaFixture();await assert.rejects(api.registerMedia(f.store,{...f.input,parentPayloadHash:api.hashBytes(JSON.stringify(f.input))},['https://media.invalid']));
  f.parent.contentGzip=gzipSync('changed');await assert.rejects(register(f),/media_source_invalid/);assert.equal(f.rows().length,0);
});
test('wrong cleaned locator, linked avatar, srcset and nested post roots fail closed',async()=>{
  const f=mediaFixture();await assert.rejects(api.registerMedia(f.store,{...f.input,selection:{...f.input.selection,path:[0]}},['https://media.invalid']));
  for(const child of [`<a><img src="${f.src}"></a>`,`<img src="${f.src}" srcset="anything">`,
    `<div role="listitem" componentkey="update-card-focus-neighbor"><img src="${f.src}"></div>`]){
    const g=mediaFixture(),html=`<div role="listitem" componentkey="update-card-focus-main">${child}</div>`;
    g.parent.contentHash=api.hashBytes(html);g.parent.contentGzip=gzipSync(html);g.input.snapshotContentHash=g.parent.contentHash;
    g.input.selection={version:1,path:child.startsWith('<a>')?[0,0]:[0],src:f.src,resolvedUrl:f.src};await assert.rejects(register(g));
  }
});
test('origin review, enrollment, parent eligibility and registration window are enforced',async()=>{
  const f=mediaFixture();await assert.rejects(api.registerMedia(f.store,f.input,[]),/media_origin_not_reviewed/);
  f.parent.enrolled=false;await assert.rejects(register(f),/media_parent_unavailable/);f.parent.enrolled=true;
  f.clock('2026-11-09T00:30:01Z');await assert.rejects(register(f),/media_registration_expired/);
});
test('concurrent register/upload retries bind one intent and one receipt; changed bytes conflict',async()=>{
  const f=mediaFixture();const [a,b]=await Promise.all([register(f),register(f)]);assert.equal(a.registrationHash,b.registrationHash);
  await assert.rejects(api.registerMedia(f.store,{...f.input,intentId:randomUUID()},['https://media.invalid']));
  const receipts=await Promise.all([commit(f),commit(f)]);assert.deepEqual(receipts[0],receipts[1]);assert.equal(f.rows().length,1);
  const bytes=Buffer.from('different');await assert.rejects(api.commitMedia(f.store,f.input.intentId,f.upload,bytes,{...f.decoded,byteHash:api.hashBytes(bytes),byteLength:bytes.length}),/media_bytes_conflict/);
});
test('timestamp normalization makes replay and SQL textual timestamp export stable',async()=>{
  const f=mediaFixture();f.input.selectedAt='2026-11-09T00:00:00Z';await register(f);await commit(f);
  assert.equal((await api.buildMemoryExport(completeSource(f).source)).version,5);
});
test('withdraw/erase fence late commits; parent archival and expiry are rechecked',async()=>{
  const f=mediaFixture();await register(f);await api.preflightMedia(f.store,f.input.intentId,f.upload);
  await api.retireMedia(f.store,f.input.intentId,'withdraw');await assert.rejects(commit(f),/media_stale_generation/);
  await api.retireMedia(f.store,f.input.intentId,'erase');await assert.rejects(register(f),/media_gone/);
  const g=mediaFixture();await register(g);g.parent.active=false;await assert.rejects(commit(g),/media_parent_unavailable/);
  g.parent.active=true;g.clock('2026-11-10T00:00:01Z');await assert.rejects(commit(g),/media_upload_expired/);
});
test('budget includes withdrawn bytes, invalid decoder digest fails and commit failure rolls back',async()=>{
  const f=mediaFixture();await register(f);f.capacity({images:10,bytes:10});await assert.rejects(commit(f),/media_trial_capacity/);
  f.capacity({images:0,bytes:0});await assert.rejects(api.commitMedia(f.store,f.input.intentId,f.upload,f.bytes,{...f.decoded,byteHash:'b'.repeat(64)}),/media_bytes_mismatch/);
  f.fault();await assert.rejects(commit(f));assert.equal(f.rows()[0].state,'registered');assert.equal(f.payloads().size,0);
});
test('handlers default disabled and authenticate before touching storage/decoder',async()=>{
  const f=mediaFixture();let calls=0;
  const h=configured(f,{enabled:undefined,store:{transaction(){calls++;throw Error();}},decode(){calls++;throw Error();}});
  assert.equal((await h.register(new Request('https://app.invalid',{method:'POST'}))).status,503);assert.equal(calls,0);
  const denied=configured(f,{captureAuthorized:()=>false});assert.equal((await denied.upload(new Request('https://app.invalid',{method:'PUT'}),f.input.intentId)).status,401);
});
test('capture credential cannot authorize owner lifecycle and status excludes private selection',async()=>{
  const f=mediaFixture();await register(f);const h=configured(f,{ownerAuthorized:async()=>Response.json({error:'denied'},{status:401})});
  assert.equal((await h.erase(new Request('https://app.invalid',{method:'DELETE'}),f.input.intentId)).status,401);
  const status=JSON.stringify(await (await h.status(new Request('https://app.invalid'),f.input.intentId)).json());
  assert.ok(!status.includes('synthetic-token')&&!status.includes('selection"'));
});
test('upload reader rejects undeclared streamed excess before decoder; no receipt',async()=>{
  const f=mediaFixture();await register(f);let calls=0;const h=configured(f,{decode:async()=>{calls++;return f.decoded;}});
  const request=new Request('https://app.invalid',{method:'PUT',headers:{'content-type':'image/png','x-media-upload':JSON.stringify(f.upload)},body:Buffer.alloc(2_000_001)});
  assert.equal((await h.upload(request,f.input.intentId)).status,413);assert.equal(calls,0);assert.equal(f.rows()[0].receipt,null);
});
test('complete v5 export contains original bytes and all earlier catalogs; withdrawn remains recoverable',async()=>{
  const f=mediaFixture();await register(f);await commit(f);await api.retireMedia(f.store,f.input.intentId,'withdraw');
  const {source}=completeSource(f),doc=await api.buildMemoryExport(source);assert.equal(doc.version,5);assert.equal(doc.tables.length,46);
  assert.equal(doc.tables.find(t=>t.name==='snapshot_media_payload').rows[0][1],'\\x'+f.bytes.toString('hex'));
  await api.retireMedia(f.store,f.input.intentId,'erase');const erased=await api.buildMemoryExport(completeSource(f).source);
  assert.equal(erased.tables.find(t=>t.name==='snapshot_media_payload').rows.length,0);
});
test('v5 export rejects missing/corrupt bytes, altered receipt/selection and partial catalogs',async()=>{
  const f=mediaFixture();await register(f);await commit(f);
  for(const change of [r=>r.snapshot_media_payload.splice(0),r=>{r.snapshot_media_payload[0].bytes='\\x00';},
    r=>{const receipt=JSON.parse(r.snapshot_media_receipt[0].body);receipt.width++;r.snapshot_media_receipt[0].body=JSON.stringify(receipt);},
    r=>{r.snapshot_media_state[0].selection=JSON.stringify({...f.input.selection,path:[0]});}]){
    const {source,records}=completeSource(f);change(records);await assert.rejects(api.buildMemoryExport(source));
  }
  const {source,tables}=completeSource(f);tables.splice(tables.findIndex(t=>t.name==='snapshot_media_payload'),1);
  await assert.rejects(api.buildMemoryExport(source),/EXPORT_SCHEMA_UNREVIEWED/);
});
test('local complete export publishes exact bounded document, never overwrites and removes partials on failure',async()=>{
  const f=mediaFixture();await register(f);await commit(f);const dir=await mkdtemp(join(tmpdir(),'flaneur-media-export-'));
  const path=join(dir,'memory.json');await api.writeLocalMemoryExport(completeSource(f).source,path);
  assert.equal(JSON.parse(await readFile(path,'utf8')).version,5);
  await writeFile(path,'keep');await assert.rejects(api.writeLocalMemoryExport(completeSource(f).source,path));assert.equal(await readFile(path,'utf8'),'keep');
  await assert.rejects(api.writeLocalMemoryExport(completeSource(f).source,join(dir,'small.json'),10));
  assert.deepEqual(await readdir(dir),['memory.json']);
});
test('export tool defaults to prepared; unsafe output names fail before credentials/database access',()=>{
  for(const [args,code] of [[[],0],[['--read-only','--name','../unsafe.json'],1]]){
    const r=spawnSync(process.execPath,['scripts/database/export-memory.mjs',...args],{encoding:'utf8'});assert.equal(r.status,code);
    if(code===0)assert.equal(JSON.parse(r.stdout).databaseAccess,false);
  }
});
test('SQL validation defaults to prepared and 0019_snapshot_media is the sole promoted media migration entry',async()=>{
  const r=spawnSync(process.execPath,['scripts/database/validate-media.mjs'],{encoding:'utf8'});
  assert.equal(r.status,0);assert.equal(JSON.parse(r.stdout).databaseAccess,false);
  const journal=JSON.parse(await readFile('db/migrations/meta/_journal.json','utf8'));
  assert.equal(journal.entries.length,20);
  const mediaEntries=journal.entries.filter(e=>/media/.test(e.tag));
  assert.deepEqual(mediaEntries.map(e=>e.tag),['0019_snapshot_media']);
});
