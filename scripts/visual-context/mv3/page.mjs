import {serialise} from '../../../extension/lib/serialise.ts';
import {freezeSelection} from '../contracts.mjs';
const root=document.createElement('div');root.setAttribute('role','listitem');root.setAttribute('componentkey','update-card-focus-lab');
const paragraph=document.createElement('p');paragraph.textContent='Generated synthetic source; not a saved LinkedIn post.';
const image=document.createElement('img');image.src=chrome.runtime.getURL('synthetic.png');root.append(paragraph,image);document.body.append(root);
await image.decode();
const send=message=>chrome.runtime.sendMessage(message);
window.lab={send,async freeze(){
  return freezeSelection(root,image,{version:2,requestId:crypto.randomUUID(),adapterId:'linkedin',kind:'social_post',
    sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:1/',html:'',reasonForNoticing:null,
    urn:'urn:li:activity:1',extensionVersion:'0.0.1-lab',clientCapturedAt:new Date().toISOString()},serialise);
}};
window.labReady=true;
