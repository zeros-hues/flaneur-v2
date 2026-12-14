// Publish only the explicitly approved synthetic context comparison.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,sep} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVAL_FLAG_REQUIRED');
const cache=resolve('node_modules/.cache/flaneur'),repo='zeros-hues/flaneur-v2',branch='codex/media-vercel-output-20261113',base='2ac2fb9ddab469d17ed032c1cbb84c080dd8d8a7';
const expected=new Map([
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-layout.mjs','034b3b2bf31117f7fbd7b9587def68f591f2fca086618ee486255bb6d06d0b9d'],
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-layout.test.mjs','2cc8683d047ae19eba1191b84586aaf492ececc8bdfae752632bc1934fc0db25'],
 ['ci/media-qualification/scripts/visual-context/compare-vercel-build-context.mjs','d672069f85001ebb05ad80387632f900f35778c47f74eeaf72332fe8feef1e09'],
 ['.github/workflows/media-vercel-output-linux.yml','0b54f373e886920e8a1fd8228075fc24061a1b0459b5ead6db999bc87bab8a67']]);
function api(path,method,body){const r=spawnSync('gh',['api',...(method?['--method',method,'--input','-']:[]),path],{input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:2000000,timeout:90000,windowsHide:true});if(r.status!==0)throw Error('GITHUB_API_FAILED');return JSON.parse(r.stdout);}
try{
 const m=JSON.parse(await readFile(join(cache,'vercel-context-publication.json'),'utf8'));
 if(m.repository!==repo||m.branch!==branch||m.base!==base||m.fileCount!==expected.size||m.totalBytes!==7726)throw Error('SCOPE_CHANGED');
 const directory=await realpath(resolve(m.directory));if(!directory.startsWith(cache+sep))throw Error('PATH_INVALID');
 const tree=[];
 for(const item of m.files){const want=expected.get(item.path);if(!want||want!==item.sha256)throw Error('SCOPE_CHANGED');expected.delete(item.path);
  const path=await realpath(join(directory,item.path));if(!path.startsWith(directory+sep))throw Error('PATH_INVALID');
  const bytes=await readFile(path);if(bytes.length!==item.bytes||createHash('sha256').update(bytes).digest('hex')!==want)throw Error('CONTENT_CHANGED');
  tree.push({path:item.path,mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
 }
 if(expected.size||api(`repos/${repo}/git/ref/heads/${branch}`).object.sha!==base)throw Error('BRANCH_CHANGED');
 const head=api(`repos/${repo}/git/commits/${base}`),newTree=api(`repos/${repo}/git/trees`,'POST',{base_tree:head.tree.sha,tree});
 const commit=api(`repos/${repo}/git/commits`,'POST',{message:'ci: compare synthetic Vercel build contexts',tree:newTree.sha,parents:[base]});
 await writeFile(join(cache,'vercel-context-published.json'),JSON.stringify({status:'commit_created',commit:commit.sha,base},null,2)+'\n');
 api(`repos/${repo}/git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});
 const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
 await writeFile(join(cache,'vercel-context-published.json'),JSON.stringify({status:'published',commit:commit.sha,base,main},null,2)+'\n');
 console.log(JSON.stringify({status:'published',commit:commit.sha,main}));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
