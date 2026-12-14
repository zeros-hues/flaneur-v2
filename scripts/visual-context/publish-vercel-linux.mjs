// Publish only the separately owner-approved synthetic CI payload.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,sep} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVAL_FLAG_REQUIRED');
const repo='zeros-hues/flaneur-v2',branch='codex/media-vercel-output-20261113',cache=resolve('node_modules/.cache/flaneur');
function api(path,body){
 const r=spawnSync('gh',['api',...(body?['--method','POST','--input','-']:[]),path],{input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:4000000,timeout:90000,windowsHide:true});
 if(r.status!==0)throw Error('GITHUB_API_FAILED');return JSON.parse(r.stdout);
}
try{
 const m=JSON.parse(await readFile(join(cache,'vercel-linux-publication-current.json'),'utf8'));
 if(m.repository!==repo||m.branch!==branch||m.fileCount!==55||m.totalBytes!==301860)throw Error('PUBLICATION_SCOPE_CHANGED');
 const directory=await realpath(resolve(m.directory));if(!directory.startsWith(cache+sep))throw Error('DIRECTORY_INVALID');
 const tree=[];
 for(const item of m.files){
  if(!['.github/workflows/media-vercel-output-linux.yml','vercel.json'].includes(item.path)&&!item.path.startsWith('ci/media-qualification/'))throw Error('PATH_INVALID');
  const file=await realpath(join(directory,item.path));if(!file.startsWith(directory+sep))throw Error('PATH_INVALID');
  const bytes=await readFile(file);if(bytes.length!==item.bytes||createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw Error('CONTENT_CHANGED');
  tree.push({path:item.path,mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
 }
 if(api(`repos/${repo}/git/matching-refs/heads/${branch}`).some(x=>x.ref===`refs/heads/${branch}`))throw Error('BRANCH_EXISTS');
 const base=api(`repos/${repo}/git/ref/heads/main`).object.sha,baseCommit=api(`repos/${repo}/git/commits/${base}`);
 const resultTree=api(`repos/${repo}/git/trees`,{base_tree:baseCommit.tree.sha,tree});
 const commit=api(`repos/${repo}/git/commits`,{message:'ci: inspect synthetic Vercel output on Linux',tree:resultTree.sha,parents:[base]});
 await writeFile(join(cache,'vercel-linux-published.json'),JSON.stringify({status:'commit_created',commit:commit.sha,branch,base},null,2)+'\n');
 api(`repos/${repo}/git/refs`,{ref:`refs/heads/${branch}`,sha:commit.sha});
 const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
 await writeFile(join(cache,'vercel-linux-published.json'),JSON.stringify({status:'published',commit:commit.sha,branch,base,mainUnchanged:main===base},null,2)+'\n');
 console.log(JSON.stringify({status:'published',commit:commit.sha,branch,mainUnchanged:main===base}));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
