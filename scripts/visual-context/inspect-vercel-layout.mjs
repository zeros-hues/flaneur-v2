// Synthetic names and counts only. No environment or captured file contents.
import {readFile,readdir,lstat,realpath} from 'node:fs/promises';
import {resolve,join,dirname,relative,isAbsolute,sep} from 'node:path';
const inside=(root,path)=>{const r=relative(root,path);return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));};
const ENV_SEGMENT=/^\.env(?:\.|$)/;
// Matches @vercel/cli-support buildFileTree2 FILEPATHMAP_VERCELIGNORE_EXCEPTIONS.
const VERCELIGNORE_EXCEPTIONS=['node_modules','.next','.yarn/cache','.pnp','.venv','venv','__pycache__','target'];
function isVercelIgnoreExempt(posixRel){
 const first=posixRel.split('/')[0];
 return VERCELIGNORE_EXCEPTIONS.some(ex=>posixRel===ex||posixRel.startsWith(ex+'/')||(ex==='.pnp'&&first.startsWith('.pnp')));
}
export function ignoresPathByVercelIgnore(ignoreText,posixRel){
 if(isVercelIgnoreExempt(posixRel))return false;
 let ignored=false;
 for(const rawLine of ignoreText.split(/\r?\n/)){
  const line=rawLine.trim();if(!line||line.startsWith('#'))continue;
  const negated=line.startsWith('!');let rule=(negated?line.slice(1):line).replace(/^\.\//,'');
  const anchored=rule.startsWith('/');if(anchored)rule=rule.replace(/^\/+/,'');
  const dirOnly=rule.endsWith('/');if(dirOnly)rule=rule.slice(0,-1);
  if(!rule)continue;
  const hasSlash=anchored||rule.includes('/');
  const matches=rule.includes('*')?new RegExp((hasSlash?'^':'(?:^|/)')+rule.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*\*/g,'.*').replace(/\*/g,'[^/]*')+'(?:/.*)?$').test(posixRel):
   posixRel===rule||posixRel.startsWith(rule+'/')||(!hasSlash&&posixRel.split('/').includes(rule));
  if(matches)ignored=!negated;
 }
 return ignored;
}
export async function inspectVercelLayout(projectPath){
 const project=await realpath(resolve(projectPath)),output=join(project,'.vercel/output/functions');
 const outputReal=await realpath(output);if(!inside(project,outputReal))throw Error('LAYOUT_OUTPUT_ESCAPE');
 const paths=[];let totalEntries=0,materializedRouteFound=false,materializedDecoderAssets=0;
 async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
   const p=join(dir,entry.name),s=await lstat(p),rel=relative(outputReal,p).split(sep).join('/');
   if(rel.split('/').some(part=>ENV_SEGMENT.test(part)))continue;
   totalEntries++;if(totalEntries>50000)throw Error('LAYOUT_OUTPUT_LIMIT');
   if(s.isSymbolicLink()){if(paths.length<500)paths.push({path:rel,type:'link'});continue;}
   if(s.isDirectory()){if(paths.length<500)paths.push({path:rel,type:'directory'});await walk(p);}
   else if(s.isFile()){
    if(paths.length<500)paths.push({path:rel,type:'file'});
    if(rel.startsWith('api/probe.func/')&&rel.endsWith('.next/server/app/api/probe/route.js'))materializedRouteFound=true;
    if(rel.startsWith('api/probe.func/')&&rel.split('/').includes('decoder-runtime'))materializedDecoderAssets++;
   }else throw Error('LAYOUT_ENTRY_INVALID');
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
 let ignoreText=null;
 try{ignoreText=await readFile(join(project,'.vercelignore'),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
 const mapEntries=config.filePathMap&&typeof config.filePathMap==='object'&&!Array.isArray(config.filePathMap)?Object.entries(config.filePathMap):[];
 let filePathMapDecoderAssets=0,filePathMapDecoderMissing=0,filePathMapOutside=0,filePathMapEnvFiles=0,filePathMapRouteFound=false,vercelIgnoreDecoderCollision=false;
 for(const [bundlePath,sourcePath] of mapEntries){
  if(typeof sourcePath!=='string'){filePathMapOutside++;continue;}
  if(bundlePath.split('/').some(part=>ENV_SEGMENT.test(part))||sourcePath.split(/[\\/]/).some(part=>ENV_SEGMENT.test(part)))filePathMapEnvFiles++;
  const target=resolve(project,sourcePath);
  if(!inside(project,target)){filePathMapOutside++;continue;}
  const relPosix=relative(project,target).split(sep).join('/');
  if(relPosix.endsWith('.next/server/app/api/probe/route.js')||bundlePath.endsWith('.next/server/app/api/probe/route.js'))filePathMapRouteFound=true;
  if(relPosix.split('/').includes('decoder-runtime')){
   filePathMapDecoderAssets++;
   if(ignoreText&&ignoresPathByVercelIgnore(ignoreText,relPosix))vercelIgnoreDecoderCollision=true;
   try{await lstat(target);}catch(error){if(error.code==='ENOENT')filePathMapDecoderMissing++;else throw error;}
  }
 }
 return {functionsPaths:paths.sort((a,b)=>a.path.localeCompare(b.path)),functionsTotalEntries:totalEntries,
  functionsPathsTruncated:totalEntries>paths.length,materializedDecoderAssets,tracedDecoderAssets,tracedDecoderMissing,tracedOutside,
  packagingMode:mapEntries.length?'filePathMap':'standalone',
  filePathMapCount:mapEntries.length,filePathMapDecoderAssets,filePathMapDecoderMissing,filePathMapOutside,filePathMapEnvFiles,
  probeRouteFound:materializedRouteFound||filePathMapRouteFound,vercelIgnoreDecoderCollision,
  probeConfig:{runtime:safeValue(config.runtime),handler:safeValue(config.handler),launcherType:safeValue(config.launcherType)}};
}
