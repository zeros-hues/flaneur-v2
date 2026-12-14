import {createLabCoordinator} from './coordinator.mjs';
const ready=createLabCoordinator().then(async coordinator=>{await coordinator.recover();return coordinator;});
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  const trusted=sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL('lab.html')&&
    sender.frameId===0&&typeof sender.documentId==='string';
  if(!trusted){respond({ok:false,code:'LAB_SENDER_DENIED'});return false;}
  const work=ready.then(async c=>{
    switch(message.kind){
      case 'issue':return c.issue(message.frozen,sender);
      case 'commit':return c.commit(message.token,message.binding,sender,message.failpoint);
      case 'status':return c.status(message.id);
      case 'pump':await c.pump();return c.diagnostics();
      case 'retry':return c.retry(message.id);
      case 'control':c.control(message.flags??{});return {};
      case 'cancel':return c.cancel(message.id);
      case 'release':c.release();return {};
      case 'diagnostics':return c.diagnostics();
      case 'legacy-probe':return c.legacyProbe(message.frozen,message.mode,message.marker===true);
      default:throw Error('LAB_MESSAGE_INVALID');
    }
  });
  void work.then(value=>respond({ok:true,value}),error=>respond({ok:false,code:/^LAB_[A-Z_]+$/.test(error.message)?error.message:'LAB_FAILED',
    diagnostic:{operation:message.kind,type:error.name}}));
  return true;
});
