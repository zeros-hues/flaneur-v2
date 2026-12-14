// Publish only the explicitly approved synthetic layout diagnostic.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,sep} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVAL_FLAG_REQUIRED');
const cache=resolve('node_modules/.cache/flaneur'),repo='zeros-hues/flaneur-v2',branch='codex/media-vercel-output-20261113',base='9106eea5c785fbcb6109e95e5f8b395f5326fe0f';
const expected=new Map([
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-layout.mjs','c090bc555c100b8fadc5a82a22430d1e4eac67cbf58dd7dabe1d989ef8c1f68a'],
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-layout.test.mjs','09db46c220402d5410d8d0b64898f885056d4a34cdd7e9fce5bcde324c15a266'],
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-linux-output.mjs','b4ed3379c15edc80d55149391de14a283645aba222db981b53573cc2ae2a6dbd'],
 ['.github/workflows/media-vercel-output-linux.yml','f5d412b4dfca8de93c9d7becaf68932ed2c20e887d96277541e0092c8dd2d9d7']]);
function api(path,method,body){const r=spawnSync('gh',['api',...(method?['--method',method,'--input','-']:[]),path],{input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:2000000,timeout:90000,windowsHide:true});if(r.status!==0)throw Error('GITHUB_API_FAILED');return JSON.parse(r.stdout);}
try{
 const m=JSON.parse(await readFile(join(cache,'vercel-layout-publication.json'),'utf8'));
 if(m.repository!==repo||m.branch!==branch||m.base!==base||m.fileCount!==expected.size||m.totalBytes!==6735)throw Error('SCOPE_CHANGED');
 const directory=await realpath(resolve(m.directory));if(!directory.startsWith(cache+sep))throw Error('PATH_INVALID');
 const tree=[];
 for(const item of m.files){const want=expected.get(item.path);if(!want||want!==item.sha256)throw Error('SCOPE_CHANGED');expected.delete(item.path);
  const path=await realpath(join(directory,item.path));if(!path.startsWith(directory+sep))throw Error('PATH_INVALID');
  const bytes=await readFile(path);if(bytes.length!==item.bytes||createHash('sha256').update(bytes).digest('hex')!==want)throw Error('CONTENT_CHANGED');
  tree.push({path:item.path,mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
 }
 if(expected.size||api(`repos/${repo}/git/ref/heads/${branch}`).object.sha!==base)throw Error('BRANCH_CHANGED');
 const head=api(`repos/${repo}/git/commits/${base}`),newTree=api(`repos/${repo}/git/trees`,'POST',{base_tree:head.tree.sha,tree});
 const commit=api(`repos/${repo}/git/commits`,'POST',{message:'ci: inspect synthetic function output layout',tree:newTree.sha,parents:[base]});
 await writeFile(join(cache,'vercel-layout-published.json'),JSON.stringify({status:'commit_created',commit:commit.sha,base},null,2)+'\n');
 api(`repos/${repo}/git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});
 const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
 await writeFile(join(cache,'vercel-layout-published.json'),JSON.stringify({status:'published',commit:commit.sha,base,main},null,2)+'\n');
 console.log(JSON.stringify({status:'published',commit:commit.sha,main}));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
