// Offline gate for a single reviewed Vercel .func directory. No deployment or env reads.
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';

const fail=code=>{throw Error(code)};
const validPath=path=>typeof path==='string'&&path.length>0&&!isAbsolute(path)&&
  !path.includes('\\')&&!path.includes(':')&&path.split('/').every(p=>p&&p!=='.'&&p!=='..');
export async function verifyVercelFunction({functionRoot,files}){
  if(!Array.isArray(files)||files.length===0)fail('VERCEL_OUTPUT_MANIFEST_INVALID');
  const expected=new Map();
  for(const item of files){
    if(!item||!validPath(item.path)||!/^([0-9a-f]{64})$/.test(item.sha256)||expected.has(item.path))fail('VERCEL_OUTPUT_MANIFEST_INVALID');
    expected.set(item.path,item.sha256);
  }
  if(!expected.has('.vc-config.json'))fail('VERCEL_OUTPUT_CONFIG_MISSING');
  const root=resolve(functionRoot);
  if(!root.endsWith('.func')||(await lstat(root)).isSymbolicLink()||await realpath(root)!==root)fail('VERCEL_OUTPUT_ROOT_INVALID');
  let count=0;
  async function visit(dir,prefix=''){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const rel=prefix?prefix+'/'+entry.name:entry.name;
      if(!validPath(rel))fail('VERCEL_OUTPUT_PATH_INVALID');
      const full=join(dir,entry.name),info=await lstat(full);
      if(info.isSymbolicLink())fail('VERCEL_OUTPUT_SYMLINK');
      const actual=await realpath(full),within=relative(root,actual);
      if(isAbsolute(within)||within==='..'||within.startsWith('..'+sep))fail('VERCEL_OUTPUT_PATH_INVALID');
      if(info.isDirectory()){await visit(full,rel);continue;}
      if(!info.isFile()||!expected.has(rel))fail('VERCEL_OUTPUT_UNREVIEWED_FILE');
      const hash=createHash('sha256').update(await readFile(full)).digest('hex');
      if(hash!==expected.get(rel))fail('VERCEL_OUTPUT_HASH_MISMATCH');
      expected.delete(rel);count++;
    }
  }
  await visit(root);
  if(expected.size)fail('VERCEL_OUTPUT_REQUIRED_FILE_MISSING');
  return {filesVerified:count};
}
