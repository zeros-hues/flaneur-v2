// Prepare an exact source-only CI payload for review. Never publishes or reads credentials.
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,mkdtemp,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
if(process.argv.length!==2)throw Error('PUBLICATION_ARGUMENTS_INVALID');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const branch='codex/media-linux-qualification-20261112';
const scripts=['qualify-linux.mjs','package-decoder.mjs','decoder-deployment.mjs','deployment-trace.mjs','media-fixture.mjs',
  'decoder-package.test.mjs','media-composition.test.mjs','media-owner.test.mjs','capture-enrollment.test.mjs','deployment-trace.test.mjs'];
let entry='';
for(const name of ['media-fixture.mjs','capture-enrollment.test.mjs']){
  const text=await readFile(join(root,'scripts/visual-context',name),'utf8');
  const exports=text.match(/contents:\s*`([\s\S]*?)`/);if(!exports)throw Error('PUBLICATION_ENTRY_INVALID');entry+=exports[1]+'\n';
}
const traced=await build({stdin:{contents:entry,resolveDir:root},bundle:true,write:false,metafile:true,platform:'node',format:'esm',packages:'external'});
const sources=[...Object.keys(traced.metafile.inputs).filter(path=>path!=='<stdin>'),
  'lib/media/decoder-worker.mjs','lib/media/decoder-bytes.mjs',...scripts.map(name=>'scripts/visual-context/'+name)];
const cache=join(root,'node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
const output=await mkdtemp(join(cache,'linux-publication-'));const files=[];
async function put(path,bytes){
  if(!/^[A-Za-z0-9_.\/-]+$/.test(path)||path.split('/').some(p=>!p||p==='..'||p==='.'))throw Error('PUBLICATION_PATH_INVALID');
  const text=bytes.toString('utf8');
  if(/postgres(?:ql)?:\/\/|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAIza[A-Za-z0-9_-]{30,}/.test(text))throw Error('PUBLICATION_SOURCE_REVIEW_REQUIRED');
  const target=join(output,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes,{flag:'wx'});
  files.push({path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const file of [...new Set(sources)].sort()){
  if(!file.startsWith('lib/')&&!file.startsWith('scripts/visual-context/'))throw Error('PUBLICATION_UNEXPECTED_SOURCE');
  const source=join(root,file);if(!(await lstat(source)).isFile())throw Error('PUBLICATION_NOT_REGULAR_FILE');
  await put('ci/media-qualification/'+file,await readFile(source));
}
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
pkg.scripts=Object.fromEntries(Object.entries(pkg.scripts).filter(([name])=>['media:package','media:validate-deployment','media:validate-linux'].includes(name)));
await put('ci/media-qualification/package.json',Buffer.from(JSON.stringify(pkg,null,2)+'\n'));
await put('ci/media-qualification/package-lock.json',await readFile(join(root,'package-lock.json')));
let workflow=await readFile(join(root,'.github/workflows/media-linux-qualification.yml'),'utf8');
workflow=workflow.replace('on:\n  workflow_dispatch:',`on:\n  push:\n    branches:\n      - '${branch}'\n  workflow_dispatch:`);
workflow=workflow.replace('    timeout-minutes: 25','    timeout-minutes: 25\n    defaults:\n      run:\n        working-directory: ci/media-qualification');
await put('.github/workflows/media-linux-qualification.yml',Buffer.from(workflow));
const vercel=JSON.parse(await readFile(join(root,'vercel.json'),'utf8'));
vercel.git={...vercel.git,deploymentEnabled:{[branch]:false}};
await put('vercel.json',Buffer.from(JSON.stringify(vercel,null,2)+'\n'));
files.sort((a,b)=>a.path.localeCompare(b.path));
const manifest={version:1,preparedOn:'2026-11-12',repository:'zeros-hues/flaneur-v2',repositoryIsPublic:true,branch,
  sourceRoot:'ci/media-qualification',files,fileCount:files.length,totalBytes:files.reduce((n,file)=>n+file.bytes,0),
  includesCredentials:false,includesCalibrationData:false,includesDatabaseContents:false,mainBranchChanged:false,
  deploymentSuppressedForBranch:true,remotePublicationPerformed:false};
await writeFile(join(output,'PUBLICATION_MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(join(cache,'linux-publication-current.json'),JSON.stringify({directory:relative(root,output).split(sep).join('/'),...manifest},null,2)+'\n');
console.log(JSON.stringify({status:'prepared',directory:relative(root,output).split(sep).join('/'),fileCount:manifest.fileCount,
  totalBytes:manifest.totalBytes,branch,repositoryIsPublic:true,remotePublicationPerformed:false}));
