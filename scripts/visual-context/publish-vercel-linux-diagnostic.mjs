// Publish only the approved synthetic aggregate-count diagnostic.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVAL_FLAG_REQUIRED');
const repo='zeros-hues/flaneur-v2',branch='codex/media-vercel-output-20261113',base='726736d0627d40801bf188ce19b2cfe7f14a46b7';
function api(path,method,body){
 const r=spawnSync('gh',['api',...(method?['--method',method,'--input','-']:[]),path],{input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:2000000,timeout:90000,windowsHide:true});
 if(r.status!==0)throw Error('GITHUB_API_FAILED');return JSON.parse(r.stdout);
}
try{
 const bytes=await readFile('scripts/visual-context/inspect-vercel-linux-output.mjs');
 if(bytes.length!==1634||createHash('sha256').update(bytes).digest('hex')!=='0615fef55c3755c2f7f59138de0797a4ecacb21b25c3819aa6e9ff4c702cbd5b')throw Error('DIAGNOSTIC_CHANGED');
 if(api(`repos/${repo}/git/ref/heads/${branch}`).object.sha!==base)throw Error('BRANCH_CHANGED');
 const head=api(`repos/${repo}/git/commits/${base}`);
 const tree=api(`repos/${repo}/git/trees`,'POST',{base_tree:head.tree.sha,tree:[{path:'ci/media-qualification/scripts/visual-context/inspect-vercel-linux-output.mjs',mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)}]});
 const commit=api(`repos/${repo}/git/commits`,'POST',{message:'ci: report synthetic output inventory counts',tree:tree.sha,parents:[base]});
 await writeFile(resolve('node_modules/.cache/flaneur/vercel-linux-diagnostic.json'),JSON.stringify({status:'commit_created',commit:commit.sha,base},null,2)+'\n');
 api(`repos/${repo}/git/refs/heads/${branch}`,'PATCH',{sha:commit.sha,force:false});
 const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
 await writeFile(resolve('node_modules/.cache/flaneur/vercel-linux-diagnostic.json'),JSON.stringify({status:'published',commit:commit.sha,base,main},null,2)+'\n');
 console.log(JSON.stringify({status:'published',commit:commit.sha,main}));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
