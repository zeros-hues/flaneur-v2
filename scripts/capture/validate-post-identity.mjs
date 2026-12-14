import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import postgres from 'postgres';
import {databaseUrl,safeFailure} from '../phase0/environment.mjs';

// Explicit rollback-only integration check. No providers, backfill or migrations.
let connection;
try {
 const bundled=await build({stdin:{contents:`export {saveCaptureV2} from './lib/capture/v2-save';export {postgresCaptureStore} from './lib/capture/v2-postgres';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
 const api=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
 connection=postgres(databaseUrl('DIRECT_URL'),{max:1,connect_timeout:15,onnotice:()=>{}});
 const requests=[],snapshotIds=[];let checks=0;
 const check=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
 const token=randomUUID().replaceAll('-','');
 // Isolated numeric ID and link witness avoid colliding with any real post.
 const number=(8000000000000000000n+BigInt('0x'+token.slice(0,12))).toString();
 const sourceUrl=`https://www.linkedin.com/posts/rollback_fixture-ugcPost-${number}-AbCd/`;
 const body={version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl,
  html:`<div role="listitem" componentkey="update-card-focusfixture"><p>Rollback-only test source.</p><a href="${sourceUrl}">Permalink</a></div>`,
  reasonForNoticing:'Rollback fixture first reason',urn:null,extensionVersion:'rollback-test',clientCapturedAt:new Date().toISOString()};
 try {
  await connection.begin(async sql=>{
   await sql`set local statement_timeout='15s'`;
   const store=api.postgresCaptureStore({begin:(_options,work)=>sql.savepoint(work)});
   const first=await api.saveCaptureV2(store,body);requests.push(body.requestId);snapshotIds.push(first.snapshotId);
   const secondBody={...body,requestId:randomUUID(),sourceUrl:sourceUrl+'?utm_source=share&rcm=fixture',reasonForNoticing:'Rollback fixture second reason'};
   const second=await api.saveCaptureV2(store,secondBody);requests.push(secondBody.requestId);snapshotIds.push(second.snapshotId);
   check(first.snapshotId===second.snapshotId,false);check(first.encounterId===second.encounterId,false);
   const rows=await sql`select s.id,s.artifact_id,e.id as encounter_id,e.source_context,o.body_text from public.snapshot s join public.encounter e on e.snapshot_id=s.id join public.observation o on o.subject_id=e.id and o.semantic_role='reason_for_noticing' where s.id=any(${snapshotIds}::uuid[]) order by o.body_text`;
   check(rows.length,2);check(new Set(rows.map(r=>r.artifact_id)).size,1);check(rows[0].artifact_id!==null,true);
   check(new Set(rows.map(r=>r.encounter_id)).size,2);check(new Set(rows.map(r=>r.body_text)).size,2);
   check(rows.map(r=>r.source_context.source_resolution.state).sort(),['created','matched']);
   const [identity]=await sql`select count(*)::int as count from public.source_identity where object_id=${rows[0].artifact_id}`;check(identity.count,1);
   const replay=await api.saveCaptureV2(store,secondBody);check(replay.replayed,true);check(replay.snapshotId,second.snapshotId);
   const [jobs]=await sql`select count(*)::int as count from public.processing_job where snapshot_id=any(${snapshotIds}::uuid[])`;check(jobs.count,2);
   const unresolvedBody={...body,requestId:randomUUID(),sourceUrl:'https://www.linkedin.com/feed/',html:'<div role="listitem" componentkey="update-card-focusfixture">No stable identity</div>'};
   const unresolved=await api.saveCaptureV2(store,unresolvedBody);requests.push(unresolvedBody.requestId);snapshotIds.push(unresolved.snapshotId);
   const [unresolvedRow]=await sql`select s.artifact_id,e.source_context from public.snapshot s join public.encounter e on e.snapshot_id=s.id where s.id=${unresolved.snapshotId}`;
   check(unresolvedRow.artifact_id,null);check(unresolvedRow.source_context.source_resolution.state,'unresolved');
   check(unresolvedRow.source_context.source_resolution.reason,'stable_source_unavailable');
   const [notes]=await sql`select count(*)::int as count from public.observation where subject_id=${unresolved.encounterId}`;check(notes.count,1);
   const outerUrn=`urn:li:activity:${BigInt(number)+1n}`,innerUrn=`urn:li:activity:${BigInt(number)+2n}`;
   const outerUrl=`https://www.linkedin.com/feed/update/${outerUrn}/`;
   const cardToken='RollbackSelectedCardABCDEFGHIJKLMNOPQ';
   const repostBody={...body,requestId:randomUUID(),urn:outerUrn,sourceUrl:outerUrl,
    html:`<div role="listitem" componentkey="update-card-focus${cardToken}FeedType_FEED_DETAIL"><a href="https://www.linkedin.com/feed/update/${innerUrn}/">Quoted post</a><div componentkey="${cardToken}"><a aria-label="Send" href="${outerUrl}">Send</a></div></div>`,
    reasonForNoticing:'Rollback repost first note'};
   const repost=await api.saveCaptureV2(store,repostBody);requests.push(repostBody.requestId);snapshotIds.push(repost.snapshotId);
   const repostAgainBody={...repostBody,requestId:randomUUID(),sourceUrl:outerUrl+'?utm_source=share',reasonForNoticing:'Rollback repost second note'};
   const repostAgain=await api.saveCaptureV2(store,repostAgainBody);requests.push(repostAgainBody.requestId);snapshotIds.push(repostAgain.snapshotId);
   const repostRows=await sql`select s.id,s.artifact_id,e.source_context,o.body_text from public.snapshot s join public.encounter e on e.snapshot_id=s.id join public.observation o on o.subject_id=e.id and o.semantic_role='reason_for_noticing' where s.id=any(${[repost.snapshotId,repostAgain.snapshotId]}::uuid[])`;
   check(repostRows.length,2);check(new Set(repostRows.map(r=>r.artifact_id)).size,1);check(repostRows[0].artifact_id!==null,true);
   check(repostRows[0].artifact_id===rows[0].artifact_id,false);check(repost.snapshotId===repostAgain.snapshotId,false);check(repost.encounterId===repostAgain.encounterId,false);
   check(new Set(repostRows.map(r=>r.body_text)).size,2);
   for(const row of repostRows){
    const proof=row.source_context.source_resolution.post_identity;
    check(proof.version,'linkedin-card-scope-v1');check(proof.selectedUrn,outerUrn);check(proof.selectionBasis,'owned_share_permalink');
    check(new Set(proof.witnessUrns),new Set([outerUrn,innerUrn]));
   }
   const [repostIdentity]=await sql`select count(*)::int as count from public.source_identity where object_id=${repostRows[0].artifact_id}`;check(repostIdentity.count,1);
   const conflictBody={...repostBody,requestId:randomUUID(),html:repostBody.html.replace('</a></div>','</a><a aria-label="Send" href="https://www.linkedin.com/feed/update/'+innerUrn+'/">Conflicting control</a></div>')};
   const conflict=await api.saveCaptureV2(store,conflictBody);requests.push(conflictBody.requestId);snapshotIds.push(conflict.snapshotId);
   const [conflictRow]=await sql`select s.artifact_id,e.source_context from public.snapshot s join public.encounter e on e.snapshot_id=s.id where s.id=${conflict.snapshotId}`;
   check(conflictRow.artifact_id,null);check(conflictRow.source_context.source_resolution.state,'unresolved');check(conflictRow.source_context.source_resolution.reason,'conflicting_post_identifiers');
   throw Object.assign(new Error('Rollback validation complete'),{code:'IDENTITY_VALIDATION_ROLLBACK'});
  });
 }catch(error){if(error.code!=='IDENTITY_VALIDATION_ROLLBACK')throw error;}
 const [remaining]=await connection`select count(*)::int as count from public.capture_request where id=any(${requests}::uuid[])`;check(remaining.count,0);
 const [snapshots]=await connection`select count(*)::int as count from public.snapshot where id=any(${snapshotIds}::uuid[])`;check(snapshots.count,0);
 console.log(JSON.stringify({status:'passed',checks,rolled_back:true,providers_enabled:false,historical_rewrite:false}));
}catch(error){safeFailure(error);process.exitCode=1;}finally{if(connection)await connection.end({timeout:2});}
