import { CAPTURE_V2_HTML_BYTES,CAPTURE_V2_REQUEST_BYTES } from "../../lib/capture/v2-limits";
export interface CaptureEnvelope {version:2;requestId:string;adapterId:"linkedin"|"web";kind:"profile_page"|"social_post"|"article";sourceUrl:string;html:string;
 reasonForNoticing:string|null;urn:string|null;extensionVersion:string;clientCapturedAt:string}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const text=(value:unknown,max:number):value is string=>typeof value==="string"&&value.length>0&&value.length<=max&&!value.includes("\0")&&
 !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value);
export function linkedinPage(value:unknown):boolean {
 try{const url=new URL(String(value));return url.protocol==="https:"&&!url.username&&!url.password&&(url.hostname==="linkedin.com"||url.hostname.endsWith(".linkedin.com"));}catch{return false;}
}
export function webPage(value:unknown):boolean {
 try{const url=new URL(String(value));return url.protocol==='https:'&&!url.username&&!url.password&&!linkedinPage(value);}catch{return false;}
}
export function validateCapture(value:unknown):CaptureEnvelope {
 if(typeof value!=="object"||value===null)throw new Error("CAPTURE_INVALID");
 const v=value as Record<string,unknown>,keys=["version","requestId","adapterId","kind","sourceUrl","html","reasonForNoticing","urn","extensionVersion","clientCapturedAt"];
 if(Object.keys(v).length!==keys.length||keys.some(key=>!(key in v))||v.version!==2||!text(v.requestId,36)||!uuid.test(v.requestId)||!["linkedin","web"].includes(String(v.adapterId))||
  !["profile_page","social_post","article"].includes(String(v.kind))||!text(v.sourceUrl,8000)||!(v.adapterId==="web"?webPage(v.sourceUrl)&&v.kind==="article"&&v.urn===null:linkedinPage(v.sourceUrl)&&v.kind!=="article")||!text(v.html,CAPTURE_V2_HTML_BYTES)||
  (v.reasonForNoticing!==null&&!text(v.reasonForNoticing,5000))||(v.urn!==null&&(typeof v.urn!=="string"||v.urn.length>256||!/^urn:li:[A-Za-z]+:\d+$/.test(v.urn)))||
  (v.kind==="profile_page"&&v.urn!==null)||!text(v.extensionVersion,32)||typeof v.clientCapturedAt!=="string"||
  !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v.clientCapturedAt)||!Number.isFinite(Date.parse(v.clientCapturedAt)))throw new Error("CAPTURE_INVALID");
 const result:CaptureEnvelope={version:2,requestId:v.requestId.toLowerCase(),adapterId:v.adapterId as CaptureEnvelope["adapterId"],kind:v.kind as CaptureEnvelope["kind"],sourceUrl:v.sourceUrl,
  html:v.html,reasonForNoticing:v.reasonForNoticing as string|null,urn:v.urn as string|null,extensionVersion:v.extensionVersion,clientCapturedAt:v.clientCapturedAt};
 const encoder=new TextEncoder();if(encoder.encode(result.html).length>CAPTURE_V2_HTML_BYTES||encoder.encode(JSON.stringify(result)).length>CAPTURE_V2_REQUEST_BYTES)throw new Error("CAPTURE_TOO_LARGE");
 return result;
}
// Local queue contract only. The server's canonical captureFingerprint is a separate domain.
export const CAPTURE_HASH_VERSION = 'validated-envelope-v1' as const;
async function jsonHash(value:unknown){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value))))).map(byte=>byte.toString(16).padStart(2,"0")).join("");}
export function payloadHash(payload:CaptureEnvelope){return jsonHash(validateCapture(payload));}
/** Old Chrome receipts have no version and may hash its sorted storage dictionary.
 * Accept only the two known encodings of this exact validated payload, never ID alone.
 */
export async function matchesPayloadHash(payload:CaptureEnvelope,expected:string,version?:string){
 if(!/^[0-9a-f]{64}$/.test(expected)||(version!==undefined&&version!==CAPTURE_HASH_VERSION))return false;
 const normalized=validateCapture(payload);
 if(await jsonHash(normalized)===expected)return true;
 if(version!==undefined)return false;
 const stored=Object.fromEntries(Object.entries(normalized).sort(([a],[b])=>a<b?-1:a>b?1:0));
 return await jsonHash(stored)===expected;
}
