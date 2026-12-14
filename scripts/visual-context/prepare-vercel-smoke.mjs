// Prepare a separate, synthetic-only Vercel project. No upload, login or deployment.
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {resolve,dirname,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import sharp from 'sharp';
if(process.argv.length!==2)throw Error('SMOKE_ARGUMENTS_INVALID');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),cache=join(root,'node_modules/.cache/flaneur');
await mkdir(cache,{recursive:true});const project=await mkdtemp(join(cache,'vercel-smoke-'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=[];
async function put(path,bytes){
  bytes=typeof bytes==='string'?Buffer.from(bytes):bytes;
  await mkdir(dirname(join(project,path)),{recursive:true});await writeFile(join(project,path),bytes,{flag:'wx'});
  files.push({path,bytes:bytes.length,sha256:sha(bytes)});
}
const trace=await build({entryPoints:[join(root,'lib/media/decoder-package.ts')],bundle:true,write:false,
  platform:'node',format:'esm',packages:'external',metafile:true});
for(const file of Object.keys(trace.metafile.inputs)){
  const path=relative(root,resolve(file)).split(sep).join('/');
  if(!path.startsWith('lib/'))throw Error('SMOKE_SOURCE_INVALID');await put(path,await readFile(join(root,path)));
}
for(const path of ['lib/media/decoder-worker.mjs','lib/media/decoder-bytes.mjs','scripts/visual-context/package-decoder.mjs'])
  await put(path,await readFile(join(root,path)));
const fixtures={};
for(const [name,width,height,format] of [['png',32,24,'png'],['jpeg',32,24,'jpeg'],['maximum',4000,4000,'png']]){
  const image=sharp({create:{width,height,channels:3,background:'#446677'}});
  const bytes=await (format==='jpeg'?image.jpeg({progressive:true}):image.png()).toBuffer();
  fixtures[name]={encoded:bytes.toString('base64'),mime:'image/'+format,width,height,byteHash:sha(bytes),byteLength:bytes.length};
}
fixtures.invalid={encoded:Buffer.from('<svg>synthetic rejected fixture</svg>').toString('base64'),mime:'image/png'};
await put('probe-fixtures.json',JSON.stringify(fixtures));
const accessKey=randomBytes(32).toString('base64url'),expiresAt=new Date(Date.now()+24*3600_000).toISOString();
await put('probe-policy.json',JSON.stringify({version:1,accessDigest:sha(accessKey),expiresAt},null,2)+'\n');
await put('app/layout.js',"import {createElement as h} from 'react';export default function Layout({children}){return h('html',null,h('body',null,children))}\n");
await put('app/page.js',"import {createElement as h} from 'react';export default function Page(){return h('p',null,'Isolated synthetic native-runtime probe. No notebook data.')}\n");
await put('app/api/probe/route.js',`
import {createHash,timingSafeEqual} from 'node:crypto';import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
import {createPackagedMediaDecoder} from '../../../decoder-parent.mjs';
import binding from '../../../decoder-runtime/binding.json';import policy from '../../../probe-policy.json';import fixtures from '../../../probe-fixtures.json';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
let decoder;const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
export async function GET(request){
  const key=request.headers.get('x-smoke-key')??'';
  if(key.length>256||!timingSafeEqual(createHash('sha256').update(key).digest(),Buffer.from(policy.accessDigest,'hex')))return reply({error:'unauthorised'},401);
  if(Date.now()>Date.parse(policy.expiresAt))return reply({error:'probe_expired'},410);
  const chosen=new URL(request.url).searchParams.get('case');
  const metadata={probe:'synthetic-native-host-v1',platform:process.platform,arch:process.arch,nodeVersion:process.versions.node,nodeAbi:process.versions.modules,
    vercel:process.env.VERCEL==='1',deploymentTarget:process.env.VERCEL_ENV??null,artifactManifestHash:binding.manifestHash};
  if(!metadata.vercel)return reply({error:'vercel_runtime_required'},503);
  if(chosen==='runtime')return reply(metadata);
  if(!Object.hasOwn(fixtures,chosen??''))return reply({error:'unknown_fixture'},400);
  try{
    decoder??=createPackagedMediaDecoder(pathToFileURL(resolve(process.cwd(),'decoder-runtime/package')),binding.manifestHash).catch(error=>{decoder=undefined;throw error;});
    const decode=await decoder,f=fixtures[chosen],result=await decode(Buffer.from(f.encoded,'base64'),f.mime);
    return reply({...metadata,case:chosen,decoded:result.decoded,metrics:result.metrics});
  }catch(error){return reply({...metadata,case:chosen,error:error?.code==='media_decode_rejected'?'fixture_rejected':'native_probe_failed'},error?.code==='media_decode_rejected'?422:503);}
}
`);
await put('build-smoke.mjs',`
import {mkdir,rm,realpath,lstat,writeFile} from 'node:fs/promises';import {resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {build} from 'esbuild';import {stageDecoderPackage} from './scripts/visual-context/package-decoder.mjs';
const root=await realpath(process.cwd()),parent=resolve(root,'decoder-runtime'),target=resolve(parent,'package');
await mkdir(parent,{recursive:true});
if(await realpath(parent)!==parent||dirname(target)!==parent)throw Error('GENERATED_PACKAGE_PATH_INVALID');
try{const actual=await realpath(target),rel=relative(parent,actual);if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep)||(await lstat(target)).isSymbolicLink())throw Error('GENERATED_PACKAGE_PATH_INVALID');await rm(target,{recursive:true,force:true});}catch(error){if(error.code!=='ENOENT')throw error;}
const artifact=await stageDecoderPackage(target);
await writeFile(resolve(parent,'binding.json'),JSON.stringify({manifestHash:artifact.manifestHash}));
const bundled=await build({entryPoints:['lib/media/decoder-package.ts'],bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
await writeFile(resolve(root,'decoder-parent.mjs'),bundled.outputFiles[0].contents);
console.log(JSON.stringify({stage:'synthetic-host-build',platform:process.platform,nodeAbi:process.versions.modules,files:artifact.fileCount,artifactManifestHash:artifact.manifestHash}));
`);
await put('next.config.mjs',`export default {
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  outputFileTracingIncludes: { '/api/probe': ['./decoder-runtime/package/**/*', './decoder-runtime/binding.json'] },
  outputFileTracingExcludes: { '/api/probe': ['./app/**/*', './lib/**/*', './scripts/**/*', './build-smoke.mjs', './decoder-parent.mjs', './next.config.mjs', './package-lock.json', './vercel.json', './probe-fixtures.json', './probe-policy.json', './.env*'] },
  experimental: { cpus: 1 },
};\n`);
await put('vercel.json',JSON.stringify({framework:'nextjs',buildCommand:'npm run build',installCommand:'npm ci --include=dev --include=optional --ignore-scripts --no-audit --no-fund'},null,2)+'\n');
await put('.gitignore','node_modules/\n.next/\ndecoder-runtime/\ndecoder-parent.mjs\n.vercel/\n.env*\n');
// Do not ignore decoder-runtime/ in .vercelignore: Vercel CLI's prebuilt filePathMap
// upload excludes non-exempt .vercelignore matches (only node_modules and .next are exempt).
await put('.vercelignore','node_modules/\n.next/\n.git/\n.env*\n');
const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
const dependencies=Object.fromEntries(['next','react','react-dom','sharp','zod'].map(name=>[name,lock.packages['node_modules/'+name].version]));
const devDependencies={esbuild:lock.packages['node_modules/esbuild'].version};
const pkg={name:'flaneur-media-runtime-smoke',version:'0.0.0',private:true,engines:{node:'22.x'},scripts:{build:'node build-smoke.mjs && next build'},dependencies,devDependencies};
lock.name=pkg.name;lock.version=pkg.version;lock.packages['']={name:pkg.name,version:pkg.version,engines:pkg.engines,dependencies,devDependencies};
await put('package.json',JSON.stringify(pkg,null,2)+'\n');await put('package-lock.json',JSON.stringify(lock,null,2)+'\n');
const manifest={version:1,preparedOn:new Date().toISOString(),directory:relative(root,project).split(sep).join('/'),
  suggestedProjectName:'flaneur-media-runtime-smoke',files,fileCount:files.length,expiresAt,
  cases:['runtime','png','jpeg','maximum','invalid'],acceptsArbitraryImages:false,applicationDatabaseAccess:false,providerCalls:false,
  productionAppChanged:false,remoteDeploymentPerformed:false};
await writeFile(join(cache,'vercel-smoke-current.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(join(cache,'vercel-smoke-client.json'),JSON.stringify({directory:manifest.directory,accessKey,expiresAt},null,2)+'\n',{mode:0o600});
console.log(JSON.stringify({status:'prepared',directory:manifest.directory,fileCount:files.length,expiresAt,remoteDeploymentPerformed:false}));
