// Build-time policy for the synthetic route deployment, not an app route or Vercel hook.
import {resolve,relative,isAbsolute,sep} from 'node:path';
const inside=(root,path)=>{const rel=relative(root,path);return !!rel&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);};
const sameOrInside=(root,path)=>root===path||inside(root,path);
const fail=()=>{throw Error('MEDIA_TRACE_UNREVIEWED_PATH');};
export function decoderDeploymentFiles({repository,project,artifact,assetPaths,files}){
  repository=resolve(repository);project=resolve(project);artifact=resolve(artifact);
  if(!sameOrInside(repository,project)||!inside(project,artifact))fail();
  const assets=new Set(assetPaths.map(path=>{
    if(isAbsolute(path)||path.includes('\\')||path.includes(':')||path.split('/').some(p=>!p||p==='..'||p==='.'))fail();
    const file=resolve(artifact,path);if(!inside(artifact,file))fail();return file;
  }));
  const selected=new Set(),excluded=new Set(),server=resolve(project,'.next/server'),modules=resolve(repository,'node_modules');
  const rootApp=project===repository;
  for(const raw of files){
    const file=resolve(raw);if(!inside(repository,file))fail();
    if(inside(artifact,file)){if(!assets.has(file))fail();selected.add(file);continue;}
    if(rootApp&&inside(modules,file)){
      const path=relative(modules,file).split(sep);
      if(path[0].startsWith('.')||path.some(part=>/^\.env(?:\.|$)/.test(part)))fail();
      selected.add(file);continue;
    }
    if(inside(project,file)){
      if(inside(server,file)||file===resolve(project,'package.json'))selected.add(file);
      else excluded.add(file); // No source/private files are part of the runtime contract.
      continue;
    }
    if(file===resolve(repository,'package.json')){selected.add(file);continue;}
    if(inside(modules,file)){
      const path=relative(modules,file).split(sep);
      if(path[0].startsWith('.')||path.some(part=>/^\.env(?:\.|$)/.test(part)))fail();
      selected.add(file);continue;
    }
    fail();
  }
  if([...assets].some(file=>!selected.has(file)))throw Error('MEDIA_TRACE_ASSET_MISSING');
  return {selected,excluded};
}

// Strict build gate: projection alone does not change what a hosting adapter ships.
// Call only on the actual final route trace after all hosting transformations.
export function assertDecoderDeploymentTrace(input){
  const projection=decoderDeploymentFiles(input);
  if(projection.excluded.size)throw Error('MEDIA_TRACE_PRIVATE_OR_SOURCE_INCLUDED');
  return projection.selected;
}
