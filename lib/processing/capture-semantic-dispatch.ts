import type postgres from 'postgres';
import { captureSemanticWorker,type CaptureProviders } from './capture-semantic';
import { captureReceiptIndexWorker,type ReceiptIndexResult } from './receipt-index-worker';
import type { JobStore,Lease } from './worker';

/** One claim queue and batch budget. Only opted-in index jobs take the new writer. */
export function captureSemanticDispatchWorker(connection:ReturnType<typeof postgres>,snapshots:string[],
  receiptSnapshots:string[],providers:CaptureProviders){
  const legacy=captureSemanticWorker(connection,snapshots,providers);
  const selected=new Set(receiptSnapshots);
  if(receiptSnapshots.some(id=>!snapshots.includes(id)))throw new Error('INDEX_RECEIPT_SCOPE_INVALID');
  const receipt=receiptSnapshots.length?captureReceiptIndexWorker(connection,receiptSnapshots,providers):null;
  type LegacyResult=Awaited<ReturnType<typeof legacy.process>>['result'];
  type Result=LegacyResult|ReceiptIndexResult;
  const isReceipt=(result:Result):result is ReceiptIndexResult=>'binding' in result;
  const useReceipt=(lease:Lease)=>lease.kind==='index'&&selected.has(lease.snapshotId);
  const store:JobStore<Result>={claim:legacy.store.claim,renew:legacy.store.renew,fail:legacy.store.fail,
    async complete(lease,result,outcome,now){
      if(useReceipt(lease)){
        if(!receipt||!isReceipt(result))throw new Error('INDEX_RECEIPT_RESULT_KIND');
        return receipt.store.complete(lease,result,outcome,now);
      }
      if(isReceipt(result))throw new Error('INDEX_RECEIPT_RESULT_KIND');
      return legacy.store.complete(lease,result,outcome,now);
    }};
  return {store,process:(lease:Lease,renew:()=>Promise<boolean>)=>useReceipt(lease)?receipt!.process(lease,renew):legacy.process(lease,renew)};
}
