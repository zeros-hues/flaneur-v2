import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {build} from 'esbuild';
import postgres from 'postgres';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

// New-save integration only: isolated future-window fixtures, mock providers,
// real processing/reader SQL, unconditional rollback. No historical processing.
let connection;
try {
 const built=await build({stdin:{contents:`export {saveCaptureV2} from './lib/capture/v2-save';export {postgresCaptureStore} from './lib/capture/v2-postgres';export {fixtureConnection} from './scripts/database/fixture-connection';export {runCaptureCycle} from './scripts/processing/capture-runtime';export {readRetrievalTransaction} from './lib/retrieval/postgres-reader';export {POST_NORMALIZER_VERSION} from './lib/processing/parse-input';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
 const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
 connection=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
 let checks=0,legacyEvidenceCount=0;
 const eq=(a,b)=>{assert.deepEqual(a,b);checks++;};
 const requests=[],snapshots=[];
 const capturedEvidence=output=>output.candidates.flatMap(c=>c.evidence).filter(e=>e.id.startsWith('captured-source:')).map(e=>({id:e.id,text:e.text,provenance:e.provenance}));
 try{await connection.begin(async sql=>{
  await sql`set local statement_timeout='20s'`;await sql`set local lock_timeout='5s'`;
  const target=api.fixtureConnection(sql),store=api.postgresCaptureStore(target);
  const request=()=>({mode:'recall',terms:[],constraints:[],objectKinds:['artifact']});
  const before=capturedEvidence((await api.readRetrievalTransaction(sql,request())).output);legacyEvidenceCount=before.length;
  const id=(8000000000000000000n+BigInt('0x'+randomUUID().replaceAll('-','').slice(0,12))).toString();
  const html='<div role="listitem" componentkey="update-card-focusfixture"><p>Handcrafted interaction.</p><div><div data-vjs-player="true"><div>Video Player is loading.</div><div>Stream Type LIVE</div><div translate="yes" aria-live="off" aria-atomic="true">Meaningful spoken caption.</div></div><div role="button" aria-label="Video player controls"><p>0:00</p><div role="status">Muted</div></div></div><figcaption>Meaningful source caption.</figcaption></div>';
  const body={version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl:`https://www.linkedin.com/feed/update/urn:li:activity:${id}/`,html,reasonForNoticing:'Rollback reason one',urn:null,extensionVersion:'rollback-test',clientCapturedAt:'2099-01-01T00:00:01Z'};
  const first=await api.saveCaptureV2(store,body,()=>new Date('2099-01-01T00:00:01Z'));requests.push(body.requestId);snapshots.push(first.snapshotId);
  const secondBody={...body,requestId:randomUUID(),reasonForNoticing:'Rollback reason two'};
  const second=await api.saveCaptureV2(store,secondBody,()=>new Date('2099-01-01T00:00:02Z'));requests.push(secondBody.requestId);snapshots.push(second.snapshotId);
  const seen=[];
  const vector=()=>Array.from({length:768},(_,i)=>i===0?1:0);
  const providers={async embed(texts){for(const text of texts)seen.push({kind:'embedding',text});return texts.map(vector);},async concepts(text){seen.push({kind:'concepts',text});return [];}};
  const policy={CAPTURE_V2_ENABLED:'true',CAPTURE_V2_ACTIVATED_AT:'2099-01-01T00:00:00Z',CAPTURE_V2_ALLOWED_HOSTS:'www.linkedin.com'};
  const cycle=await api.runCaptureCycle(target,policy,providers,{maxJobs:10,maxRuntimeMs:30000,leaseDurationMs:300000});
  eq(cycle.snapshots,2);eq(cycle.parse.counts.succeeded,2);eq(cycle.semantic.counts.succeeded,2);
  const rows=await sql`select s.id,s.content_gzip,s.parser_version,s.artifact_id,r.normalizer_version,r.text from public.snapshot s join public.snapshot_representation r on r.snapshot_id=s.id where s.id=any(${snapshots}::uuid[])`;
  eq(rows.length,2);eq(new Set(rows.map(r=>r.artifact_id)).size,1);
  for(const row of rows){eq(gunzipSync(row.content_gzip).toString('utf8'),html);eq(row.parser_version,api.POST_NORMALIZER_VERSION);eq(row.normalizer_version,api.POST_NORMALIZER_VERSION+':social_post');eq(row.text.includes('Video Player is loading.'),false);eq(row.text.includes('Stream Type LIVE'),false);eq(row.text.includes('Muted'),false);eq(row.text.includes('Meaningful spoken caption.'),true);eq(row.text.includes('Meaningful source caption.'),true);}
  eq(seen.length,2);for(const input of seen){eq(input.text.includes('Video Player is loading.'),false);eq(input.text.includes('Stream Type LIVE'),false);eq(input.text.includes('Meaningful spoken caption.'),true);}
  eq(seen.find(s=>s.kind==='embedding').text.includes('Rollback reason two'),true);eq(seen.find(s=>s.kind==='concepts').text.includes('Rollback reason two'),false);
  const after=capturedEvidence((await api.readRetrievalTransaction(sql,request())).output);
  const afterMap=new Map(after.map(e=>[e.id,e]));for(const old of before)eq(afterMap.get(old.id),old);
  const sourceEvidence=after.filter(e=>e.provenance?.snapshotId===second.snapshotId);eq(sourceEvidence.length,1);eq(sourceEvidence[0].text,rows[0].text);
  const replay=await api.saveCaptureV2(store,secondBody);eq(replay.replayed,true);
  const again=await api.runCaptureCycle(target,policy,providers,{maxJobs:10,maxRuntimeMs:30000,leaseDurationMs:300000});eq(again.parse.attempted,0);eq(again.semantic.attempted,0);eq(seen.length,2);
  const [jobs]=await sql`select count(*)::int as count from public.processing_job where snapshot_id=any(${snapshots}::uuid[])`;eq(jobs.count,4);
  throw Object.assign(new Error('Rollback validation complete'),{code:'PLAYER_VALIDATION_ROLLBACK'});
 });}catch(error){if(error.code!=='PLAYER_VALIDATION_ROLLBACK')throw error;}
 const [remaining]=await connection`select count(*)::int as count from public.capture_request where id=any(${requests}::uuid[])`;eq(remaining.count,0);
 const [remainingSnapshots]=await connection`select count(*)::int as count from public.snapshot where id=any(${snapshots}::uuid[])`;eq(remainingSnapshots.count,0);
 console.log(JSON.stringify({status:'passed',checks,legacyEvidenceCount,rolled_back:true,external_providers:false,historical_processing:false}));
}catch(error){safeFailure(error);process.exitCode=1;}finally{if(connection)await connection.end({timeout:2});}
