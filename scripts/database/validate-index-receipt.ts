import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { fixtureConnection } from './fixture-connection';
import { saveCaptureV2 } from '../../lib/capture/v2-save';
import { postgresCaptureStore } from '../../lib/capture/v2-postgres';
import { postgresJobs } from '../../lib/processing/postgres-jobs';
import { extractionProcessor } from '../../lib/processing/extraction';
import { readExtractionTransaction } from '../../lib/processing/postgres-extraction';
import { applyExtraction } from '../../lib/processing/apply-extraction';
import { workOne } from '../../lib/processing/worker';
import { enqueueInTransaction } from '../../lib/processing/enqueue';
import { INDEX_RECEIPT_CONTRACT, commitIndexReceipt, storedVectorDigest, type IndexReceiptStore } from '../../lib/processing/index-receipt';
import { currentReceiptBinding, postgresIndexReceiptStore, readIndexReceiptTransaction } from '../../lib/processing/postgres-index-receipt';
import { exportCatalog, exportRows } from '../../lib/export/postgres-v2';
import { validateReceiptWorker } from './validate-receipt-worker';

/** Called only inside the explicitly authorized rollback-only runner. No providers. */
export async function validateIndexReceipt(sql: postgres.TransactionSql, stage: (value:string)=>void = ()=>{}) {
  let checks=0;
  const target=fixtureConnection(sql),id=randomUUID();
  const at=new Date('2099-01-01T00:00:00Z');
  stage('fixture_capture');
  const capture=await saveCaptureV2(postgresCaptureStore(target),{
    version:2,requestId:id,adapterId:'web',kind:'article',sourceUrl:`https://receipt-fixture.example.test/${id}`,
    html:'<article data-flaneur-source><h1>Receipt fixture</h1><p>One synthetic content body for testing.</p></article>',
    reasonForNoticing:'Synthetic receipt validation',urn:null,extensionVersion:'receipt-fixture',clientCapturedAt:at.toISOString(),
  },()=>at);
  stage('fixture_parse');
  const parse=postgresJobs(target,applyExtraction,['parse'],[capture.snapshotId]);
  const outcome=await workOne(parse,extractionProcessor(snapshotId=>readExtractionTransaction(sql,snapshotId)),Date.now,300000);
  assert.equal(outcome,'succeeded');checks++;
  assert.equal(await currentReceiptBinding(sql,capture.snapshotId),null);checks++;
  // Synthetic fixture opt-in only; production capture writer has no opt-in yet.
  await sql`update public.encounter set source_context=coalesce(source_context,'{}'::jsonb)||
    ${sql.json({semanticIndexContract:INDEX_RECEIPT_CONTRACT})} where id=${capture.encounterId}`;
  stage('current_binding');
  const binding=await currentReceiptBinding(sql,capture.snapshotId);assert.ok(binding);checks++;
  await enqueueInTransaction(sql,{kind:'index',snapshotId:capture.snapshotId,targetId:binding.targetId,fingerprint:binding.indexFingerprint});
  const jobs=postgresJobs(target,async()=>{throw new Error('USE_RECEIPT_STORE');},['index'],[capture.snapshotId]);
  stage('index_claim');
  const claimed=await jobs.claim(Date.now(),300000);assert.ok(claimed);checks++;
  const lease={jobId:claimed.jobId,token:claimed.token,snapshotId:claimed.snapshotId,inputFingerprint:claimed.inputFingerprint};
  const values=Array.from({length:768},(_,i)=>Math.sin(i+1)/10);
  const store=postgresIndexReceiptStore(target);
  async function projection(){
    const [row]=await sql`select item_embedding::text as vector,embedding_model as model from public.artifact where id=${binding!.targetId}`;
    return row;
  }
  const before=await projection();
  await assert.rejects(commitIndexReceipt(store,{...lease,token:randomUUID()},binding,values));checks++;
  await assert.rejects(commitIndexReceipt(store,lease,{...binding,targetId:randomUUID()},values));checks++;
  assert.deepEqual(await projection(),before);checks++;

  // Exercise actual adapter transactions/savepoints, not memory rollback.
  for(const failure of ['digest','output','expiry','unfinished'] as const){
    stage(`rollback_${failure}`);
    const failing:IndexReceiptStore={transaction(work){return store.transaction(tx=>work({...tx,
      ...(failure==='digest'?{insertReceipt:row=>tx.insertReceipt({...row,vectorDigest:'f'.repeat(64)})}:{}),
      ...(failure==='output'?{async writeVector(id,vector,model){const result=await tx.writeVector(id,vector,model);return {...result,vector:Array.from({length:768},(_,i)=>i===0?1:0)};}}:{}),
      ...(failure==='expiry'?{async finish(input){await sql`update public.processing_job set leased_until=clock_timestamp()-interval '1 second' where id=${input.jobId}`;return tx.finish(input);}}:{}),
      ...(failure==='unfinished'?{async finish(){await sql`set constraints processing_index_receipt_completion immediate`;return true;}}:{}),
    }));}};
    await assert.rejects(commitIndexReceipt(failing,lease,binding,values));checks++;
    assert.deepEqual(await projection(),before);checks++;
    const [count]=await sql`select count(*)::int as n from public.processing_index_receipt where job_id=${lease.jobId}`;
    assert.equal(count!.n,0);checks++;
    const [job]=await sql`select state from public.processing_job where id=${lease.jobId}`;
    assert.equal(job!.state,'leased');checks++;
  }

  stage('successful_completion');
  assert.equal(await commitIndexReceipt(store,lease,binding,values),'committed');checks++;
  await sql`set constraints all immediate`;
  assert.deepEqual(await readIndexReceiptTransaction(sql,capture.snapshotId),{verified:true});checks++;
  const [digest]=await sql`select public.processing_index_vector_digest(item_embedding,embedding_model) as value from public.artifact where id=${binding.targetId}`;
  assert.equal(digest!.value,storedVectorDigest(values,binding.model,768));checks++;
  await assert.rejects(commitIndexReceipt(store,lease,binding,values));checks++;
  const [receipt]=await sql`select * from public.processing_index_receipt where job_id=${lease.jobId}`;
  assert.equal(receipt!.vector_digest,digest!.value);checks++;
  for(const op of ['update','delete']){
    await assert.rejects(sql.savepoint(async tx=>{
      if(op==='update')await tx`update public.processing_index_receipt set model=model where job_id=${lease.jobId}`;
      else await tx`delete from public.processing_index_receipt where job_id=${lease.jobId}`;
    }),e=>(e as {code?:string}).code==='23514');checks++;
  }

  stage('receipt_export');
  const tables=await exportCatalog(sql);assert.equal(tables.length,42);checks++;
  const table=tables.find(t=>t.name==='processing_index_receipt')!;
  const exported=[];
  for await(const row of exportRows(sql,table,{column:'run_id',value:receipt!.run_id}))exported.push(row);
  assert.equal(exported.length,1);checks++;
  assert.equal(exported[0]![table.columns.findIndex(c=>c.name==='vector_digest')],digest!.value);checks++;

  // Each temporary invalidation must hide binding without rewriting its history.
  // The earlier immediate flush certified completion. Restore normal deferred
  // registry checks before INSERT: its BEFORE trigger creates object_ref first.
  await sql`set constraints all deferred`;
  async function invalidated(name:string,change:(tx:postgres.TransactionSql)=>Promise<unknown>){
    stage(`invalidation_${name}`);
    const undo=new Error('UNDO_FIXTURE_CHANGE');
    try{await sql.savepoint(async tx=>{await change(tx);assert.equal((await readIndexReceiptTransaction(tx,capture.snapshotId)).verified,false);checks++;throw undo;});}
    catch(e){if(e!==undo)throw e;}
    assert.deepEqual(await readIndexReceiptTransaction(sql,capture.snapshotId),{verified:true});checks++;
  }
  stage('current_invalidations');
  await invalidated('model',tx=>tx`update public.artifact set embedding_model='legacy-model' where id=${binding.targetId}`);
  await invalidated('vector',tx=>tx`update public.artifact set item_embedding=${JSON.stringify(values.map(v=>-v))}::vector where id=${binding.targetId}`);
  await invalidated('index_head',tx=>tx`update public.processing_head set input_fingerprint=${'a'.repeat(64)} where scope_key=${`index:object:${binding.targetId}`}`);
  await invalidated('parse_head',tx=>tx`update public.processing_head set input_fingerprint=${'b'.repeat(64)} where scope_key=${`parse:snapshot:${capture.snapshotId}`}`);
  await invalidated('archive',tx=>tx`update public.object_ref set archived_at=now() where id=${binding.targetId}`);
  await invalidated('contract',tx=>tx`update public.encounter set source_context='{}'::jsonb where id=${capture.encounterId}`);
  await invalidated('notes',tx=>tx`insert into public.observation(id,subject_id,truth_layer,semantic_role,body_text,support_status)
    values(${randomUUID()},${capture.encounterId},'user','note','Changed owner context','verified')`);
  await sql`set constraints all immediate`;
  stage('receipt_worker_integration');
  checks+=await validateReceiptWorker(sql);
  return checks;
}
