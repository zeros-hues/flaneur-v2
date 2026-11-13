// Inspect generated metadata only; this is not a reviewed release allowlist.
import {readFile,readdir,lstat,realpath,writeFile} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,sep} from 'node:path';
const cache=resolve('node_modules/.cache/flaneur');
const m=JSON.parse(await readFile(join(cache,'vercel-smoke-current.json'),'utf8'));
const project=resolve(m.directory);if(!project.startsWith(cache+sep))throw Error('SYNTHETIC_PROJECT_PATH_INVALID');
const output=join(project,'.vercel/output/functions');
let functions=0,files=0,links=0,envFiles=0,decoderAssets=0;
async function walk(dir){
 for(const e of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,e.name),s=await lstat(p);if(s.isSymbolicLink()){links++;continue;}
  const real=await realpath(p),rel=relative(output,real);
  if(isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw Error('OUTPUT_PATH_ESCAPE');
  if(s.isDirectory()){if(e.name.endsWith('.func'))functions++;await walk(p);}
  else if(s.isFile()){files++;if(/^\.env(?:\.|$)/.test(e.name))envFiles++;if(rel.includes('decoder-runtime'))decoderAssets++;}
  else throw Error('OUTPUT_ENTRY_INVALID');
 }
}
await walk(output);
const summary={platform:process.platform,node:process.versions.node,functions,files,links,environmentFiles:envFiles,decoderAssets,
  reviewedAllowlist:false,releaseGatePassed:false,realImages:0,databaseAccess:false,providerCalls:0};
console.log(JSON.stringify(summary));
if(!functions||!decoderAssets||envFiles)throw Error('OUTPUT_INSPECTION_FAILED');
await writeFile(join(cache,'vercel-linux-output-summary.json'),JSON.stringify(summary,null,2)+'\n');
