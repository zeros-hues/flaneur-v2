// Synthetic MV3 laboratory only. No app transport, credentials, CDN, DB or provider imports.
import {validateCapture,payloadHash,CAPTURE_HASH_VERSION} from '../../../extension/lib/capture-v2.ts';
import {captureQueue} from '../../../extension/lib/capture-queue.ts';
import {chromeCaptureStorage} from '../../../extension/lib/capture-storage.ts';
import {digest,validateSyntheticBytes} from '../contracts.mjs';
const fail=code=>{throw Error(code);};
const canonical=value=>Array.isArray(value)?`[${value.map(canonical).join(',')}]`:value&&typeof value==='object'
  ?`{${Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`:JSON.stringify(value);
const scope=sender=>JSON.stringify([sender.id,sender.url,sender.frameId,sender.documentId]);
async function openDatabase(){
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('flaneur-synthetic-media-lab',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('journal',{keyPath:'id'}).createIndex('requestId','requestId',{unique:true});
      request.result.createObjectStore('remoteParents',{keyPath:'id'});
      request.result.createObjectStore('remoteImages',{keyPath:'id'}).createIndex('requestId','requestId',{unique:true});
      request.result.createObjectStore('metrics',{keyPath:'id'});
    };
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('LAB_IDB_FAILED'));
  });
  return {
    read:(store,id)=>new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readonly'),request=id===null?tx.objectStore(store).getAll():tx.objectStore(store).get(id);
      let value;request.onsuccess=()=>{value=request.result;};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(Error('LAB_IDB_FAILED'));
    }),
    mutate:(store,id,change)=>new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite'),object=tx.objectStore(store),request=object.get(id);let result,error;
      request.onsuccess=()=>{try{result=change(request.result);if(result)object.put(result);}catch(e){error=e;tx.abort();}};
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error??Error('LAB_IDB_FAILED'));tx.onerror=()=>{};
    }),
  };
}
export async function createLabCoordinator(){
  const db=await openDatabase(),tokens=new Map(),resource=chrome.runtime.getURL('synthetic.png');
  const storage=await chromeCaptureStorage();let dropParent=false,dropImage=false,corruptImage=false,holdImage=false,releaseImage;
  let pumping=null;
  const queue=captureQueue(storage,async envelope=>{
    const canonicalHash=await digest(canonical(envelope));
    await db.mutate('remoteParents',envelope.requestId,old=>{
      if(old&&old.canonicalHash!==canonicalHash)fail('LAB_PARENT_CONFLICT');
      return old??{id:envelope.requestId,canonicalHash,snapshotId:crypto.randomUUID()};
    });
    if(dropParent){dropParent=false;return {state:'retry',code:'NETWORK_ERROR'};}
    return {state:'saved',requestId:envelope.requestId,processing:'queued'};
  });
  const summary=row=>({id:row.id,requestId:row.envelope.requestId,state:row.state,generation:row.generation,
    hasBlob:row.blob instanceof Blob,byteHash:row.byteHash,canonicalParentHash:row.canonicalParentHash});
  async function status(id){
    const row=await db.read('journal',id);if(!row)fail('LAB_INTENT_MISSING');
    const parent=await queue.status(row.envelope.requestId);
    const label=parent.state!=='saved'?'queued on device':row.state==='saved'?'image saved':
      ['unavailable','local-error'].includes(row.state)?'post saved; image unavailable':row.state==='cancelled-local'?
      'post saved; image cancelled locally; remote state unknown':'post saved; image pending';
    return {...summary(row),parentState:parent.state,label};
  }
  async function issue(frozen,sender){
    const envelope=validateCapture(frozen.envelope),localHash=await payloadHash(envelope);
    const d=frozen.descriptor;
    if(localHash!==frozen.parentHash||d?.url!==resource||d.src!==resource||d.base!==chrome.runtime.getURL('lab.html')||
      !Array.isArray(d.path)||!d.path.length||d.path.length>64||d.path.some(i=>!Number.isInteger(i)||i<0||i>4095))fail('LAB_SELECTION_INVALID');
    if(frozen.selectionHash!==await digest(JSON.stringify({htmlHash:await digest(envelope.html),descriptor:d})))fail('LAB_SELECTION_INVALID');
    const old=(await db.read('journal',null)).find(row=>row.envelope.requestId===envelope.requestId);
    if(old){if(old.localHash!==localHash)fail('LAB_PARENT_CONFLICT');return {existing:await status(old.id)};}
    const token=crypto.randomUUID(),id=crypto.randomUUID(),binding=await digest(JSON.stringify(frozen));
    tokens.set(token,{id,binding,scope:scope(sender),deadline:Date.now()+30000,envelope,localHash,
      canonicalParentHash:await digest(canonical(envelope)),selectionHash:frozen.selectionHash,descriptor:structuredClone(d)});
    return {token,binding,id};
  }
  async function commit(token,binding,sender,failpoint){
    const selected=tokens.get(token);
    if(!selected||Date.now()>selected.deadline)fail('LAB_TOKEN_EXPIRED');
    if(selected.scope!==scope(sender)||selected.binding!==binding)fail('LAB_TOKEN_SCOPE');
    tokens.delete(token);
    await db.mutate('journal',selected.id,old=>{
      if(old)fail('LAB_INTENT_EXISTS');
      return {id:selected.id,requestId:selected.envelope.requestId,envelope:selected.envelope,localHash:selected.localHash,canonicalParentHash:selected.canonicalParentHash,
        selectionHash:selected.selectionHash,descriptor:selected.descriptor,state:'pending',generation:1,blob:null,byteHash:null};
    });
    if(failpoint==='after-journal')fail('LAB_INTERRUPTED_AFTER_JOURNAL');
    // Only this immutable packaged fixture is fetchable. No caller URL or real host is accepted.
    await db.mutate('metrics','packagedReads',old=>({id:'packagedReads',count:(old?.count??0)+1}));
    const response=await fetch(resource,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    if(!response.ok)fail('LAB_FIXTURE_READ_FAILED');
    const blob=await response.blob(),media=await validateSyntheticBytes(blob);
    await db.mutate('journal',selected.id,row=>({...row,blob,byteHash:media.hash}));
    if(failpoint==='after-blob')fail('LAB_INTERRUPTED_AFTER_BLOB');
    await queue.accept(selected.envelope);
    return status(selected.id);
  }
  async function pump(){
    if(pumping)return pumping;
    pumping=(async()=>{
      const rows=await db.read('journal',null);
      for(const row of rows){
        let intact=false;
        try{intact=row.requestId===row.envelope.requestId&&await payloadHash(validateCapture(row.envelope))===row.localHash&&await digest(canonical(row.envelope))===row.canonicalParentHash;}catch{}
        if(!intact){
          await db.mutate('journal',row.id,current=>({...current,state:'local-error'}));continue;
        }
        await queue.accept(row.envelope);
      }
      await queue.pump();
      for(const initial of await db.read('journal',null)){
        if(initial.state!=='pending'||!(initial.blob instanceof Blob))continue;
        const proof=await storage.receipt(initial.envelope.requestId);
        if(!proof)continue;
        if(proof.payloadHash!==initial.localHash)fail('LAB_PARENT_ACK_MISMATCH');
        const parent=await db.read('remoteParents',initial.envelope.requestId);
        if(!parent||parent.canonicalHash!==initial.canonicalParentHash)fail('LAB_PARENT_ACK_MISMATCH');
        const byteHash=await digest(await initial.blob.arrayBuffer());
        if(byteHash!==initial.byteHash){await db.mutate('journal',initial.id,current=>({...current,state:'local-error'}));continue;}
        const receipt=await db.mutate('remoteImages',initial.id,old=>{
          const next={id:initial.id,requestId:initial.envelope.requestId,snapshotId:parent.snapshotId,
            selectionHash:initial.selectionHash,byteHash};
          if(old&&JSON.stringify(old)!==JSON.stringify(next))fail('LAB_MEDIA_CONFLICT');return old??next;
        });
        if(holdImage){holdImage=false;await new Promise(resolve=>{releaseImage=resolve;});}
        if(dropImage){dropImage=false;continue;}
        const ack=corruptImage?{...receipt,byteHash:'0'.repeat(64)}:receipt;corruptImage=false;
        if(ack.id!==initial.id||ack.requestId!==initial.envelope.requestId||ack.snapshotId!==parent.snapshotId||
          ack.selectionHash!==initial.selectionHash||ack.byteHash!==initial.byteHash)continue;
        await db.mutate('journal',initial.id,current=>{
          if(current.generation!==initial.generation||current.state!=='pending')return current;
          return {...current,state:'saved',blob:null};
        });
      }
    })().finally(()=>{pumping=null;});return pumping;
  }
  async function recover(){
    for(const row of await db.read('journal',null)){
      if(row.state==='pending'&&!(row.blob instanceof Blob))await db.mutate('journal',row.id,current=>({...current,state:'unavailable'}));
    }
    await pump();
  }
  async function legacyProbe(frozen,mode,marker=false){
    // Test fixture only. Derive an old digest from a real Chrome dictionary round-trip.
    const envelope=validateCapture(frozen.envelope),requestId=envelope.requestId;
    const fixtureKey=`flaneur-lab-source:${requestId}`,savedKey=`flaneur-saved-v2:${requestId}`,outboxKey=`flaneur-outbox-v2:${requestId}`;
    await chrome.storage.local.set({[fixtureKey]:envelope});
    const stored=(await chrome.storage.local.get(fixtureKey))[fixtureKey];
    const legacyHash=await digest(JSON.stringify(stored));
    const receipt={requestId,payloadHash:mode==='normalized'?await payloadHash(envelope):legacyHash,savedAt:1,processing:'queued',
      ...(mode==='tagged-legacy'?{hashVersion:CAPTURE_HASH_VERSION}:mode==='unknown-version'?{hashVersion:'unknown-version'}:{})};
    const beforeParents=(await db.read('remoteParents',null)).length;
    try{
      if(marker)await chrome.storage.local.set({[outboxKey]:{state:'saved',receipt}});
      else await chrome.storage.local.set({[savedKey]:receipt});
      if(mode==='conflicting-pending'){
        await chrome.storage.local.set({[outboxKey]:{requestId,payload:{...envelope,reasonForNoticing:'different synthetic body'},
          state:'queued',attempts:0,nextAttemptAt:0,lastErrorCode:null}});
        let code;try{await queue.pump();}catch(error){code=error.message;}
        const pending=(await chrome.storage.local.get(outboxKey))[outboxKey];
        return {code,retained:pending?.payload?.reasonForNoticing==='different synthetic body',
          sends:(await db.read('remoteParents',null)).length-beforeParents};
      }
      let accepted,errorCode;
      try{accepted=await queue.accept(envelope);}catch(error){errorCode=error.message;}
      if(mode==='tagged-legacy'||mode==='unknown-version')return {errorCode,sends:(await db.read('remoteParents',null)).length-beforeParents};
      const preserved=await storage.receipt(requestId);
      let changedRejected=false;
      try{await queue.accept({...envelope,reasonForNoticing:'changed synthetic note'});}catch(error){changedRejected=error.message==='CAPTURE_ID_CONFLICT';}
      await queue.pump();
      return {state:accepted?.state,changedRejected,hashPreserved:preserved.payloadHash===receipt.payloadHash,
        unversioned:preserved.hashVersion===undefined,sends:(await db.read('remoteParents',null)).length-beforeParents};
    }finally{await chrome.storage.local.remove([fixtureKey,savedKey,outboxKey]);}
  }
  return {issue,commit,pump,recover,status,
    legacyProbe,
    retry:async id=>{const row=await db.read('journal',id);await queue.resume(row.envelope.requestId);await pump();return status(id);},
    cancel:async id=>{await db.mutate('journal',id,row=>({...row,state:'cancelled-local',generation:row.generation+1,blob:null}));return status(id);},
    control:flags=>{dropParent=flags.dropParent===true;dropImage=flags.dropImage===true;corruptImage=flags.corruptImage===true;holdImage=flags.holdImage===true;},
    release:()=>{releaseImage?.();releaseImage=undefined;},
    diagnostics:async()=>({journal:(await db.read('journal',null)).map(summary),parents:(await db.read('remoteParents',null)).length,
      images:(await db.read('remoteImages',null)).length,tokens:tokens.size,normalizationAdapter:false,
      acquisitions:(await db.read('metrics','packagedReads'))?.count??0}),
  };
}
