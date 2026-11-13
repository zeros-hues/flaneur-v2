import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm,symlink,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {verifyVercelFunction} from './vercel-output-gate.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
async function fixture(t){
  const cache=resolve('node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
  const base=await mkdtemp(join(cache,'vercel-output-test-'));
  const root=join(base,'probe.func');await mkdir(join(root,'decoder-runtime'),{recursive:true});
  const content={'.vc-config.json':'{"runtime":"nodejs22.x"}','index.js':'synthetic handler','decoder-runtime/worker.js':'synthetic worker'};
  for(const [path,value] of Object.entries(content))await writeFile(join(root,path),value);
  const files=Object.entries(content).map(([path,value])=>({path,sha256:sha(value)}));
  t.after(async()=>{if(base.startsWith(join(cache,'vercel-output-test-')))await rm(base,{recursive:true,force:true});});
  return {root,functionRoot:root,files};
}
test('accepts the complete reviewed hosting function',async t=>{
  const f=await fixture(t);assert.deepEqual(await verifyVercelFunction(f),{filesVerified:3});
});
test('rejects unexpected private files and source',async t=>{
  const f=await fixture(t);await mkdir(join(f.root,'private'));await writeFile(join(f.root,'private','.env'),'synthetic sentinel');
  await assert.rejects(verifyVercelFunction(f),/VERCEL_OUTPUT_UNREVIEWED_FILE/);
});
test('rejects a missing required decoder asset and altered file',async t=>{
  const f=await fixture(t);await rm(join(f.root,'decoder-runtime','worker.js'));
  await assert.rejects(verifyVercelFunction(f),/VERCEL_OUTPUT_REQUIRED_FILE_MISSING/);
  await writeFile(join(f.root,'decoder-runtime','worker.js'),'changed');
  await assert.rejects(verifyVercelFunction(f),/VERCEL_OUTPUT_HASH_MISMATCH/);
});
test('rejects invalid, duplicate or incomplete manifests',async t=>{
  const f=await fixture(t);
  for(const files of [[],[...f.files,f.files[0]],[{path:'../outside',sha256:sha('x')}],f.files.slice(1)])
    await assert.rejects(verifyVercelFunction({...f,files}),/VERCEL_OUTPUT_(MANIFEST_INVALID|CONFIG_MISSING)/);
});
test('rejects symlinks inside a function',async t=>{
  const f=await fixture(t);
  const alias=join(f.root,'alias');
  try{await symlink(join(f.root,'decoder-runtime'),alias,process.platform==='win32'?'junction':'dir');}
  catch(error){if(error.code==='EPERM'){t.skip('Symlink creation unavailable');return;}throw error;}
  try{await assert.rejects(verifyVercelFunction(f),/VERCEL_OUTPUT_SYMLINK/);}
  finally{await unlink(alias);}
});
