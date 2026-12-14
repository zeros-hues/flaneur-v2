import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { fixtureConnection } from './fixture-connection';
import { saveCaptureV2 } from '../../lib/capture/v2-save';
import { postgresCaptureStore } from '../../lib/capture/v2-postgres';
import { receiptCaptureWindow } from '../../lib/capture/index-receipt-policy';
import { runCaptureCycle } from '../processing/capture-runtime';
import { currentReceiptBinding,readIndexReceiptTransaction } from '../../lib/processing/postgres-index-receipt';
import { semanticInput,semanticFingerprint,type CaptureProviders } from '../../lib/processing/capture-semantic';
import { receiptIndexFingerprint } from '../../lib/processing/receipt-index-input';
import { INDEX_RECEIPT_CONTRACT } from '../../lib/processing/index-receipt';

/** Real capture/scheduler/dispatcher/store integration with synthetic providers only. */
export async function validateReceiptWorker(sql:postgres.TransactionSql){
  let checks=0;
  await sql`set constraints all deferred`;
  const connection=fixtureConnection(sql),suffix=randomUUID();
  const host=`receipt-worker-${suffix}.example.test`,sourceUrl=`https://${host}/project`;
  const window=receiptCaptureWindow({CAPTURE_INDEX_RECEIPT_ENABLED:'true',CAPTURE_INDEX_RECEIPT_SOURCE_URL:sourceUrl,
    CAPTURE_INDEX_RECEIPT_FROM:'2099-01-01T01:00:00Z',CAPTURE_INDEX_RECEIPT_UNTIL:'2099-01-01T01:10:00Z'});
  assert.ok(window);checks++;
  const at=new Date('2099-01-01T01:01:00Z');
  const store=postgresCaptureStore(connection,()=>window);
  const body={version:2,requestId:randomUUID(),adapterId:'web',kind:'article',sourceUrl,
    html:'<article data-flaneur-source><h1>Fresh worker fixture</h1><p>Specific design interaction content.</p></article>',
    reasonForNoticing:'Synthetic worker acceptance',urn:null,extensionVersion:'receipt-fixture',clientCapturedAt:at.toISOString()};
  const captured=await saveCaptureV2(store,body,()=>at);
  const [marker]=await sql`select source_context->>'semanticIndexContract' as contract,source_context->>'semanticIndexEnrollment' as enrollment
    from public.encounter where id=${captured.encounterId}`;
  assert.equal(marker!.contract,INDEX_RECEIPT_CONTRACT);assert.equal(marker!.enrollment,window.id);checks+=2;
  const replay=await saveCaptureV2(store,body,()=>new Date(at.getTime()+1000));
  assert.equal(replay.snapshotId,captured.snapshotId);assert.equal(replay.replayed,true);checks+=2;
  let documentCalls=0,conceptCalls=0;
  const providers:CaptureProviders={async embed(texts,task){assert.equal(task,'RETRIEVAL_DOCUMENT');documentCalls+=texts.length;
    assert.ok(texts[0]!.includes('Synthetic worker acceptance'));return texts.map(()=>Array.from({length:768},(_,i)=>i===0?1:0));},
    async concepts(){conceptCalls++;return [];}};
  const env={CAPTURE_V2_ENABLED:'true',CAPTURE_V2_ACTIVATED_AT:'2099-01-01T01:00:00Z',CAPTURE_V2_ALLOWED_HOSTS:host};
  const options={maxJobs:10,maxRuntimeMs:300000,leaseDurationMs:300000};
  const cycle=await runCaptureCycle(connection,env,providers,{...options,maxJobs:1});
  assert.equal(cycle.snapshots,1);assert.equal(cycle.parse!.counts.succeeded,1);checks+=2;
  assert.equal(cycle.semantic!.attempted,1);assert.equal(cycle.semantic!.counts.succeeded,1);
  assert.equal(cycle.semantic!.counts.retry_or_failed,0);checks+=3;
  // The operator path must process only the exact opted-in request.
  const remaining=await runCaptureCycle(connection,env,providers,options,body.requestId);
  assert.equal(remaining.semantic!.counts.succeeded,1);checks++;
  assert.equal(documentCalls,1);assert.equal(conceptCalls,1);checks+=2;
  assert.deepEqual(await readIndexReceiptTransaction(sql,captured.snapshotId),{verified:true});checks++;
  const input=await semanticInput(sql,captured.snapshotId);assert.ok(input);checks++;
  const jobs=await sql`select kind,input_fingerprint from public.processing_job where snapshot_id=${captured.snapshotId}`;
  assert.equal(jobs.find(j=>j.kind==='index')!.input_fingerprint,receiptIndexFingerprint(input));checks++;
  assert.notEqual(jobs.find(j=>j.kind==='index')!.input_fingerprint,semanticFingerprint(input,'index'));checks++;
  assert.equal(jobs.find(j=>j.kind==='enrich')!.input_fingerprint,semanticFingerprint(input,'enrich'));checks++;
  const repeatCycle=await runCaptureCycle(connection,env,providers,options);
  assert.equal(repeatCycle.semantic!.attempted,0);assert.equal(documentCalls,1);assert.equal(conceptCalls,1);checks+=3;
  const repeatRequestId=randomUUID();
  const repeated=await saveCaptureV2(store,{...body,requestId:repeatRequestId},()=>new Date(at.getTime()+2000));
  const [second]=await sql`select source_context->>'semanticIndexContract' as contract from public.encounter where id=${repeated.encounterId}`;
  assert.equal(second!.contract,null);checks++;
  assert.equal(await currentReceiptBinding(sql,repeated.snapshotId),null);checks++;
  assert.equal((await readIndexReceiptTransaction(sql,captured.snapshotId)).verified,false);checks++;
  const [count]=await sql`select count(*)::int as n from public.processing_index_receipt where snapshot_id=${captured.snapshotId}`;
  assert.equal(count!.n,1);checks++;
  await assert.rejects(runCaptureCycle(connection,env,providers,options,repeatRequestId));checks++;
  await assert.rejects(runCaptureCycle(connection,env,providers,options,'not-a-uuid'));checks++;
  await sql`set constraints all immediate`;
  return checks;
}
