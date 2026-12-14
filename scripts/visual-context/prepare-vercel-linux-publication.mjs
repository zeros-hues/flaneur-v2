// Prepare, but do not publish, a public synthetic-only Linux CI payload.
import {readFile,writeFile,mkdir,mkdtemp,lstat,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,relative,sep} from 'node:path';
const root=process.cwd(),cache=resolve('node_modules/.cache/flaneur');
const previous=JSON.parse(await readFile(join(cache,'linux-publication-current.json'),'utf8'));
const base=await realpath(resolve(previous.directory));if(!base.startsWith(cache+sep))throw Error('BASE_PATH_INVALID');
const branch='codex/media-vercel-output-20261113',out=await mkdtemp(join(cache,'vercel-linux-publication-')),files=[];
async function put(path,bytes){
 if(!/^[A-Za-z0-9_./-]+$/.test(path)||path.split('/').some(x=>!x||x==='..'||x==='.'))throw Error('PATH_INVALID');
 const text=bytes.toString('utf8');if(/postgres(?:ql)?:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAIza[A-Za-z0-9_-]{30,}/.test(text))throw Error('SOURCE_REVIEW_REQUIRED');
 const dest=join(out,path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,bytes,{flag:'wx'});
 files.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const item of previous.files){
 if(!item.path.startsWith('ci/media-qualification/'))continue;
 const file=await realpath(join(base,item.path));if(!file.startsWith(base+sep)||!(await lstat(file)).isFile())throw Error('BASE_FILE_INVALID');
 const bytes=await readFile(file);if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw Error('BASE_FILE_CHANGED');
 await put(item.path,bytes);
}
for(const name of ['prepare-vercel-smoke.mjs','prepare-vercel-linux-build.mjs','inspect-vercel-linux-output.mjs','vercel-output-gate.mjs','vercel-output-gate.test.mjs'])
 await put('ci/media-qualification/scripts/visual-context/'+name,await readFile(join(root,'scripts/visual-context',name)));
let workflow=await readFile(join(root,'.github/workflows/media-vercel-output-linux.yml'),'utf8');
workflow=workflow.replace('on:\n  workflow_dispatch:',`on:\n  push:\n    branches:\n      - '${branch}'\n  workflow_dispatch:`);
await put('.github/workflows/media-vercel-output-linux.yml',Buffer.from(workflow));
await put('vercel.json',Buffer.from(JSON.stringify({framework:'nextjs',git:{deploymentEnabled:{[branch]:false}}},null,2)+'\n'));
files.sort((a,b)=>a.path.localeCompare(b.path));
const manifest={version:1,repository:'zeros-hues/flaneur-v2',repositoryIsPublic:true,branch,
 directory:relative(root,out).split(sep).join('/'),files,fileCount:files.length,totalBytes:files.reduce((n,x)=>n+x.bytes,0),
 credentialsIncluded:false,realCapturesIncluded:false,databaseContentsIncluded:false,remotePublicationPerformed:false};
await writeFile(join(cache,'vercel-linux-publication-current.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({status:'prepared',branch,fileCount:manifest.fileCount,totalBytes:manifest.totalBytes,remotePublicationPerformed:false}));
