// Publishes only the exact source payload separately approved by the owner.
// No git working-tree changes, default-branch updates, credentials or database reads.
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative,sep} from 'node:path';
if(process.argv.length!==3||process.argv[2]!=='--publish-approved')throw Error('APPROVED_PUBLICATION_FLAG_REQUIRED');
const root=process.cwd(),repo='zeros-hues/flaneur-v2',branch='codex/media-linux-qualification-20261112';
const cache=resolve('node_modules/.cache/flaneur');
function api(path,body){
  const result=spawnSync('gh',['api',...(body?['--method','POST','--input','-']:[]),path],{
    input:body?JSON.stringify(body):undefined,encoding:'utf8',maxBuffer:4_000_000,timeout:90000,windowsHide:true});
  if(result.status!==0){const status=/HTTP (\d{3})/.exec(result.stderr??'')?.[1];throw Error(`GITHUB_API_FAILED${status?'_'+status:''}`);}
  return JSON.parse(result.stdout);
}
try{
  const manifest=JSON.parse(await readFile(join(cache,'linux-publication-current.json'),'utf8'));
  if(manifest.repository!==repo||manifest.branch!==branch||manifest.fileCount!==50||manifest.totalBytes!==285664)throw Error('PUBLICATION_SCOPE_CHANGED');
  const directory=await realpath(resolve(manifest.directory));
  if(!directory.startsWith(cache+sep))throw Error('PUBLICATION_DIRECTORY_INVALID');
  const tree=[];
  for(const file of manifest.files){
    if(!['.github/workflows/media-linux-qualification.yml','vercel.json'].includes(file.path)&&!file.path.startsWith('ci/media-qualification/'))throw Error('PUBLICATION_PATH_INVALID');
    const source=await realpath(join(directory,file.path));if(!source.startsWith(directory+sep))throw Error('PUBLICATION_PATH_INVALID');
    const bytes=await readFile(source);
    if(bytes.length!==file.bytes||createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw Error('PUBLICATION_CONTENT_CHANGED');
    tree.push({path:file.path,mode:'100644',type:'blob',content:new TextDecoder('utf-8',{fatal:true}).decode(bytes)});
  }
  const existing=api(`repos/${repo}/git/matching-refs/heads/${branch}`);
  if(existing.some(row=>row.ref===`refs/heads/${branch}`))throw Error('QUALIFICATION_BRANCH_ALREADY_EXISTS');
  const base=api(`repos/${repo}/git/ref/heads/main`).object.sha;
  const commit=api(`repos/${repo}/git/commits/${base}`);
  const createdTree=api(`repos/${repo}/git/trees`,{base_tree:commit.tree.sha,tree});
  const createdCommit=api(`repos/${repo}/git/commits`,{
    message:'ci: isolated synthetic Linux media qualification (no deployment)',tree:createdTree.sha,parents:[base]});
  await writeFile(join(cache,'linux-publication-published.json'),JSON.stringify({status:'commit_created',repository:repo,branch,
    commit:createdCommit.sha,parentMain:base,fileCount:tree.length,approvedSourceBytes:manifest.totalBytes},null,2)+'\n');
  api(`repos/${repo}/git/refs`,{ref:`refs/heads/${branch}`,sha:createdCommit.sha});
  const main=api(`repos/${repo}/git/ref/heads/main`).object.sha;
  if(main!==base)throw Error('MAIN_CHANGED_DURING_PUBLICATION');
  const report={status:'published',repository:repo,branch,commit:createdCommit.sha,parentMain:base,
    fileCount:tree.length,approvedSourceBytes:manifest.totalBytes,mainUnchanged:true};
  await writeFile(join(cache,'linux-publication-published.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}catch(error){console.error(JSON.stringify({status:'failed',code:/^[A-Z0-9_]+$/.test(error.message)?error.message:'PUBLICATION_FAILED'}));process.exitCode=1;}
