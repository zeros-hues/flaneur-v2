// Provider-free qualification command. Does not install packages, deploy, or read .env.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(join(root,'package.json')),semver=require('semver');
export function linuxQualificationGate(platform,nodeVersion){
  if(platform!=='linux')return {eligible:false,code:'LINUX_RUNTIME_REQUIRED'};
  if(!semver.valid(nodeVersion)||!semver.satisfies(nodeVersion,'>=20.19.0')||
    !semver.satisfies(nodeVersion,require('next/package.json').engines.node)||
    !semver.satisfies(nodeVersion,require(join(root,'node_modules/sharp/package.json')).engines.node))
    return {eligible:false,code:'SUPPORTED_NODE_RUNTIME_REQUIRED'};
  return {eligible:true,code:'SYNTHETIC_TESTS_REQUIRED'};
}
async function qualify(){
  if(process.argv.length!==2)throw Error('LINUX_QUALIFICATION_ARGUMENTS_INVALID');
  const gate=linuxQualificationGate(process.platform,process.versions.node);
  if(!gate.eligible){console.log(JSON.stringify({status:'not_validated',...gate,platform:process.platform,nodeVersion:process.versions.node,vercelValidated:false}));process.exitCode=2;return;}
  const cache=join(root,'node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
  await rm(join(cache,'linux-qualification-results.json'),{force:true}); // Never leave an old success as this run's evidence.
  const env={NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',TZ:'UTC'};
  for(const key of ['PATH','TEMP','TMP','LANG'])if(process.env[key])env[key]=process.env[key];
  async function run(args,name){
    console.log(JSON.stringify({stage:name,status:'running'}));
    const result=await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,args,{cwd:root,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
      let output='',failure;const stop=code=>{failure??=Error(code);child.kill('SIGKILL');};
      const timer=setTimeout(()=>stop('LINUX_QUALIFICATION_TIMEOUT'),600000);
      child.on('error',()=>stop('LINUX_QUALIFICATION_PROCESS_FAILED'));
      for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{
        output+=data.toString();if(output.length>2_000_000)stop('LINUX_QUALIFICATION_OUTPUT_LIMIT');
      });
      child.on('close',code=>{clearTimeout(timer);if(failure)reject(failure);else resolve({code,output});});
    });
    await writeFile(join(cache,`linux-${name}.log`),result.output);
    if(result.code!==0)throw Error(`LINUX_QUALIFICATION_${name.toUpperCase()}_FAILED`);
  }
  await run(['--test','scripts/visual-context/decoder-package.test.mjs','scripts/visual-context/media-composition.test.mjs',
    'scripts/visual-context/media-owner.test.mjs','scripts/visual-context/capture-enrollment.test.mjs',
    'scripts/visual-context/deployment-trace.test.mjs'],'native-contracts');
  await run(['scripts/visual-context/decoder-deployment.mjs'],'deployment');
  const deployment=JSON.parse(await readFile(join(cache,'decoder-deployment-results.json'),'utf8'));
  if(deployment.platform!=='linux'||deployment.nodeVersion!==process.versions.node||deployment.checksFailed!==0||deployment.checksPassed!==5)
    throw Error('LINUX_QUALIFICATION_EVIDENCE_INVALID');
  const report={stage:'LINUX_SYNTHETIC_DECODER_QUALIFICATION',recordedAt:new Date().toISOString(),
    platform:process.platform,arch:process.arch,nodeVersion:process.versions.node,nodeAbi:process.versions.modules,
    artifactManifestHash:deployment.artifactManifestHash,deploymentChecksPassed:deployment.checksPassed,
    nativeContractTestsPassed:true,explicitManifestValidated:true,vercelValidated:false,
    productionRoutesEnabled:false,appDatabaseAccess:false,providerCalls:0,realImages:0};
  await writeFile(join(cache,'linux-qualification-results.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  qualify().catch(error=>{console.error(JSON.stringify({status:'failed',code:/^LINUX_QUALIFICATION_[A-Z_-]+$/.test(error.message)?error.message:'LINUX_QUALIFICATION_FAILED'}));process.exitCode=1;});
}
