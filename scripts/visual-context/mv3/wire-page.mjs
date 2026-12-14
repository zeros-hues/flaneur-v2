import {freezeSelectedPost} from '../../../extension/lib/media-selection.ts';
const root=document.createElement('div');root.setAttribute('role','listitem');root.setAttribute('componentkey','update-card-focus-wire');
root.innerHTML='<div data-tracking-fixture="yes">Removed preceding subtree</div><p>Generated synthetic wire source.</p>';
const image=document.createElement('img');image.src='https://media.invalid/selected.png?fixture=wire-v1';
image.style.width='120px';image.style.height='80px';root.append(image);document.body.append(root);
await image.decode();
let parent;
const newParent=()=>({version:2,requestId:crypto.randomUUID(),adapterId:'linkedin',kind:'social_post',
  sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:1/',html:'placeholder',reasonForNoticing:'synthetic wire note',
  urn:'urn:li:activity:1',extensionVersion:'0.0.1-lab',clientCapturedAt:new Date().toISOString()});
image.addEventListener('click',event=>{
  try{const pending=freezeSelectedPost(root,image,parent,event,['https://media.invalid']);
    window.wire.pending=pending.then(prepared=>{window.wire.prepared=prepared;return prepared;});
  }catch(error){window.wire.error=error.message;}
});
window.wire={reset(){parent=newParent();this.prepared=null;this.pending=null;this.error=null;},
  mutateEpoch(){parent.reasonForNoticing='later note';image.src='https://media.invalid/replaced.png';root.querySelector('p').textContent='Later DOM';},
  async restoreEpoch(){image.src='https://media.invalid/selected.png?fixture=wire-v1';root.querySelector('p').textContent='Generated synthetic wire source.';await image.decode();},
  rect(){const r=image.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},
  untrusted(){image.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:this.rect().x,clientY:this.rect().y}));return this.error;},
  async variant(mode){
    const restore=()=>{root.append(image);image.removeAttribute('srcset');image.removeAttribute('hidden');image.removeAttribute('aria-hidden');image.style.opacity='1';
      root.querySelector('a')?.remove();for(const el of root.querySelectorAll('[data-tracking-fixture]'))el.remove();};
    restore();
    if(mode==='responsive')image.setAttribute('srcset',image.src+' 1x');
    if(mode==='hidden')image.setAttribute('aria-hidden','true');
    if(mode==='avatar'){const a=document.createElement('a');a.href='#';image.replaceWith(a);a.append(image);}
    if(mode==='removed'){const removed=document.createElement('div');removed.setAttribute('data-tracking-fixture','yes');image.replaceWith(removed);removed.append(image);}
    if(mode==='restore'){restore();if(!root.contains(image))root.append(image);}
  },send:message=>chrome.runtime.sendMessage(message)};
window.wire.reset();window.wireReady=true;
