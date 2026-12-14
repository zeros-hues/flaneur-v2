// Offline gate for a single reviewed Vercel .func directory. No deployment or env reads.
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
import {isAbsolute,join,relative,resolve,sep} from 'node:path';
import {ignoresPathByVercelIgnore} from './inspect-vercel-layout.mjs';

const fail=code=>{throw Error(code)};
const validPath=path=>typeof path==='string'&&path.length>0&&!isAbsolute(path)&&
  !path.includes('\\')&&!path.includes(':')&&path.split('/').every(p=>p&&p!=='.'&&p!=='..');
async function assertNoSymlinkComponents(base,relPosix){
  let current=base;
  for(const part of relPosix.split('/')){
    current=join(current,part);
    let info;
    try{info=await lstat(current);}catch(error){if(error.code==='ENOENT')fail('VERCEL_OUTPUT_REQUIRED_FILE_MISSING');throw error;}
    if(info.isSymbolicLink())fail('VERCEL_OUTPUT_SYMLINK');
  }
  const actual=await realpath(current),within=relative(base,actual);
  if(!within||isAbsolute(within)||within==='..'||within.startsWith('..'+sep))fail('VERCEL_OUTPUT_PATH_INVALID');
  if(!(await lstat(actual)).isFile())fail('VERCEL_OUTPUT_UNREVIEWED_FILE');
  return actual;
}
export async function verifyVercelFunction({functionRoot,files,repoRoot}){
  if(!Array.isArray(files)||files.length===0)fail('VERCEL_OUTPUT_MANIFEST_INVALID');
  const expected=new Map();
  for(const item of files){
    if(!item||!validPath(item.path)||!/^([0-9a-f]{64})$/.test(item.sha256)||expected.has(item.path))fail('VERCEL_OUTPUT_MANIFEST_INVALID');
    expected.set(item.path,item.sha256);
  }
  if(!expected.has('.vc-config.json'))fail('VERCEL_OUTPUT_CONFIG_MISSING');
  const root=resolve(functionRoot);
  if(!root.endsWith('.func')||(await lstat(root)).isSymbolicLink()||await realpath(root)!==root)fail('VERCEL_OUTPUT_ROOT_INVALID');
  let count=0;const seen=new Set();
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
      expected.delete(rel);seen.add(rel);count++;
    }
  }
  await visit(root);
  let config;
  try{config=JSON.parse(await readFile(join(root,'.vc-config.json'),'utf8'));}catch{fail('VERCEL_OUTPUT_CONFIG_INVALID');}
  if(!config||typeof config!=='object'||Array.isArray(config))fail('VERCEL_OUTPUT_CONFIG_INVALID');
  if(config.filePathMap!==undefined){
    if(!config.filePathMap||typeof config.filePathMap!=='object'||Array.isArray(config.filePathMap))fail('VERCEL_OUTPUT_CONFIG_INVALID');
    const entries=Object.entries(config.filePathMap);
    if(entries.length){
      if(typeof repoRoot!=='string'||!repoRoot)fail('VERCEL_OUTPUT_FILEPATHMAP_UNVERIFIED');
      const repo=resolve(repoRoot);
      if((await lstat(repo)).isSymbolicLink()||await realpath(repo)!==repo)fail('VERCEL_OUTPUT_REPO_ROOT_INVALID');
      let ignoreText=null;
      try{ignoreText=await readFile(join(repo,'.vercelignore'),'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}
      for(const [bundlePath,sourcePath] of entries){
        if(!validPath(bundlePath)||!validPath(sourcePath))fail('VERCEL_OUTPUT_PATH_INVALID');
        if(seen.has(bundlePath))fail('VERCEL_OUTPUT_DUPLICATE_ENTRY');
        if(!expected.has(bundlePath))fail('VERCEL_OUTPUT_UNREVIEWED_FILE');
        if(ignoreText&&ignoresPathByVercelIgnore(ignoreText,sourcePath))fail('VERCEL_OUTPUT_VERCELIGNORE_COLLISION');
        const actual=await assertNoSymlinkComponents(repo,sourcePath);
        const hash=createHash('sha256').update(await readFile(actual)).digest('hex');
        if(hash!==expected.get(bundlePath))fail('VERCEL_OUTPUT_HASH_MISMATCH');
        expected.delete(bundlePath);seen.add(bundlePath);count++;
      }
    }
  }
  if(expected.size)fail('VERCEL_OUTPUT_REQUIRED_FILE_MISSING');
  return {filesVerified:count};
}
