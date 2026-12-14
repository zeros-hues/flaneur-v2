import {createWireCoordinator} from './wire-coordinator.mjs';
const ready=createWireCoordinator().then(async c=>{await c.recover();return c;});
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('wire.html')||sender.frameId!==0||typeof sender.documentId!=='string'){
    respond({ok:false,code:'LAB_WIRE_SENDER_DENIED'});return false;
  }
  const work=ready.then(async c=>{
    switch(m.kind){
      case 'issue':return c.issue(m.prepared,sender);
      case 'commit':return c.commit(m.token,sender,m.failpoint);
      case 'pump':await c.pump();return c.diagnostics();
      case 'status':return c.status(m.id);
      case 'proof':return c.proof(m.id);
      case 'diagnostics':return c.diagnostics();
      case 'cancel':return c.cancel(m.id);
      case 'control':c.control(m.flags??{});return {};
      case 'release':c.release();return {};
      default:throw Error('LAB_WIRE_MESSAGE');
    }
  });
  void work.then(value=>respond({ok:true,value}),e=>respond({ok:false,code:/^LAB_WIRE_[A-Z_]+$/.test(e.message)?e.message:'LAB_WIRE_FAILED'}));
  return true;
});
