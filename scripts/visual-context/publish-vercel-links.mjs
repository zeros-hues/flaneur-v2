// Publish only the specifically approved synthetic link-inspection changes.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,sep} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVAL_FLAG_REQUIRED');
const cache=resolve('node_modules/.cache/flaneur'),repo='zeros-hues/flaneur-v2',branch='codex/media-vercel-output-20261113',base='34d9aedd0d7e751cd2603c10d8e24bc3e306230a';
const expected=new Map([
 ['ci/media-qualification/scripts/visual-context/inspect-output-links.mjs','d0e7a2128e7d2e41241f05ec00c34941bd66d79d6d032559157691eae57c6f0a'],
 ['ci/media-qualification/scripts/visual-context/inspect-output-links.test.mjs','be530120a60727684412a4b1106329f4fc82319a1ec0d216dec601adcb3fc517'],
 ['ci/media-qualification/scripts/visual-context/inspect-vercel-linux-output.mjs','8ccca330e8c6bdfcf93a2e717523b90bf75d8a0b29d2f033d92a61b225130488'],
 ['.github/workflows/media-vercel-output-linux.yml','d8b55515d65315f79227268928482f6842618823f9de93849e7df77980fc17d8']]);
function api(path,method,body){const r=spawnSync('gh',['api',...(method?['--method',method,'--input','-']:[]),path],{input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:2000000,timeout:90000,windowsHide:true});if(r.status!==0)throw Error('GITHUB_API_FAILED');return JSON.parse(r.stdout);}
try{
 const m=JSON.parse(await readFile(join(cache,'vercel-links-publication.json'),'utf8'));
 if(m.repository!==repo||m.branch!==branch||m.base!==base||m.fileCount!==expected.size||m.totalBytes!==7600)throw Error('SCOPE_CHANGED');
 const directory=await realpath(resolve(m.directory));if(!directory.startsWith(cache+sep))throw Error('PATH_INVALID');
 const tree=[];
 for(const item of m.files){const want=expected.get(item.path);if(!want||want!==item.sha256)throw Error('SCOPE_CHANGED');expected.delete(item.path);
  const path=await realpath(join(directory,item.path));if(!path.startsWith(directory+sep))throw Error('PATH_INVALID');
  const bytes=await readFile(path);if(bytes.length!==item.bytes||createHash('sha256').update(bytes).digest('hex')!==want)throw Error('CONTENT_CHANGED');
  tree.push({path:item.path,mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
 }
 if(expected.size||api(`repos/${repo}/git/ref/heads/${branch}`).object.sha!==base)throw Error('BRANCH_CHANGED');
 const head=api(`repos/${repo}/git/commits/${base}`),newTree=api(`repos/${repo}/git/trees`,'POST',{base_tree:head.tree.sha,tree});
 const commit=api(`repos/${repo}/git/commits`,'POST',{message:'ci: inspect synthetic output link boundaries',tree:newTree.sha,parents:[base]});
 await writeFile(join(cache,'vercel-links-published.json'),JSON.stringify({status:'commit_created',commit:commit.sha,base},null,2)+'\n');
 api(`repos/${repo}/git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});
 const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
 await writeFile(join(cache,'vercel-links-published.json'),JSON.stringify({status:'published',commit:commit.sha,base,main},null,2)+'\n');
 console.log(JSON.stringify({status:'published',commit:commit.sha,main}));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
