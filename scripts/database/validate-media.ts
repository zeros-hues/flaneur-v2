import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { fixtureConnection } from './fixture-connection';
import { saveCaptureV2 } from '../../lib/capture/v2-save';
import { postgresCaptureStore } from '../../lib/capture/v2-postgres';
import { postgresMediaStore } from '../../lib/media/postgres';
import { registerMedia, commitMedia, preflightMedia, retireMedia, type MediaStore } from '../../lib/media/service';
import { MEDIA_CONTRACT, hashBytes } from '../../lib/media/contracts';
import { exportCatalog, exportRows } from '../../lib/export/postgres-v2';
import { buildMemoryExport } from '../../lib/export/v2';
import { mediaOriginalDownload } from '../../lib/media/download';
import { validateMediaEnrollment } from './validate-media-enrollment';
export { validateMediaEnrollmentConcurrency, validateMediaLockOrderConcurrency } from './validate-media-enrollment';

/** Prepared real-adapter checks. Call only within the explicitly approved enclosing rollback transaction. */
export async function validateMedia(sql: postgres.TransactionSql, stage: (value:string)=>void = ()=>{}) {
  let checks = 0;
  stage('capture_enrollment');checks+=await validateMediaEnrollment(sql);
  const target = fixtureConnection(sql), enrollmentId = randomUUID(), store = postgresMediaStore(target,enrollmentId);
  const at = new Date(), requestId = randomUUID(), intentId = randomUUID();
  const urn = `urn:li:activity:${BigInt('0x'+randomUUID().replaceAll('-','').slice(0,15)).toString()}`;
  const src = 'https://media.invalid/fixture.png?test=synthetic-only';
  const html = `<div role="listitem" componentkey="update-card-focus-sql-fixture"><p>Synthetic SQL validation</p><img src="${src}"></div>`;
  stage('fixture_capture');const parent = await saveCaptureV2(postgresCaptureStore(target),{version:2,requestId,adapterId:'linkedin',kind:'social_post',
    sourceUrl:`https://www.linkedin.com/feed/update/${urn}/`,html,reasonForNoticing:null,urn,extensionVersion:'media-sql-fixture',clientCapturedAt:at.toISOString()},()=>at);
  const [capture] = await sql`select payload_hash from public.capture_request where id=${requestId}`;
  const input = {version:1 as const,intentId,captureRequestId:requestId,parentPayloadHash:capture!.payload_hash,
    snapshotContentHash:hashBytes(html),selectedAt:at.toISOString(),selection:{version:1 as const,path:[1],src,resolvedUrl:src}};
  stage('unenrolled_guard');await assert.rejects(registerMedia(store,input,['https://media.invalid']));checks++;
  // Only this synthetic parent receives a marker, within a transaction that is always rolled back.
  await sql`update public.encounter set source_context=source_context||${sql.json({mediaEnrollment:{contract:MEDIA_CONTRACT,id:enrollmentId}})} where id=${parent.encounterId}`;
  stage('register');const record = await registerMedia(store,input,['https://media.invalid']);assert.equal(record.snapshotId,parent.snapshotId);checks++;
  assert.equal((await registerMedia(store,input,['https://media.invalid'])).registrationHash,record.registrationHash);checks++;
  await assert.rejects(registerMedia(store,{...input,intentId:randomUUID()},['https://media.invalid']));checks++;
  await assert.rejects(registerMedia(store,{...input,selectedAt:new Date(at.getTime()+1000).toISOString()},['https://media.invalid']));checks++;
  const upload = {version:1 as const,expectedGeneration:1,acquiredAt:at.toISOString(),method:'linked-image-response' as const};
  // Decoder output is an explicit stub: this harness tests SQL/storage, not native decoding.
  const bytes = Buffer.from('Synthetic SQL adapter fixture; not a genuine image');
  const decoded = {byteHash:hashBytes(bytes),byteLength:bytes.length,mime:'image/png' as const,width:12,height:8,validation:'sql-decoder-stub-v1'};
  stage('preflight');await preflightMedia(store,intentId,upload);checks++;
  const failing: MediaStore = {transaction(work){return store.transaction(tx=>work({...tx,
    async store(record,receipt,bytes){await tx.store(record,receipt,bytes);throw new Error('SYNTHETIC_STORE_FAILURE');}}));}};
  await assert.rejects(commitMedia(failing,intentId,upload,bytes,decoded));checks++;
  const [empty] = await sql`select count(*)::int as n from public.snapshot_media_payload where intent_id=${intentId}`;
  assert.equal(empty!.n,0);checks++;
  stage('commit');const receipt = await commitMedia(store,intentId,upload,bytes,decoded);
  assert.equal(receipt.byteHash,hashBytes(bytes));checks++;
  assert.deepEqual(await commitMedia(store,intentId,upload,bytes,decoded),receipt);checks++;
  stage('immutable_guards');await sql`set constraints all immediate`;checks++;
  await sql`set constraints all deferred`;
  async function deny(work: (tx: postgres.TransactionSql)=>Promise<unknown>, codes = ['23514']) {
    await assert.rejects(sql.savepoint(async tx=>{await work(tx);await tx`set constraints all immediate`;}),
      (error: unknown)=>codes.includes((error as {code?:string}).code??''));checks++;
  }
  await deny(tx=>tx`update public.snapshot_media_intent set content_hash=${'f'.repeat(64)} where id=${intentId}`);
  await deny(tx=>tx`delete from public.snapshot_media_intent where id=${intentId}`);
  await deny(tx=>tx`update public.snapshot_media_receipt set byte_hash=${'f'.repeat(64)} where intent_id=${intentId}`);
  await deny(tx=>tx`delete from public.snapshot_media_receipt where intent_id=${intentId}`);
  await deny(tx=>tx`update public.snapshot_media_payload set bytes=${Buffer.from('replacement')} where intent_id=${intentId}`);
  await deny(tx=>tx`delete from public.snapshot_media_payload where intent_id=${intentId}`);
  await deny(tx=>tx`update public.snapshot_media_state set state='registered' where intent_id=${intentId}`);
  await deny(tx=>tx`update public.snapshot_media_state set generation=generation+1 where intent_id=${intentId}`);
  await deny(tx=>tx`update public.snapshot_media_state set selection='{}'::jsonb where intent_id=${intentId}`);
  await deny(tx=>tx`delete from public.snapshot_media_state where intent_id=${intentId}`);
  await deny(tx=>tx`update public.snapshot set content_hash=${'f'.repeat(64)} where id=${parent.snapshotId}`);
  stage('withdraw');await retireMedia(store,intentId,'withdraw');await assert.rejects(commitMedia(store,intentId,upload,bytes,decoded));checks++;
  const catalog = await exportCatalog(sql);assert.equal(catalog.length,46);checks++;
  // Complete current-corpus export inside the rollback snapshot; never writes/export files or prints content.
  stage('export');const exported = await buildMemoryExport({transaction:work=>work({capturedAt:async()=>new Date().toISOString(),
    catalog:async()=>catalog,rows:table=>exportRows(sql,table)})});
  assert.equal(exported.version,5);checks++;
  stage('erase');await retireMedia(store,intentId,'erase');await sql`set constraints all immediate`;checks++;
  await sql`set constraints all deferred`;
  const [erased] = await sql`select count(*)::int as n from public.snapshot_media_payload where intent_id=${intentId}`;
  assert.equal(erased!.n,0);checks++;
  await assert.rejects(commitMedia(store,intentId,upload,bytes,decoded));checks++;
  await assert.rejects(registerMedia(store,input,['https://media.invalid']));checks++;
  await assert.rejects(registerMedia(store,{...input,intentId:randomUUID()},['https://media.invalid']));checks++;
  await deny(tx=>tx`insert into public.snapshot_media_payload(intent_id,bytes) values(${intentId},${bytes})`);
  stage('owner_original_download');
  const gone = await mediaOriginalDownload({store,authorize:async()=>null,enabled:()=>true})(new Request('https://app.invalid'),intentId);
  assert.equal(gone.status,410);checks++;

  // Additional synthetic parents only. No real source capture or decoder invocation.
  async function fresh() {
    const requestId=randomUUID(),intentId=randomUUID(),at=new Date();
    const urn=`urn:li:activity:${BigInt('0x'+requestId.replaceAll('-','').slice(0,15)).toString()}`;
    const p=await saveCaptureV2(postgresCaptureStore(target),{version:2,requestId,adapterId:'linkedin',kind:'social_post',
      sourceUrl:`https://www.linkedin.com/feed/update/${urn}/`,html,reasonForNoticing:null,urn,
      extensionVersion:'media-boundary-fixture',clientCapturedAt:at.toISOString()},()=>at);
    await sql`update public.encounter set source_context=source_context||${sql.json({mediaEnrollment:{contract:MEDIA_CONTRACT,id:enrollmentId}})} where id=${p.encounterId}`;
    const [c]=await sql`select payload_hash from public.capture_request where id=${requestId}`;
    const input={version:1 as const,intentId,captureRequestId:requestId,parentPayloadHash:c!.payload_hash,snapshotContentHash:hashBytes(html),
      selectedAt:at.toISOString(),selection:{version:1 as const,path:[1],src,resolvedUrl:src}};
    const r=await registerMedia(store,input,['https://media.invalid']);
    return {p,input,r,upload:{...upload,acquiredAt:at.toISOString()}};
  }
  const boundary=await fresh();
  stage('deferred_completion_boundaries');
  await deny(tx=>tx`update public.snapshot_media_state set state='stored' where intent_id=${boundary.r.id}`);
  await deny(tx=>tx`insert into public.snapshot_media_payload(intent_id,bytes) values(${boundary.r.id},${bytes})`,['23503','23514']);
  const body={...receipt,intentId:boundary.r.id,requestId:boundary.r.requestId,snapshotId:boundary.r.snapshotId,
    registrationHash:boundary.r.registrationHash,selectionHash:boundary.r.selectionHash,storedAt:new Date().toISOString()};
  async function insertReceipt(tx: postgres.TransactionSql, value: typeof body) {
    await tx`insert into public.snapshot_media_receipt(intent_id,body,byte_hash,byte_length)
      values(${boundary.r.id},${tx.json(value)},${value.byteHash},${value.byteLength})`;
  }
  await deny(tx=>insertReceipt(tx,body)); // receipt alone cannot complete
  await deny(async tx=>{await insertReceipt(tx,body);await tx`insert into public.snapshot_media_payload(intent_id,bytes) values(${boundary.r.id},${Buffer.from('wrong')})`;});
  for(const invalidBody of [{...body,width:0},{...body,height:0.5},{...body,method:'video-frame'},
    {...body,byteLength:2000001},{...body,requestId:randomUUID()},{...body,registrationHash:'f'.repeat(64)}])
    await deny(tx=>insertReceipt(tx,invalidBody as typeof body));
  await deny(tx=>tx`update public.snapshot_media_state set upload_until=upload_until-interval '1 hour' where intent_id=${boundary.r.id}`);
  await deny(tx=>tx`update public.snapshot_media_state set state='cancelled',generation=generation+1 where intent_id=${boundary.r.id}`);

  stage('maximum_payload');
  const maximum=Buffer.alloc(2_000_000,7),largeDecoded={...decoded,byteHash:hashBytes(maximum),byteLength:maximum.length};
  await commitMedia(store,boundary.r.id,boundary.upload,maximum,largeDecoded);checks++;
  const ownerDownload=mediaOriginalDownload({store,authorize:async()=>null,enabled:()=>true});
  const original=await ownerDownload(new Request('https://app.invalid'),boundary.r.id);
  assert.equal(original.status,200);assert.equal(hashBytes(new Uint8Array(await original.arrayBuffer())),largeDecoded.byteHash);checks++;
  await retireMedia(store,boundary.r.id,'withdraw');
  assert.equal((await ownerDownload(new Request('https://app.invalid'),boundary.r.id)).status,200);checks++;
  assert.equal((await store.transaction(tx=>tx.capacity())).bytes,maximum.length);checks++;
  await retireMedia(store,boundary.r.id,'erase');
  assert.equal((await store.transaction(tx=>tx.capacity())).bytes,0);checks++;

  stage('image_count_capacity');
  for(let index=0;index<10;index++) {
    const f=await fresh();await commitMedia(store,f.r.id,f.upload,bytes,decoded);checks++;
  }
  const overflow=await fresh();
  await assert.rejects(commitMedia(store,overflow.r.id,overflow.upload,bytes,decoded),/media_trial_capacity/);checks++;
  const overflowBody={...body,intentId:overflow.r.id,requestId:overflow.r.requestId,snapshotId:overflow.r.snapshotId,
    registrationHash:overflow.r.registrationHash,selectionHash:overflow.r.selectionHash,storedAt:new Date().toISOString()};
  // Bypass the service budget to prove the database guard also blocks image 11.
  await deny(async tx=>{
    await tx`insert into public.snapshot_media_receipt(intent_id,body,byte_hash,byte_length)
      values(${overflow.r.id},${tx.json(overflowBody)},${overflowBody.byteHash},${overflowBody.byteLength})`;
    await tx`insert into public.snapshot_media_payload(intent_id,bytes) values(${overflow.r.id},${bytes})`;
  });
  await sql`set constraints all immediate`;checks++;
  return checks;
}
