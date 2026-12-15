import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { fixtureConnection } from './fixture-connection';
import { postgresCaptureStore } from '../../lib/capture/v2-postgres';
import { saveCaptureV2 } from '../../lib/capture/v2-save';
import { captureFingerprint, captureV2 } from '../../lib/capture/v2-contract';
import { mediaCaptureWindow } from '../../lib/media/capture-enrollment';
import { MEDIA_CONTRACT, hashBytes } from '../../lib/media/contracts';
import { postgresMediaStore } from '../../lib/media/postgres';
import { registerMedia, retireMedia } from '../../lib/media/service';

function source(at: Date) {
  const urn=`urn:li:activity:${BigInt('0x'+randomUUID().replaceAll('-','').slice(0,15))}`;
  return { version:2 as const,requestId:randomUUID(),adapterId:'linkedin' as const,kind:'social_post' as const,
    sourceUrl:`https://www.linkedin.com/feed/update/${urn}/`,urn,
    html:'<div role="listitem" componentkey="update-card-focus-enrollment"><p>Synthetic enrollment SQL fixture</p><img src="https://media.invalid/enrollment.png"></div>',
    reasonForNoticing:null,extensionVersion:'media-enrollment-sql-fixture',clientCapturedAt:at.toISOString() };
}
function windowFor(body: ReturnType<typeof source>, at: Date, id=randomUUID()) {
  const window=mediaCaptureWindow({enabled:true,id,sourceUrl:body.sourceUrl,
    from:new Date(at.getTime()-60_000).toISOString(),until:new Date(at.getTime()+10*60_000).toISOString()});
  assert.ok(window);return window;
}
/** Within the existing enclosing rollback fixture only. No providers/native decode. */
export async function validateMediaEnrollment(sql: postgres.TransactionSql) {
  let checks=0;const target=fixtureConnection(sql);
  const [clock]=await sql`select clock_timestamp() as now`,at=new Date(clock!.now),body=source(at),window=windowFor(body,at);
  const store=postgresCaptureStore(target,undefined,()=>window);
  const marker=async(id:string)=>{
    const [row]=await sql`select source_context->'mediaEnrollment' as marker from public.encounter where id=${id}`;
    return row?.marker??null;
  };
  const first=await saveCaptureV2(store,body,()=>at);
  assert.deepEqual(await marker(first.encounterId),{contract:MEDIA_CONTRACT,id:window.id});checks++;
  const [request]=await sql`select payload_hash from public.capture_request where id=${body.requestId}`;
  assert.equal(request!.payload_hash,captureFingerprint(captureV2.parse(body)));checks++;
  const replay=await saveCaptureV2(postgresCaptureStore(target,undefined,()=>{throw Error('REPLAY_MUST_NOT_ENROLL');}),body,()=>at);
  assert.equal(replay.replayed,true);assert.equal(replay.encounterId,first.encounterId);checks++;
  const second=await saveCaptureV2(store,{...body,requestId:randomUUID()},()=>at);
  assert.equal(await marker(second.encounterId),null);checks++;
  const [used]=await sql`select count(*)::int as n from public.encounter where source_context#>>'{mediaEnrollment,id}'=${window.id}`;
  assert.equal(used!.n,1);checks++;

  const ordinary=source(at),old=await saveCaptureV2(postgresCaptureStore(target),ordinary,()=>at);
  await saveCaptureV2(postgresCaptureStore(target,undefined,()=>windowFor(ordinary,at)),ordinary,()=>at);
  assert.equal(await marker(old.encounterId),null);checks++;
  const mismatched=await saveCaptureV2(store,source(at),()=>at);assert.equal(await marker(mismatched.encounterId),null);checks++;
  const configFailure=await saveCaptureV2(postgresCaptureStore(target,undefined,()=>{throw Error('SYNTHETIC_CONFIG_FAILURE');}),source(at),()=>at);
  assert.equal(await marker(configFailure.encounterId),null);checks++;

  const rollbackBody=source(at),rollbackWindow=windowFor(rollbackBody,at),sentinel=new Error('SYNTHETIC_ENROLLMENT_ROLLBACK');
  await assert.rejects(sql.savepoint(async tx=>{
    await saveCaptureV2(postgresCaptureStore(fixtureConnection(tx),undefined,()=>rollbackWindow),rollbackBody,()=>at);throw sentinel;
  }),error=>error===sentinel);
  const [absent]=await sql`select count(*)::int as n from public.capture_request where id=${rollbackBody.requestId}`;
  assert.equal(absent!.n,0);checks++;
  const retried=await saveCaptureV2(postgresCaptureStore(target,undefined,()=>rollbackWindow),rollbackBody,()=>at);
  assert.deepEqual(await marker(retried.encounterId),{contract:MEDIA_CONTRACT,id:rollbackWindow.id});checks++;

  const past=new Date(at.getTime()-20*60_000),expiredBody=source(past),expiredWindow=windowFor(expiredBody,past);
  const expired=await saveCaptureV2(postgresCaptureStore(target,undefined,()=>expiredWindow),expiredBody,()=>past);
  assert.equal(await marker(expired.encounterId),null);checks++;

  const media=postgresMediaStore(target,window.id),intentId=randomUUID(),src='https://media.invalid/enrollment.png';
  const registered=await registerMedia(media,{version:1,intentId,captureRequestId:body.requestId,parentPayloadHash:request!.payload_hash,
    snapshotContentHash:hashBytes(body.html),selectedAt:at.toISOString(),selection:{version:1,path:[1],src,resolvedUrl:src}},['https://media.invalid']);
  assert.equal(registered.encounterId,first.encounterId);checks++;
  await retireMedia(media,intentId,'cancel');
  return checks;
}

