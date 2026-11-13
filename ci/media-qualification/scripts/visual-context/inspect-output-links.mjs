// Aggregate-only inspection of synthetic hosting output; never reads file contents.
import {lstat,readdir,realpath} from 'node:fs/promises';
import {resolve,relative,join,isAbsolute,sep} from 'node:path';

export async function inspectOutputLinks(outputRoot){
  const root=await realpath(resolve(outputRoot));
  const report={functions:0,files:0,links:0,linksInside:0,linksOutside:0,linksMissing:0,
    directoryRevisits:0,environmentFiles:0,decoderAssets:0};
  const seenDirs=new Set(),seenLinks=new Set(),seenFiles=new Set();
  const inside=p=>{const rel=relative(root,p);return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep));};
  async function visit(logical){
    const info=await lstat(logical);let actual;
    if(info.isSymbolicLink()){
      if(seenLinks.has(logical))return;
      seenLinks.add(logical);report.links++;
      try{actual=await realpath(logical);}catch(error){if(error.code==='ENOENT'||error.code==='ELOOP'){report.linksMissing++;return;}throw error;}
      if(!inside(actual)){report.linksOutside++;return;}
      report.linksInside++;
    }else actual=await realpath(logical);
    if(!inside(actual))throw Error('OUTPUT_PATH_ESCAPE');
    const target=await lstat(actual);
    if(target.isDirectory()){
      if(seenDirs.has(actual)){report.directoryRevisits++;return;}
      seenDirs.add(actual);
      if(logical.endsWith('.func'))report.functions++;
      for(const name of await readdir(actual))await visit(join(actual,name));
    }else if(target.isFile()){
      if(seenFiles.has(actual))return;seenFiles.add(actual);report.files++;
      const rel=relative(root,actual).split(sep).join('/');
      if(/^\.env(?:\.|$)/.test(rel.split('/').at(-1)))report.environmentFiles++;
      if(rel.split('/').includes('decoder-runtime'))report.decoderAssets++;
    }else throw Error('OUTPUT_ENTRY_INVALID');
  }
  await visit(root);return report;
}
