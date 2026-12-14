import {spawn} from 'node:child_process';
import {readFile,access,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),WebSocket=require('next/dist/compiled/ws');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function startLabChrome(profile){
  await unlink(join(profile,'DevToolsActivePort')).catch(()=>{});
  let executable;
  for(const file of ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']){
    try{await access(file);executable=file;break;}catch{}
  }
  if(!executable)throw Error('LAB_BROWSER_UNAVAILABLE');
  const child=spawn(executable,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
    '--disable-component-update','--disable-sync','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
    '--enable-unsafe-extension-debugging',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
  let port,path;
  for(let count=0;count<200;count++){
    if(child.exitCode!==null)throw Error('LAB_BROWSER_EXITED');
    try{[port,path]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');break;}catch{await pause(50);}
  }
  if(!port){child.kill();throw Error('LAB_BROWSER_START_TIMEOUT');}
  const socket=new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  let sequence=0;const pending=new Map(),listeners=new Set();
  socket.on('message',data=>{
    const message=JSON.parse(String(data));if(!message.id){for(const listener of listeners)listener(message);return;}
    const entry=pending.get(message.id);if(!entry)return;pending.delete(message.id);clearTimeout(entry.timer);
    if(message.error)entry.reject(Error(`LAB_CDP_${entry.method}_${message.error.code}`));else entry.resolve(message.result);
  });
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error(`LAB_CDP_TIMEOUT_${method}`));},15000);
    pending.set(id,{resolve,reject,timer,method});socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
  });
  async function page(url){
    const {targetId}=await send('Target.createTarget',{url});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    return {targetId,sessionId,async evaluate(expression){
      const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);
      if(result.exceptionDetails)throw Error('LAB_PAGE_EVALUATION_FAILED');return result.result.value;
    }};
  }
  return {send,page,onEvent(listener){listeners.add(listener);return ()=>listeners.delete(listener);},async close(){
    try{await send('Browser.close');}catch{}socket.close();
    if(child.exitCode===null)await new Promise(resolve=>{child.once('exit',resolve);setTimeout(()=>{child.kill();resolve();},2000).unref();});
  }};
}
