// Isolated Next route-trace acceptance. Never imports production routes or reads .env.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,mkdtemp,cp,rename,rm,realpath,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import sharp from 'sharp';
import {stageDecoderPackage} from './package-decoder.mjs';
import {decoderDeploymentFiles,assertDecoderDeploymentTrace} from './deployment-trace.mjs';
if(process.argv.length!==2&&!(process.argv.length===3&&process.argv[2]==='--webpack'))throw Error('DECODER_DEPLOY_ARGUMENTS_INVALID');
const bundler=process.argv[2]==='--webpack'?'webpack':'turbopack';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),require=createRequire(join(root,'package.json'));
const cache=join(root,'node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
const project=await mkdtemp(join(cache,'decoder-next-lab-'));
const temporary=await mkdtemp(join(tmpdir(),'flaneur-decoder-deploy-'));
const deployed=join(temporary,'deployment');await mkdir(deployed);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const inside=(base,file)=>{const rel=relative(base,file);return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);};
const env={NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',TZ:'UTC'};
for(const name of ['SystemRoot','WINDIR','PATH','TEMP','TMP','LANG'])if(process.env[name])env[name]=process.env[name];
function run(args,cwd,timeoutMs=15000){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,args,{cwd,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='',failure;
    const timer=setTimeout(()=>{failure=Error('DECODER_DEPLOY_PROCESS_TIMEOUT');child.kill('SIGKILL');},timeoutMs);
    child.on('error',()=>{failure=Error('DECODER_DEPLOY_PROCESS_FAILED');});
    for(const [stream,key] of [[child.stdout,'out'],[child.stderr,'err']])stream.on('data',chunk=>{
      if(key==='out')stdout+=chunk.toString();else stderr+=chunk.toString();
      if(stdout.length+stderr.length>2_000_000){failure=Error('DECODER_DEPLOY_OUTPUT_LIMIT');child.kill('SIGKILL');}
    });
    child.on('close',code=>{clearTimeout(timer);if(failure)reject(failure);else resolve({code,stdout,stderr});});
  });
}
const checks=[];let stage='prepare',report;
async function check(name,work){await work();checks.push({name,passed:true});console.log(JSON.stringify({check:name,passed:true}));}
try{
  const privateRoot=join(project,'private');await mkdir(privateRoot);
  // Keep executable assets in a dedicated namespace with no owner-data siblings.
  // Turbopack may conservatively trace an asset's parent directory.
  const runtimeRoot=join(project,'decoder-runtime');await mkdir(runtimeRoot);
  const artifact=await stageDecoderPackage(join(runtimeRoot,'package'));
  await writeFile(join(privateRoot,'unrelated.txt'),'Synthetic file: must not be traced.');
  await mkdir(join(privateRoot,'unrelated'));
  await writeFile(join(privateRoot,'unrelated','.env'),'Synthetic sentinel only, not application configuration.');
  await mkdir(join(project,'app/api/synthetic-decoder'),{recursive:true});
  await mkdir(join(project,'app/api/control'),{recursive:true});
  await writeFile(join(project,'package.json'),JSON.stringify({name:'flaneur-decoder-trace-lab',version:'0.0.0',private:true}));
  await writeFile(join(project,'app/layout.js'),"import {createElement as h} from 'react';export default function Layout({children}){return h('html',null,h('body',null,children))}");
  await writeFile(join(project,'app/page.js'),"import {createElement as h} from 'react';export default function Page(){return h('p',null,'Synthetic decoder trace fixture')}");
  const bundled=await build({entryPoints:[join(root,'lib/media/decoder-package.ts')],bundle:true,write:false,platform:'node',format:'esm',packages:'external'});
  await writeFile(join(project,'decoder-parent.mjs'),bundled.outputFiles[0].contents);
  const png=await sharp({create:{width:32,height:24,channels:3,background:'#446677'}}).png().toBuffer();
  const jpeg=await sharp({create:{width:32,height:24,channels:3,background:'#446677'}}).jpeg({progressive:true}).toBuffer();
  await writeFile(join(project,'app/api/synthetic-decoder/route.js'),`
import {resolve} from 'node:path';import {pathToFileURL} from 'node:url';
import {createPackagedMediaDecoder} from '../../../decoder-parent.mjs';
export const runtime='nodejs';export const dynamic='force-dynamic';let decoder;
export async function POST(){
  const decode=await (decoder??=createPackagedMediaDecoder(pathToFileURL(resolve(process.cwd(),'decoder-runtime/package')),${JSON.stringify(artifact.manifestHash)}));
  const results=[];
  for(const [encoded,mime] of ${JSON.stringify([[png.toString('base64'),'image/png'],[jpeg.toString('base64'),'image/jpeg']])}){
    const result=await decode(Buffer.from(encoded,'base64'),mime);results.push(result.decoded);
  }
  return Response.json({synthetic:true,results});
}`);
  await writeFile(join(project,'app/api/control/route.js'),"export function GET(){return Response.json({synthetic:true})}");
  await writeFile(join(project,'next.config.mjs'),`export default ${JSON.stringify({
    outputFileTracingRoot:root,turbopack:{root},
    outputFileTracingIncludes:{'/api/synthetic-decoder':['./decoder-runtime/package/**/*']},
    outputFileTracingExcludes:{'/api/synthetic-decoder':['./private/**/*','./app/**/*','./decoder-parent.mjs','./next.config.mjs','./.env*']},
    experimental:{cpus:1},
  })};\n`);
  stage='next-build';console.log(JSON.stringify({stage,status:'running',productionApp:false}));
  const built=await run([require.resolve('next/dist/bin/next'),'build',project,...(bundler==='webpack'?['--webpack']:[])],project,180000);
  await writeFile(join(project,'build.log'),built.stdout+built.stderr);
  assert.equal(built.code,0,'DECODER_FIXTURE_BUILD_FAILED; inspect ignored fixture build.log');
  const route=join(project,'.next/server/app/api/synthetic-decoder/route.js');
  const trace=JSON.parse(await readFile(route+'.nft.json','utf8'));
  const files=new Set([route,...trace.files.map(path=>resolve(dirname(route),path))]);
  const manifest=JSON.parse(await readFile(join(artifact.directory,'decoder-manifest.json'),'utf8'));
  await check('Next route trace includes every worker/native/manifest asset',async()=>{
    for(const file of ['decoder-manifest.json',...manifest.files.map(item=>item.path)])assert.ok(files.has(resolve(artifact.directory,file)),`trace asset missing: ${file}`);
  });
  const projection=decoderDeploymentFiles({repository:root,project,artifact:artifact.directory,
    assetPaths:['decoder-manifest.json',...manifest.files.map(item=>item.path)],files});
  await check('raw Next route trace passes strict deployment gate with zero excluded private/source files',async()=>{
    const boundary={repository:root,project,artifact:artifact.directory,
      assetPaths:['decoder-manifest.json',...manifest.files.map(item=>item.path)]};
    assert.throws(()=>assertDecoderDeploymentTrace({...boundary,files:[...files,join(privateRoot,'unrelated.txt')]}),/MEDIA_TRACE_PRIVATE_OR_SOURCE_INCLUDED/);
    assert.throws(()=>assertDecoderDeploymentTrace({...boundary,files:[...files,join(privateRoot,'unrelated','.env')]}),/MEDIA_TRACE_PRIVATE_OR_SOURCE_INCLUDED/);
    assert.equal(projection.excluded.size,0,`unexpected raw trace exclusions: ${[...projection.excluded].join(', ')}`);
    assert.deepEqual(assertDecoderDeploymentTrace({...boundary,files}),projection.selected);
    assert.equal(projection.selected.has(join(privateRoot,'unrelated.txt')),false);
    assert.equal(projection.selected.has(join(privateRoot,'unrelated','.env')),false);
    const control=join(project,'.next/server/app/api/control/route.js');
    const controlTrace=JSON.parse(await readFile(control+'.nft.json','utf8'));
    assert.equal(controlTrace.files.some(path=>inside(artifact.directory,resolve(dirname(control),path))),false);
    assert.equal([...projection.selected].some(file=>/^[.]env(?:[.]|$)/.test(file.split(sep).at(-1))),false);
    assert.equal([...projection.selected].some(file=>inside(privateRoot,file)),false);
    const expectedAssets=new Set(['decoder-manifest.json',...manifest.files.map(item=>item.path)].map(path=>resolve(artifact.directory,path)));
    assert.equal([...files].some(file=>inside(runtimeRoot,file)&&!expectedAssets.has(file)),false);
  });
  stage='trace-copy';
  await writeFile(join(project,'deployment-manifest.json'),JSON.stringify({version:1,
    entrypoint:relative(root,route).split(sep).join('/'),artifactManifestHash:artifact.manifestHash,
    files:[...projection.selected].map(file=>relative(root,file).split(sep).join('/')).sort(),
    excludedProjectFiles:projection.excluded.size},null,2)+'\n');
  for(const source of projection.selected){
    assert.ok(inside(root,source),'TRACE_OUTSIDE_REPOSITORY');
    const actual=await realpath(source);assert.ok(inside(root,actual),'TRACE_SYMLINK_ESCAPE');
    assert.ok((await lstat(actual)).isFile(),'TRACE_NOT_FILE');
    const output=resolve(deployed,relative(root,source));assert.ok(inside(deployed,output),'TRACE_OUTPUT_ESCAPE');
    await mkdir(dirname(output),{recursive:true});await cp(actual,output,{errorOnExist:true,force:false});
  }
  const deployedProject=resolve(deployed,relative(root,project)),deployedRoute=resolve(deployed,relative(root,route));
  const smoke=join(temporary,'smoke.cjs');
  await writeFile(smoke,`(async()=>{try{const m=require(${JSON.stringify(deployedRoute)});const response=await m.routeModule.userland.POST(new Request('https://fixture.invalid/api/synthetic-decoder',{method:'POST'}));console.log(JSON.stringify({status:response.status,...await response.json()}));}catch{console.log(JSON.stringify({status:503,code:'synthetic_decode_failed'}));process.exitCode=1;}})();`);
  stage='relocated-smoke';
  const first=await run([smoke],deployedProject);
  await check('compiled Next route decodes PNG/JPEG from trace-only relocated deployment',async()=>{
    assert.equal(first.code,0);const output=JSON.parse(first.stdout.trim());assert.equal(output.status,200);assert.equal(output.synthetic,true);
    assert.deepEqual(output.results.map(row=>[row.mime,row.width,row.height,row.byteHash]),
      [['image/png',32,24,sha(png)],['image/jpeg',32,24,sha(jpeg)]]);
  });
  const native=manifest.files.find(file=>file.path.endsWith('.node')).path;
  const nativeFile=join(deployedProject,'decoder-runtime/package',native),held=join(temporary,'held-native');
  await check('missing traced native binary fails closed without source-repository fallback',async()=>{
    assert.ok(inside(deployed,nativeFile));await rename(nativeFile,held);
    try{const missing=await run([smoke],deployedProject);assert.equal(missing.code,1);assert.equal(JSON.parse(missing.stdout.trim()).status,503);}
    finally{await rename(held,nativeFile);}
  });
  await check('restored trace-only deployment remains reusable',async()=>{const restored=await run([smoke],deployedProject);assert.equal(restored.code,0);});
  report={stage:'NEXT_DECODER_TRACE_SYNTHETIC_ONLY',recordedAt:new Date().toISOString(),nextVersion:require('next/package.json').version,
    bundler,platform:process.platform,arch:process.arch,nodeVersion:process.versions.node,nodeAbi:process.versions.modules,
    artifactManifestHash:artifact.manifestHash,artifactFiles:artifact.fileCount,tracedFiles:files.size,
    deployedFiles:projection.selected.size,excludedProjectFiles:projection.excluded.size,
    rawTracePrivateFilesObserved:[...files].filter(file=>inside(privateRoot,file)).length,
    packaging:'explicit compiled-code/dependency/verified-asset manifest; not default Vercel packaging',
    checksPassed:checks.length,checksFailed:0,tests:checks,productionAppChanged:false,productionRoutesEnabled:false,
    linuxOrVercelValidated:false,appDatabaseAccess:false,providerCalls:0,realImages:0};
  await writeFile(join(cache,'decoder-deployment-results.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}catch(error){console.error(JSON.stringify({status:'failed',stage,code:error.message}));process.exitCode=1;}
finally{
  // All recursive cleanup is limited to this run's verified owned temporary root.
  const target=resolve(temporary),parent=resolve(tmpdir());
  if(dirname(target)===parent&&target.startsWith(join(parent,'flaneur-decoder-deploy-')))await rm(target,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
  // Keep the ignored fixture and build.log for trace inspection; no production tree cleanup.
}