/** Two real connections, no committed fixtures or temporary DDL. A rolls back;
 * B must wait for its graph lock, then may enroll because A never committed.
 */
export async function validateMediaEnrollmentConcurrency(db: ReturnType<typeof postgres>) {
  let checks=0;
  const [clock]=await db`select clock_timestamp() as now`,at=new Date(clock!.now),body=source(at),window=windowFor(body,at);
  let releaseA!:()=>void,releaseB!:()=>void,readyA!:(pid:number)=>void,readyB!:(pid:number)=>void,doneB!:()=>void;
  const holdA=new Promise<void>(resolve=>{releaseA=resolve;}),holdB=new Promise<void>(resolve=>{releaseB=resolve;});
  const startedA=new Promise<number>(resolve=>{readyA=resolve;}),startedB=new Promise<number>(resolve=>{readyB=resolve;});
  const enrolledB=new Promise<void>(resolve=>{doneB=resolve;});
  const rollbackA=new Error('ENROLLMENT_A_ROLLBACK'),rollbackB=new Error('ENROLLMENT_B_ROLLBACK');
  const bounded=async<T>(promise:Promise<T>)=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('ENROLLMENT_BARRIER_TIMEOUT')),12000);})]);}
    finally{clearTimeout(timer);}
  };
  let a:Promise<unknown>|undefined,b:Promise<unknown>|undefined;
  try{
    a=db.begin(async tx=>{
      const [pid]=await tx`select pg_backend_pid() as pid`;
      await saveCaptureV2(postgresCaptureStore(fixtureConnection(tx),undefined,()=>window),body,()=>at);
      readyA(pid!.pid);await holdA;throw rollbackA;
    }).catch(error=>{if(error!==rollbackA)throw error;});
    // Attach a handler immediately so a barrier failure cannot produce unhandled errors.
    void a.catch(()=>{});
    const pidA=await bounded(Promise.race([startedA,a.then(()=>{throw new Error('ENROLLMENT_A_NOT_READY');})]));
    b=db.begin(async tx=>{
      const [pid]=await tx`select pg_backend_pid() as pid`;readyB(pid!.pid);
      const saved=await saveCaptureV2(postgresCaptureStore(fixtureConnection(tx),undefined,()=>window),{...body,requestId:randomUUID()},()=>at);
      const [row]=await tx`select source_context#>>'{mediaEnrollment,id}' as id from public.encounter where id=${saved.encounterId}`;
      assert.equal(row!.id,window.id);doneB();await holdB;throw rollbackB;
    }).catch(error=>{if(error!==rollbackB)throw error;});
    void b.catch(()=>{});
    const pidB=await bounded(Promise.race([startedB,b.then(()=>{throw new Error('ENROLLMENT_B_NOT_READY');})]));
    let blocked=false;
    for(let attempt=0;attempt<40;attempt++){
      const [row]=await db`select ${pidA}::int=any(pg_blocking_pids(${pidB}::int)) as blocked`;
      if(row!.blocked){blocked=true;break;}await new Promise(resolve=>setTimeout(resolve,40));
    }
    assert.equal(blocked,true);checks++;
    const [invisible]=await db`select count(*)::int as n from public.encounter where source_context#>>'{mediaEnrollment,id}'=${window.id}`;
    assert.equal(invisible!.n,0);checks++;
    releaseA();await bounded(a);await bounded(Promise.race([enrolledB,b.then(()=>{throw new Error('ENROLLMENT_B_NOT_ENROLLED');})]));checks++;
    releaseB();await bounded(b);
    const [empty]=await db`select count(*)::int as n from public.encounter where source_context#>>'{mediaEnrollment,id}'=${window.id}`;
    assert.equal(empty!.n,0);checks++;
    return checks;
  }finally{releaseA();releaseB();await Promise.allSettled([a,b].filter(Boolean));}
}

