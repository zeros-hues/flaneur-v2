import { POST_MENU_ID,isAmbientMessage,isMediaMessage,type AmbientMessage,type CapturePayload,type PostMenuClicked,type ToolbarCaptureClicked } from "./lib/messages";
import { readSecret } from "./lib/secret";
import { chromeCaptureStorage } from "./lib/capture-storage";
import { captureQueue } from "./lib/capture-queue";
import { linkedinPage, webPage } from "./lib/capture-v2";
import { sendV2 } from "./lib/v2-delivery";

const ALARM="flaneur-delivery-v2";
// Media preservation stays default-off until explicit schema, CDN origin, and trial authorization.
const MEDIA_PRESERVATION_ENABLED=false;
// Reject an insecure configured transport; credentials/source never travel over HTTP.
const endpoint=new URL("/api/capture/v2",__APP_URL__);
const ambientCheckEndpoint=new URL("/api/ambient/profile/check",__APP_URL__);
const ambientEnrichEndpoint=new URL("/api/ambient/profile",__APP_URL__);

async function sendAmbient(message:AmbientMessage){
 if(ambientCheckEndpoint.protocol!=="https:")return {ok:false,error:"HTTPS_REQUIRED"};
 const secret=await readSecret();
 if(!secret)return {ok:false,error:"SECRET_MISSING"};
 const target=message.kind==="ambient-check"?ambientCheckEndpoint.href:ambientEnrichEndpoint.href;
 const body=message.kind==="ambient-check"
  ?{profileUrl:message.profileUrl,allowScrollFollowUp:message.allowScrollFollowUp}
  :{profileUrl:message.profileUrl,html:message.html,extensionVersion:message.extensionVersion,clientCapturedAt:message.clientCapturedAt,isScrollFollowUp:message.isScrollFollowUp};
 const response=await fetch(target,{method:"POST",headers:{"content-type":"application/json","x-capture-secret":secret},body:JSON.stringify(body),signal:AbortSignal.timeout(15_000)});
 if(!response.ok)return {ok:false,error:`HTTP_${response.status}`};
 const data=await response.json() as Record<string,unknown>;
 return {ok:true,...data};
}
let queuePromise:Promise<ReturnType<typeof captureQueue>>|undefined;
function queue(){return queuePromise??=chromeCaptureStorage().then(store=>captureQueue(store,async payload=>{
 if(endpoint.protocol!=="https:")return {state:"blocked",code:"HTTPS_REQUIRED"};
 return sendV2(payload,endpoint.href,await readSecret());
})).catch(error=>{queuePromise=undefined;throw error;});}
const pump=async()=>{if(!await chrome.alarms.get(ALARM))await chrome.alarms.create(ALARM,{periodInMinutes:1});await(await queue()).pump();};
const quietly=(work:Promise<unknown>)=>{void work.catch(()=>{});}; // Payload stays stored; next alarm/startup retries.
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name===ALARM)quietly(pump());});
chrome.runtime.onStartup.addListener(()=>quietly(pump()));
chrome.runtime.onInstalled.addListener(()=>{
 quietly(pump());quietly(readSecret().then(secret=>{if(!secret)return chrome.runtime.openOptionsPage();}));
 chrome.contextMenus.create({id:POST_MENU_ID,title:"Save this post to Flaneur",contexts:["all"],documentUrlPatterns:["https://www.linkedin.com/*"]});
});
chrome.contextMenus.onClicked.addListener((info,tab)=>{
 if(info.menuItemId!==POST_MENU_ID||tab?.id===undefined)return;
 const message:PostMenuClicked={kind:"post-menu-clicked"};quietly(chrome.tabs.sendMessage(tab.id,message,{frameId:info.frameId}));
});
const webCaptureTabs=new Map<number,string>();
if(chrome.action&&chrome.scripting)chrome.action.onClicked.addListener(tab=>{
 if(tab.id===undefined)return;
 if(linkedinPage(tab.url)){
  const message:ToolbarCaptureClicked={kind:"toolbar-capture-clicked"};
  quietly(chrome.tabs.sendMessage(tab.id,message,{frameId:0}));
  return;
 }
 if(!webPage(tab.url))return;
 webCaptureTabs.set(tab.id,tab.url!);
 quietly(chrome.scripting.executeScript({target:{tabId:tab.id},files:['web.js']}));
});
function contentSender(sender:chrome.runtime.MessageSender){return sender.id===chrome.runtime.id&&sender.frameId===0&&sender.tab!==undefined&&(linkedinPage(sender.url)||(webCaptureTabs.get(sender.tab.id!)===sender.url&&webPage(sender.url)));}
function optionsSender(sender:chrome.runtime.MessageSender){return sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL("options.html");}
const id=(value:unknown)=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
chrome.runtime.onMessage.addListener((raw:unknown,sender,respond)=>{
 if(typeof raw!=="object"||raw===null||!("kind" in raw))return false;
 const message=raw as Record<string,unknown>,content=contentSender(sender),options=optionsSender(sender);
 let work:Promise<unknown>;
 if(message.kind==="capture"&&content){
  const p=message.payload as CapturePayload|undefined;
  if(p?.type==='article'&&(!webPage(sender.url)||p.sourceUrl!==sender.url))return false;
  if(p?.type!=='article'&&!linkedinPage(sender.url))return false;
  work=queue().then(async queue=>({ok:true,...await queue.accept(p&&{version:2,requestId:p.requestId,adapterId:p.type==='article'?'web':'linkedin',kind:p.type==="profile"?"profile_page":p.type==="post"?"social_post":p.type==='article'?'article':"invalid",
   sourceUrl:p.sourceUrl,html:p.html,reasonForNoticing:p.note,urn:p.urn,extensionVersion:p.extensionVersion,clientCapturedAt:p.clientCapturedAt})}));
 }else if(message.kind==="capture-status"&&content&&id(message.requestId))work=queue().then(async q=>({ok:true,...await q.status(message.requestId as string)}));
 else if(message.kind==="capture-list"&&options)work=queue().then(async q=>({ok:true,items:await q.list()}));
 else if(message.kind==="capture-resume"&&options&&id(message.requestId))work=queue().then(async q=>({ok:true,...await q.resume(message.requestId as string)}));
 else if(isMediaMessage(raw)){
  const linkedinContent=content&&linkedinPage(sender.url);
  const allowed=raw.kind==="media-list"?options:(raw.kind==="media-issue"||raw.kind==="media-commit")?linkedinContent:(linkedinContent||options);
  if(!allowed)return false;
  if(!MEDIA_PRESERVATION_ENABLED){respond({ok:false,error:"MEDIA_DISABLED"});return false;}
  return false;
 }
 else if(isAmbientMessage(raw)){
  if(!content||!linkedinPage(sender.url))return false;
  void sendAmbient(raw).then(result=>respond(result),()=>respond({ok:false,error:"AMBIENT_UNAVAILABLE"}));
  return true;
 }
 else return false;
 void work.then(result=>{respond(result);if(message.kind==="capture"||message.kind==="capture-resume")quietly(pump());},()=>respond({ok:false,error:"Capture could not be stored or read on this device. Retry keeps the same capture."}));
 return true;
});
// Register listeners synchronously; re-establish scheduling whenever this service worker wakes.
quietly(pump());
