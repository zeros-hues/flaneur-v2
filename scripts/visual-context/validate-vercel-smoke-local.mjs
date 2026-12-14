// Validate the generated fixture locally; this does not establish Vercel compatibility.
import {readFile,realpath,stat,writeFile,readdir} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

const cache=resolve('node_modules/.cache/flaneur');
const manifest=JSON.parse(await readFile(join(cache,'vercel-smoke-current.json'),'utf8'));
const client=JSON.parse(await readFile(join(cache,'vercel-smoke-client.json'),'utf8'));
if(client.directory!==manifest.directory)throw Error('FIXTURE_MISMATCH');
const root=await realpath(resolve(manifest.directory));
if(!root.startsWith(await realpath(cache)+sep))throw Error('FIXTURE_PATH_INVALID');
const packageFile=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const packageLock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
if(packageFile.dependencies?.['flaneur-v2']||Object.values(packageLock.packages).some(x=>x.link))throw Error('FIXTURE_LOCAL_DEPENDENCY_INVALID');
process.chdir(root);
const trace=JSON.parse(await readFile('.next/server/app/api/probe/route.js.nft.json','utf8'));
let traced=0;
for(const file of trace.files){
  const resolved=await realpath(resolve('.next/server/app/api/probe',file));
  const rel=relative(root,resolved);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)||rel.split(sep).some(x=>x.startsWith('.env')))throw Error('TRACE_OUTSIDE_SYNTHETIC_PROJECT');
  traced++;
}
const require=createRequire(import.meta.url);
const route=require(join(root,'.next/server/app/api/probe/route.js')).routeModule.userland;
process.env.VERCEL='1'; // Local simulation only.
async function check(name,key,expected){
  const response=await route.GET(new Request('https://synthetic.invalid/api/probe?case='+name,{headers:key?{'x-smoke-key':key}:{}}));
  if(response.status!==expected)throw Error(`LOCAL_CASE_${name}_${response.status}_EXPECTED_${expected}`);
  return response.json();
}
await check('runtime',null,401);
await check('runtime','wrong',401);
await check('unknown',client.accessKey,400);
await check('runtime',client.accessKey,200);
for(const name of ['png','jpeg','maximum']){
  const result=await check(name,client.accessKey,200);
  if(result.case!==name||!result.decoded)throw Error('LOCAL_DECODE_INVALID');
}
await check('invalid',client.accessKey,422);
for(const file of manifest.files){
  const path=resolve(root,file.path),rel=relative(root,path);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)||(await realpath(path))!==path)throw Error('MANIFEST_PATH_INVALID');
  const data=await readFile(path);
  if(data.includes(client.accessKey))throw Error('PROBE_KEY_IN_SOURCE');
  file.bytes=(await stat(path)).size;file.sha256=createHash('sha256').update(data).digest('hex');
}
const allowed=new Set(manifest.files.map(x=>x.path));
async function verifySources(dir=''){
  for(const entry of await readdir(join(root,dir),{withFileTypes:true})){
    const path=[dir,entry.name].filter(Boolean).join('/');
    if(!dir&&['node_modules','.next','decoder-runtime','decoder-parent.mjs'].includes(entry.name))continue;
    if(entry.isDirectory())await verifySources(path);
    else if(!entry.isFile()||!allowed.has(path))throw Error('UNREVIEWED_FIXTURE_SOURCE');
  }
}
await verifySources();
manifest.localValidation={build:'passed',checks:8,tracedFiles:traced,host:'windows-simulation',vercelValidated:false};
manifest.preparedOn=new Date().toISOString();
await writeFile(join(cache,'vercel-smoke-current.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({status:'passed',checks:8,tracedFiles:traced,vercelValidated:false}));
