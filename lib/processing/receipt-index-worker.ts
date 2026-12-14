import type postgres from 'postgres';
import { captureDocumentText,commitIndexReceipt,storedVectorDigest,type IndexBinding } from './index-receipt';
import { semanticInput,type CaptureProviders,type SemanticInput } from './capture-semantic';
import { receiptBindingFromInput } from './receipt-index-input';
import { currentReceiptBinding,postgresIndexReceiptStore } from './postgres-index-receipt';
import { postgresJobs } from './postgres-jobs';
import type { JobStore,Lease } from './worker';

export interface ReceiptIndexResult {binding:IndexBinding;vector:number[]}
export function receiptIndexProcessor(read:(snapshotId:string)=>Promise<{input:SemanticInput;binding:IndexBinding}|null>,
  providers:Pick<CaptureProviders,'embed'>){
  return async (lease:Lease,renew:()=>Promise<boolean>)=>{
    if(lease.kind!=='index')throw new Error('INDEX_RECEIPT_JOB_KIND');
    const loaded=await read(lease.snapshotId);
    if(!loaded)throw new Error('INDEX_RECEIPT_STALE');
    const expected=receiptBindingFromInput(loaded.input);
    if(expected.snapshotId!==lease.snapshotId||expected.indexFingerprint!==lease.inputFingerprint||
      Object.keys(expected).some(key=>expected[key as keyof IndexBinding]!==loaded.binding[key as keyof IndexBinding]))
      throw new Error('INDEX_RECEIPT_STALE');
    if(!await renew())throw new Error('INDEX_RECEIPT_LEASE_LOST');
    let alive=true,pending:Promise<void>|undefined;
    const heartbeat=setInterval(()=>{
      if(!pending)pending=renew().then(ok=>{if(!ok)alive=false;},()=>{alive=false;}).finally(()=>{pending=undefined;});
    },30000);
    try{
      const vectors=await providers.embed([captureDocumentText(loaded.input)],'RETRIEVAL_DOCUMENT');
      if(vectors.length!==1)throw new Error('INVALID_CAPTURE_VECTOR_COUNT');
      storedVectorDigest(vectors[0]!,expected.model,expected.dimensions);
      if(!alive||!await renew())throw new Error('INDEX_RECEIPT_LEASE_LOST');
      return {result:{binding:expected,vector:vectors[0]!.slice()},outcome:'succeeded' as const};
    }finally{clearInterval(heartbeat);await pending;}
  };
}

export function captureReceiptIndexWorker(connection:ReturnType<typeof postgres>,snapshots:string[],providers:CaptureProviders){
  const jobs=postgresJobs<ReceiptIndexResult>(connection,async()=>{throw new Error('INDEX_RECEIPT_USE_ATOMIC_STORE');},['index'],snapshots);
  const receipts=postgresIndexReceiptStore(connection);
  const store:JobStore<ReceiptIndexResult>={...jobs,async complete(lease,result,outcome){
    if(lease.kind!=='index'||outcome!=='succeeded')throw new Error('INDEX_RECEIPT_JOB_KIND');
    await commitIndexReceipt(receipts,{jobId:lease.jobId,token:lease.token,snapshotId:lease.snapshotId,inputFingerprint:lease.inputFingerprint},result.binding,result.vector);
    return true;
  }};
  return {store,process:receiptIndexProcessor(snapshotId=>connection.begin('isolation level repeatable read read only',async sql=>{
    const binding=await currentReceiptBinding(sql,snapshotId);
    if(!binding)return null;
    const input=await semanticInput(sql,snapshotId);
    return input?{input,binding}:null;
  }) as Promise<{input:SemanticInput;binding:IndexBinding}|null>,providers)};
}
