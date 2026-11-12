import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const bundle=await build({stdin:{contents:`export * from './lib/media/capture-enrollment'; export * from './lib/capture/v2-save';
export * from './lib/capture/v2-postgres'; export * from './lib/capture/source-plan';`,resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
await mkdir('node_modules/.cache/flaneur',{recursive:true});
const file=resolve(`node_modules/.cache/flaneur/enrollment-test-${process.pid}.mjs`);await writeFile(file,bundle.outputFiles[0].contents);
const api=await import(pathToFileURL(file).href);
const from='2026-11-09T12:00:00.000Z',at='2026-11-09T12:05:00.000Z',until='2026-11-09T12:10:00.000Z';
const sourceUrl='https://www.linkedin.com/feed/update/urn:li:activity:1234567890/';
const config=()=>({enabled:true,id:randomUUID(),sourceUrl,from,until});
const body=()=>({version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl,
  html:'<div role="listitem" componentkey="update-card-focus-synthetic"><p>Generated source</p></div>',
  reasonForNoticing:null,urn:'urn:li:activity:1234567890',extensionVersion:'fixture',clientCapturedAt:at});
// Tagged-SQL transaction model for the actual adapter. Not PostgreSQL syntax,
// constraint, isolation or multi-connection certification.
function database(){
  let state={requests:new Map(),encounters:new Map()},tail=Promise.resolve(),clock=at,fail=false;
  const events=[];
  const connection={begin(_options,work){
    const pending=tail.then(async()=>{
      const next=structuredClone(state);let locked=false;
      const sql=async(strings,...values)=>{
        const query=strings.join('?').replace(/\s+/g,' ').trim();events.push(query);
        if(/pg_advisory_xact_lock\(1790703955,\s*1\)/.test(query)){locked=true;return [];}
        if(query.startsWith('set local')||query.includes('pg_advisory_xact_lock(hashtextextended'))return [];
        if(query.includes('from public.capture_request r join')){
          const r=next.requests.get(values[0]);return r?[r]:[];
        }
        if(query.includes('from public.source_identity i'))return [];
        if(query==='select clock_timestamp() as media_now'){assert.equal(locked,true);return [{media_now:new Date(clock)}];}
        if(query.includes("source_context#>>'{mediaEnrollment,id}'")){
          assert.equal(locked,true);return [{media_used:[...next.encounters.values()].some(row=>row.mediaEnrollment?.id===values[0])}];
        }
        if(query.startsWith('insert into public.encounter (')){next.encounters.set(values[0],values[4]);return [];}
        if(query.startsWith('insert into public.capture_request (')){
          if(fail){fail=false;throw Error('SYNTHETIC_TX_ABORT');}
          next.requests.set(values[0],{payload_hash:values[3],snapshot_id:values[4],encounter_id:values[5],state:'queued'});return [];
        }
        if(/^insert into public\.(artifact|source_identity|snapshot|encounter_object|observation|processing_head|processing_job)\b/.test(query))return [];
        throw Error('UNEXPECTED_SYNTHETIC_SQL');
      };
      sql.json=value=>structuredClone(value);
      const result=await work(sql);state=next;return result;
    });tail=pending.catch(()=>{});return pending;
  }};
  return {connection,events,rows:()=>[...state.encounters.values()],requests:()=>state.requests,
    clock:value=>{clock=value;},abort:()=>{fail=true;}};
}
const save=(db,input,window)=>api.saveCaptureV2(api.postgresCaptureStore(db.connection,undefined,window),input,()=>new Date(at));
const enrolled=db=>db.rows().filter(row=>row.mediaEnrollment);

test('media window defaults off and accepts only explicit bounded canonical post configuration',()=>{
  const c=config(),w=api.mediaCaptureWindow(c);assert.ok(w);assert.equal(Object.isFrozen(w),true);
  for(const raw of [undefined,{}, {...c,enabled:false},{...c,id:'a'.repeat(64)},{...c,extra:true},
    {...c,until:from},{...c,until:'2026-11-09T12:31:00.000Z'},{...c,from:'2026-02-31T12:00:00Z'}])assert.equal(api.mediaCaptureWindow(raw),null);
  for(const source of ['https://lnkd.in/p/example','https://www.linkedin.com/in/example/',sourceUrl+'?trk=example',
    sourceUrl+'#part',sourceUrl.replace('www.linkedin.com','linkedin.com'),sourceUrl.replace('https:','http:')])
    assert.equal(api.mediaCaptureWindow({...c,sourceUrl:source}),null);
});
test('window boundaries and normalized enrollment UUID are explicit',()=>{
  const c=config(),w=api.mediaCaptureWindow({...c,id:c.id.toUpperCase()});assert.equal(w.id,c.id);
  assert.equal(api.mediaWindowActive(w,new Date(from)),true);assert.equal(api.mediaWindowActive(w,new Date(until)),false);
  assert.equal(api.mediaWindowActive(w,new Date('invalid')),false);
});
test('default capture adapter adds no marker and preserves strict V2 hash/body contract',async()=>{
  const db=database(),input=body(),original=structuredClone(input);const ack=await save(db,input);
  assert.equal(ack.state,'saved');assert.equal(db.rows()[0].mediaEnrollment,undefined);assert.deepEqual(input,original);
  assert.equal(db.events.some(q=>q.includes('media_now')||q.includes('media_used')),false);
  await assert.rejects(save(db,{...body(),mediaEnrollment:{id:randomUUID()}}));
});
test('one fresh canonical save receives the marker; another intentional save remains ordinary',async()=>{
  const db=database(),c=config(),window=()=>api.mediaCaptureWindow(c);
  await save(db,body(),window);await save(db,{...body(),reasonForNoticing:'a second intentional Save'},window);
  assert.equal(db.rows().length,2);assert.equal(enrolled(db).length,1);
  assert.deepEqual(enrolled(db)[0].mediaEnrollment,{contract:'selected-image-preservation-v1',id:c.id});
  assert.equal(db.rows().every(row=>row.client_clock_unverified===true),true);
});
test('existing historical request replay never invokes enrollment or changes its Encounter',async()=>{
  const db=database(),input=body(),first=await save(db,input);let calls=0;
  const replay=await save(db,input,()=>{calls++;return api.mediaCaptureWindow(config());});
  assert.equal(replay.replayed,true);assert.equal(replay.encounterId,first.encounterId);assert.equal(calls,0);
  assert.equal(enrolled(db).length,0);assert.equal(db.rows().length,1);
});
test('enrolled replay keeps its marker and changed request payload remains a conflict',async()=>{
  const db=database(),input=body(),c=config(),window=()=>api.mediaCaptureWindow(c);
  const first=await save(db,input,window),second=await save(db,input,window);
  assert.equal(second.replayed,true);assert.equal(second.snapshotId,first.snapshotId);
  await assert.rejects(save(db,{...input,reasonForNoticing:'changed'},window),/CAPTURE_REQUEST_PAYLOAD_CONFLICT/);
  assert.equal(enrolled(db).length,1);assert.equal(db.rows().length,1);
});
test('failed new-save transaction rolls back enrollment so the retry can claim it',async()=>{
  const db=database(),input=body(),window=()=>api.mediaCaptureWindow(config());
  const fixed=window();db.abort();
  await assert.rejects(save(db,input,()=>fixed),/SYNTHETIC_TX_ABORT/);
  assert.equal(db.rows().length,0);assert.equal(db.requests().size,0);
  assert.equal((await save(db,input,()=>fixed)).state,'saved');assert.equal(enrolled(db).length,1);
});
test('serialized competing claims produce one marker and two durable text saves',async()=>{
  const db=database(),w=api.mediaCaptureWindow(config());
  const results=await Promise.all([save(db,body(),()=>w),save(db,body(),()=>({...w,id:w.id.toUpperCase()}))]);
  assert.equal(results.every(row=>row.state==='saved'),true);assert.equal(enrolled(db).length,1);assert.equal(db.rows().length,2);
});
test('database-clock expiry, malformed config and callback failure preserve ordinary text Save',async()=>{
  for(const mode of ['expired-clock','malformed','throw']){
    const db=database(),w=api.mediaCaptureWindow(config());if(mode==='expired-clock')db.clock(until);
    const callback=()=>{if(mode==='throw')throw Error('PRIVATE_CONFIG_DETAIL');return mode==='malformed'?{...w,until:NaN}:w;};
    assert.equal((await save(db,body(),callback)).state,'saved');assert.equal(enrolled(db).length,0);
    assert.equal(db.events.some(q=>q.includes('media_used')),false);
  }
});
test('mismatched source, stale client clock and contradictory post identity remain unenrolled',async()=>{
  const c=config();
  for(const input of [{...body(),sourceUrl:sourceUrl.replace('1234567890','1234567891'),urn:'urn:li:activity:1234567891'},
    {...body(),clientCapturedAt:'2026-11-09T11:59:59.000Z'}, {...body(),urn:'urn:li:activity:999'}]){
    const db=database();assert.equal((await save(db,input,()=>api.mediaCaptureWindow(c))).state,'saved');assert.equal(enrolled(db).length,0);
  }
});
