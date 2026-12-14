// Synthetic HTTPS descriptor + packaged-byte stand-in. No real image request or server receipt.
import {prepareMediaWire,verifyMediaWireReceipt,wireDigest} from '../../../extension/lib/media-wire.ts';
import {captureQueue} from '../../../extension/lib/capture-queue.ts';
import {chromeCaptureStorage} from '../../../extension/lib/capture-storage.ts';
import {validateSyntheticBytes} from '../contracts.mjs';
const source='https://media.invalid/selected.png?fixture=wire-v1';
const scope=s=>JSON.stringify([s.id,s.url,s.frameId,s.documentId]);
const fail=code=>{throw Error(code);};
const canonical=v=>Array.isArray(v)?`[${v.map(canonical).join(',')}]`:v&&typeof v==='object'
  ?`{${Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>`${JSON.stringify(k)}:${canonical(x)}`).join(',')}}`:JSON.stringify(v);
const hash=(domain,v)=>wireDigest(`${domain}\0${canonical(v)}`);
async function open(){
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('flaneur-synthetic-wire-lab',1);
    r.onupgradeneeded=()=>{for(const name of ['journal','parents','images','metrics'])r.result.createObjectStore(name,{keyPath:'id'});};
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('LAB_WIRE_STORAGE'));});
  return {
    read:(name,id)=>new Promise((resolve,reject)=>{const tx=db.transaction(name),s=tx.objectStore(name),r=id===null?s.getAll():s.get(id);let value;
      r.onsuccess=()=>{value=r.result;};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(Error('LAB_WIRE_STORAGE'));}),
    mutate:(name,id,change)=>new Promise((resolve,reject)=>{const tx=db.transaction(name,'readwrite'),s=tx.objectStore(name),r=s.get(id);let value,error;
      r.onsuccess=()=>{try{value=change(r.result);if(value)s.put(value);}catch(e){error=e;tx.abort();}};
      tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(error??Error('LAB_WIRE_STORAGE'));tx.onerror=()=>{};})};
}
export async function createWireCoordinator(){
  const db=await open(),tickets=new Map(),storage=await chromeCaptureStorage();
  let pumping=null,drop=false,corrupt=false,hold=false,release;
  const queue=captureQueue(storage,async envelope=>{
    const prepared=(await db.read('journal',null)).find(row=>row.prepared.envelope.requestId===envelope.requestId)?.prepared;
    if(!prepared)fail('LAB_WIRE_PARENT_MISSING');
    await db.mutate('parents',envelope.requestId,old=>{
      if(old&&old.hash!==prepared.registration.parentPayloadHash)fail('LAB_WIRE_CONFLICT');
      return old??{id:envelope.requestId,hash:prepared.registration.parentPayloadHash,snapshotId:crypto.randomUUID()};});
    return {state:'saved',requestId:envelope.requestId,processing:'queued'};
  });
  async function checked(prepared){
    const fresh=await prepareMediaWire(prepared.envelope,prepared.registration.selection,prepared.registration.intentId,
      prepared.registration.selectedAt,['https://media.invalid']);
    if(canonical(fresh)!==canonical(prepared)||fresh.registration.selection.src!==source)fail('LAB_WIRE_BINDING');
    return fresh;
  }
  const summary=row=>({id:row.id,requestId:row.prepared.envelope.requestId,state:row.state,generation:row.generation,
    hasBlob:row.blob instanceof Blob,byteHash:row.byteHash,receiptVerified:row.receiptVerified===true});
  async function pump(){
    if(pumping)return pumping;
    pumping=(async()=>{
      for(const row of await db.read('journal',null)){
        try{await checked(row.prepared);}catch{await db.mutate('journal',row.id,current=>({...current,state:'local-error'}));continue;}
        await queue.accept(row.prepared.envelope);
      }
      await queue.pump();
      for(const row of await db.read('journal',null)){
        if(row.state!=='pending'||!(row.blob instanceof Blob))continue;
        const parent=await db.read('parents',row.prepared.envelope.requestId);
        if(!parent||!(await storage.receipt(parent.id)))continue;
        const bytes=new Uint8Array(await row.blob.arrayBuffer());
        if(await wireDigest(bytes)!==row.byteHash){await db.mutate('journal',row.id,current=>({...current,state:'local-error'}));continue;}
        const binding={...row.decoded,intentId:row.id,requestId:parent.id,snapshotId:parent.snapshotId,
          registrationHash:row.prepared.registrationHash,selectionHash:row.prepared.selectionHash,
          acquiredAt:row.upload.acquiredAt,method:row.upload.method};
        const next={...binding,receiptHash:await hash('media-receipt-v1',binding),storedAt:row.upload.acquiredAt};
        const receipt=await db.mutate('images',row.id,old=>{
          if(old&&canonical(old.receipt)!==canonical(next))fail('LAB_WIRE_CONFLICT');
          return old??{id:row.id,receipt:next};});
        if(hold){hold=false;await new Promise(resolve=>{release=resolve;});}
        if(drop){drop=false;continue;}
        const ack=corrupt?{...receipt.receipt,registrationHash:'0'.repeat(64)}:receipt.receipt;corrupt=false;
        if(!await verifyMediaWireReceipt(row.prepared,parent.snapshotId,row.upload,bytes,row.blob.type,ack))continue;
        await db.mutate('journal',row.id,current=>{
          // One transaction fences cancellation and any changed binding/Blob identity.
          if(current.generation!==row.generation||current.state!=='pending'||current.byteHash!==row.byteHash||
            canonical(current.prepared)!==canonical(row.prepared))return current;
          return {...current,state:'saved',blob:null,receiptVerified:true};});
      }
    })().finally(()=>{pumping=null;});return pumping;
  }
  async function recover(){
    for(const row of await db.read('journal',null))if(row.state==='pending'&&!(row.blob instanceof Blob))
      await db.mutate('journal',row.id,current=>({...current,state:'unavailable'}));
    await pump();
  }
  return {recover,pump,
    async issue(prepared,sender){
      await checked(prepared);
      const id=prepared.registration.intentId;
      if(await db.read('journal',id))fail('LAB_WIRE_EXISTS');
      const token=crypto.randomUUID();tickets.set(token,{prepared:structuredClone(prepared),scope:scope(sender),deadline:Date.now()+30000});
      return {token,id};
    },
    async commit(token,sender,failpoint){
      const ticket=tickets.get(token);if(!ticket||ticket.deadline<Date.now())fail('LAB_WIRE_TOKEN_EXPIRED');
      if(ticket.scope!==scope(sender))fail('LAB_WIRE_TOKEN_SCOPE');tickets.delete(token);
      const prepared=await checked(ticket.prepared),id=prepared.registration.intentId;
      await db.mutate('journal',id,old=>{if(old)fail('LAB_WIRE_EXISTS');return {id,prepared,generation:1,state:'pending',blob:null};});
      if(failpoint==='after-journal')fail('LAB_WIRE_INTERRUPTED');
      // Explicit mock resource mapping, not acquisition evidence for the HTTPS URL.
      await db.mutate('metrics','acquisitions',old=>({id:'acquisitions',count:(old?.count??0)+1}));
      const response=await fetch(chrome.runtime.getURL('synthetic.png'),{credentials:'omit',redirect:'error'});
      if(!response.ok)fail('LAB_WIRE_FIXTURE');
      const blob=await response.blob(),decoded=await validateSyntheticBytes(blob);
      const upload={version:1,expectedGeneration:1,method:'linked-image-response',acquiredAt:new Date().toISOString()};
      await db.mutate('journal',id,row=>({...row,blob,byteHash:decoded.hash,upload,decoded:{byteHash:decoded.hash,byteLength:decoded.size,
        mime:decoded.mime,width:decoded.width,height:decoded.height,validation:'synthetic-browser-fixture-only'}}));
      if(failpoint==='after-blob')fail('LAB_WIRE_INTERRUPTED');
      await queue.accept(prepared.envelope);return summary(await db.read('journal',id));
    },
    status:async id=>summary(await db.read('journal',id)),
    cancel:async id=>db.mutate('journal',id,row=>({...row,state:'cancelled-local',generation:row.generation+1,blob:null})).then(summary),
    control:flags=>{drop=flags.drop===true;corrupt=flags.corrupt===true;hold=flags.hold===true;},
    release:()=>{release?.();release=undefined;},
    diagnostics:async()=>({journal:(await db.read('journal',null)).map(summary),parents:(await db.read('parents',null)).length,
      images:(await db.read('images',null)).length,acquisitions:(await db.read('metrics','acquisitions'))?.count??0}),
    // Test-only metadata: synthetic receipts are never production provenance.
    proof:async id=>(await db.read('images',id))?.receipt,
  };
}
