// Prepare only reviewed synthetic layout-diagnostic files, without publication.
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,dirname,relative,sep} from 'node:path';
const root=process.cwd(),cache=resolve('node_modules/.cache/flaneur'),branch='codex/media-vercel-output-20261113';
const out=await mkdtemp(join(cache,'vercel-layout-publication-')),files=[];
async function put(path,bytes){await mkdir(dirname(join(out,path)),{recursive:true});await writeFile(join(out,path),bytes,{flag:'wx'});files.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
for(const name of ['inspect-vercel-layout.mjs','inspect-vercel-layout.test.mjs','inspect-vercel-linux-output.mjs'])
 await put('ci/media-qualification/scripts/visual-context/'+name,await readFile(join(root,'scripts/visual-context',name)));
let workflow=await readFile('.github/workflows/media-vercel-output-linux.yml','utf8');
workflow=workflow.replace('on:\n  workflow_dispatch:',`on:\n  push:\n    branches:\n      - '${branch}'\n  workflow_dispatch:`);
await put('.github/workflows/media-vercel-output-linux.yml',Buffer.from(workflow));
const m={directory:relative(root,out).split(sep).join('/'),repository:'zeros-hues/flaneur-v2',branch,
 base:'9106eea5c785fbcb6109e95e5f8b395f5326fe0f',files,fileCount:files.length,totalBytes:files.reduce((n,x)=>n+x.bytes,0),remotePublicationPerformed:false};
await writeFile(join(cache,'vercel-layout-publication.json'),JSON.stringify(m,null,2)+'\n');
console.log(JSON.stringify({prepared:true,fileCount:m.fileCount,totalBytes:m.totalBytes,remotePublicationPerformed:false}));