/** Two real connections, no committed fixtures or temporary DDL. Verifies that
 * capture transactions and the media statement/adapter lock pair (1790703955,1) -> (1790703955,3)
 * serialize cleanly in both directions without lock-order inversion.
 */
export async function validateMediaLockOrderConcurrency(db: ReturnType<typeof postgres>) {
  let checks=0;
  const [clock]=await db`select clock_timestamp() as now`,at=new Date(clock!.now);
  const bounded=async<T>(promise:Promise<T>)=>{
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{return await Promise.race([promise,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('MEDIA_LOCK_BARRIER_TIMEOUT')),12000);})]);}
    finally{clearTimeout(timer);}
  };
  async function waitBlocked(pidA:number,pidB:number){
    for(let attempt=0;attempt<40;attempt++){
      const [row]=await db`select ${pidA}::int=any(pg_blocking_pids(${pidB}::int)) as blocked`;
      if(row!.blocked)return true;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    return false;
  }

  // Phase 1: uncommitted capture (graph lock 1) blocks media lock pair (1 -> 3).
  {
    const body=source(at);
    let releaseA!:()=>void,releaseB!:()=>void,readyA!:(pid:number)=>void,readyB!:(pid:number)=>void,acquiredB!:()=>void;
    const holdA=new Promise<void>(resolve=>{releaseA=resolve;}),holdB=new Promise<void>(resolve=>{releaseB=resolve;});
    const startedA=new Promise<number>(resolve=>{readyA=resolve;}),startedB=new Promise<number>(resolve=>{readyB=resolve;});
    const mediaAcquired=new Promise<void>(resolve=>{acquiredB=resolve;});
    const rollbackA=new Error('MEDIA_LOCK_A1_ROLLBACK'),rollbackB=new Error('MEDIA_LOCK_B1_ROLLBACK');
    let a:Promise<unknown>|undefined,b:Promise<unknown>|undefined;
    try{
      a=db.begin(async tx=>{
        const [pid]=await tx`select pg_backend_pid() as pid`;
        await saveCaptureV2(postgresCaptureStore(fixtureConnection(tx)),body,()=>at);
        readyA(pid!.pid);await holdA;throw rollbackA;
      }).catch(error=>{if(error!==rollbackA)throw error;});
      void a.catch(()=>{});
      const pidA=await bounded(Promise.race([startedA,a.then(()=>{throw new Error('MEDIA_LOCK_A1_NOT_READY');})]));
      b=db.begin(async tx=>{
        const [pid]=await tx`select pg_backend_pid() as pid`;readyB(pid!.pid);
        await tx`select pg_advisory_xact_lock(1790703955,1)`;
        await tx`select pg_advisory_xact_lock(1790703955,3)`;
        acquiredB();await holdB;throw rollbackB;
      }).catch(error=>{if(error!==rollbackB)throw error;});
      void b.catch(()=>{});
      const pidB=await bounded(Promise.race([startedB,b.then(()=>{throw new Error('MEDIA_LOCK_B1_NOT_READY');})]));
      assert.equal(await waitBlocked(pidA,pidB),true);checks++;
      releaseA();await bounded(a);await bounded(Promise.race([mediaAcquired,b.then(()=>{throw new Error('MEDIA_LOCK_B1_NOT_ACQUIRED');})]));checks++;
      releaseB();await bounded(b);
      const [empty]=await db`select count(*)::int as n from public.capture_request where id=${body.requestId}`;
      assert.equal(empty!.n,0);
    }finally{releaseA();releaseB();await Promise.allSettled([a,b].filter(Boolean));}
  }

  // Phase 2: media lock pair (1 -> 3) blocks concurrent capture transaction (graph lock 1).
  {
    const body=source(at);
    let releaseA!:()=>void,releaseB!:()=>void,readyA!:(pid:number)=>void,readyB!:(pid:number)=>void,savedB!:()=>void;
    const holdA=new Promise<void>(resolve=>{releaseA=resolve;}),holdB=new Promise<void>(resolve=>{releaseB=resolve;});
    const startedA=new Promise<number>(resolve=>{readyA=resolve;}),startedB=new Promise<number>(resolve=>{readyB=resolve;});
    const captureSaved=new Promise<void>(resolve=>{savedB=resolve;});
    const rollbackA=new Error('MEDIA_LOCK_A2_ROLLBACK'),rollbackB=new Error('MEDIA_LOCK_B2_ROLLBACK');
    let a:Promise<unknown>|undefined,b:Promise<unknown>|undefined;
    try{
      a=db.begin(async tx=>{
        const [pid]=await tx`select pg_backend_pid() as pid`;
        await tx`select pg_advisory_xact_lock(1790703955,1)`;
        await tx`select pg_advisory_xact_lock(1790703955,3)`;
        readyA(pid!.pid);await holdA;throw rollbackA;
      }).catch(error=>{if(error!==rollbackA)throw error;});
      void a.catch(()=>{});
      const pidA=await bounded(Promise.race([startedA,a.then(()=>{throw new Error('MEDIA_LOCK_A2_NOT_READY');})]));
      b=db.begin(async tx=>{
        const [pid]=await tx`select pg_backend_pid() as pid`;readyB(pid!.pid);
        await saveCaptureV2(postgresCaptureStore(fixtureConnection(tx)),body,()=>at);
        savedB();await holdB;throw rollbackB;
      }).catch(error=>{if(error!==rollbackB)throw error;});
      void b.catch(()=>{});
      const pidB=await bounded(Promise.race([startedB,b.then(()=>{throw new Error('MEDIA_LOCK_B2_NOT_READY');})]));
      assert.equal(await waitBlocked(pidA,pidB),true);checks++;
      releaseA();await bounded(a);await bounded(Promise.race([captureSaved,b.then(()=>{throw new Error('MEDIA_LOCK_B2_NOT_SAVED');})]));
      releaseB();await bounded(b);
      const [empty]=await db`select count(*)::int as n from public.capture_request where id=${body.requestId}`;
      assert.equal(empty!.n,0);checks++;
    }finally{releaseA();releaseB();await Promise.allSettled([a,b].filter(Boolean));}
  }
  return checks;
}
