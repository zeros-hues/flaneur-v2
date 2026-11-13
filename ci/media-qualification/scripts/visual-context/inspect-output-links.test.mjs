import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,symlink,unlink,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {inspectOutputLinks} from './inspect-output-links.mjs';

async function setup(t){
 const cache=resolve('node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
 const base=await mkdtemp(join(cache,'output-links-test-')),root=join(base,'output');
 await mkdir(join(root,'functions','probe.func','decoder-runtime'),{recursive:true});
 await writeFile(join(root,'functions','probe.func','decoder-runtime','worker.js'),'synthetic');
 const links=[];t.after(async()=>{for(const p of links)await unlink(p);if(base.startsWith(join(cache,'output-links-test-')))await rm(base,{recursive:true,force:true});});
 async function link(target,path,type='dir'){
  try{await symlink(target,path,process.platform==='win32'&&type==='dir'?'junction':type);links.push(path);return true;}
  catch(error){if(error.code==='EPERM'){t.skip('Link creation unavailable');return false;}throw error;}
 }
 return {base,root,link};
}
test('counts synthetic decoder assets and contained directory aliases once',async t=>{
 const {root,link}=await setup(t),func=join(root,'functions','probe.func');
 if(!await link(join(func,'decoder-runtime'),join(func,'alias')))return;
 const result=await inspectOutputLinks(root);
 assert.equal(result.functions,1);assert.equal(result.links,1);assert.equal(result.linksInside,1);
 assert.equal(result.linksOutside,0);assert.equal(result.decoderAssets,1);assert.equal(result.directoryRevisits,1);
});
test('records but never follows an escaping link',async t=>{
 const {base,root,link}=await setup(t);await mkdir(join(base,'outside'));
 await writeFile(join(base,'outside','.env'),'synthetic');
 if(!await link(join(base,'outside'),join(root,'escape')))return;
 const result=await inspectOutputLinks(root);assert.equal(result.linksOutside,1);assert.equal(result.environmentFiles,0);
});
test('detects cycles through contained links without recursion',async t=>{
 const {root,link}=await setup(t);
 if(!await link(root,join(root,'cycle')))return;
 const result=await inspectOutputLinks(root);assert.equal(result.linksInside,1);assert.equal(result.directoryRevisits,1);
});
test('counts environment sentinel reached by a contained link',async t=>{
 const {root,link}=await setup(t);await mkdir(join(root,'hidden'));await writeFile(join(root,'hidden','.env.test'),'synthetic');
 if(!await link(join(root,'hidden'),join(root,'alias')))return;
 const result=await inspectOutputLinks(root);assert.equal(result.environmentFiles,1);assert.equal(result.linksInside,1);
});
