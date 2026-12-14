// Synthetic names and counts only. No environment or captured file contents.
import {readFile,readdir,lstat,realpath} from 'node:fs/promises';
import {resolve,join,dirname,relative,isAbsolute,sep} from 'node:path';
const inside=(root,path)=>{const r=relative(root,path);return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));};
export async function inspectVercelLayout(projectPath){
 const project=await realpath(resolve(projectPath)),output=join(project,'.vercel/output/functions');
 const outputReal=await realpath(output);if(!inside(project,outputReal))throw Error('LAYOUT_OUTPUT_ESCAPE');
 const paths=[];
 async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const p=join(dir,entry.name),s=await lstat(p),rel=relative(outputReal,p).split(sep).join('/');
   if(rel.split('/').some(part=>/^\.env(?:\.|$)/.test(part)))continue;
   if(s.isSymbolicLink()){paths.push({path:rel,type:'link'});continue;}
   if(s.isDirectory()){paths.push({path:rel,type:'directory'});await walk(p);}
   else if(s.isFile())paths.push({path:rel,type:'file'});else throw Error('LAYOUT_ENTRY_INVALID');
   if(paths.length>2000)throw Error('LAYOUT_OUTPUT_LIMIT');
  }
 }
 await walk(outputReal);
 const route=join(project,'.next/server/app/api/probe/route.js');
 const trace=JSON.parse(await readFile(route+'.nft.json','utf8'));
 let tracedDecoderAssets=0,tracedDecoderMissing=0,tracedOutside=0;
 for(const entry of trace.files){
  const file=resolve(dirname(route),entry);
  if(!inside(project,file)){tracedOutside++;continue;}
  if(relative(project,file).split(sep).includes('decoder-runtime')){
   tracedDecoderAssets++;
   try{await lstat(file);}catch(error){if(error.code==='ENOENT')tracedDecoderMissing++;else throw error;}
  }
 }
 const config=JSON.parse(await readFile(join(outputReal,'api/probe.func/.vc-config.json'),'utf8'));
 const safeValue=value=>typeof value==='string'&&/^[A-Za-z0-9_./-]{1,200}$/.test(value)?value:null;
 return {functionsPaths:paths.sort((a,b)=>a.path.localeCompare(b.path)),tracedDecoderAssets,tracedDecoderMissing,tracedOutside,
  probeConfig:{runtime:safeValue(config.runtime),handler:safeValue(config.handler),launcherType:safeValue(config.launcherType)}};
}
