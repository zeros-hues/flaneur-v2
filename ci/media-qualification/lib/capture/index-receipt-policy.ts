import { createHash } from 'node:crypto';
import { z } from 'zod';
import { INDEX_RECEIPT_CONTRACT } from '../processing/index-receipt';

export interface ReceiptCaptureWindow { id:string; sourceUrl:string; from:number; until:number }
/** Server-only, one canonical URL and at most 30 minutes. No implicit rollout. */
export function receiptCaptureWindow(env:Record<string,string|undefined>):ReceiptCaptureWindow|null {
  if(env.CAPTURE_INDEX_RECEIPT_ENABLED!=='true')return null;
  const sourceUrl=env.CAPTURE_INDEX_RECEIPT_SOURCE_URL,fromText=env.CAPTURE_INDEX_RECEIPT_FROM,untilText=env.CAPTURE_INDEX_RECEIPT_UNTIL;
  const timestamp=(v:string|undefined)=>z.iso.datetime({offset:true}).safeParse(v).success;
  if(!sourceUrl||!timestamp(fromText)||!timestamp(untilText))return null;
  const from=Date.parse(fromText!),until=Date.parse(untilText!);
  if(until<=from||until-from>30*60*1000)return null;
  try{const url=new URL(sourceUrl);if(url.protocol!=='https:'||url.username||url.password||url.hash||url.href!==sourceUrl)return null;}catch{return null;}
  return {sourceUrl,from,until,id:createHash('sha256').update(JSON.stringify([INDEX_RECEIPT_CONTRACT,sourceUrl,from,until])).digest('hex')};
}
export function receiptCaptureMatches(window:ReceiptCaptureWindow|null,sourceUrl:string,receivedAt:Date,clientCapturedAt:string){
  if(!window||!z.iso.datetime({offset:true}).safeParse(clientCapturedAt).success)return false;
  const clientTime=Date.parse(clientCapturedAt);
  // A conservative freshness gate, never a claim that the client clock is verified.
  return sourceUrl===window.sourceUrl&&receivedAt.getTime()>=window.from&&receivedAt.getTime()<window.until&&
    clientTime>=window.from&&clientTime<window.until;
}
