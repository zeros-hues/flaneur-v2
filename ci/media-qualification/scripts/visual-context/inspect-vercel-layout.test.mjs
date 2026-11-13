import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {inspectVercelLayout} from './inspect-vercel-layout.mjs';
test('reports synthetic output names and trace asset presence without file contents',async t=>{
 const cache=resolve('node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
 const root=await mkdtemp(join(cache,'vercel-layout-test-'));
 t.after(async()=>{if(root.startsWith(join(cache,'vercel-layout-test-')))await rm(root,{recursive:true,force:true});});
 const route=join(root,'.next/server/app/api/probe'),func=join(root,'.vercel/output/functions/api/probe.func'),asset=join(root,'decoder-runtime/package');
 await mkdir(route,{recursive:true});await mkdir(func,{recursive:true});await mkdir(asset,{recursive:true});
 await writeFile(join(asset,'worker.js'),'synthetic');await writeFile(join(func,'index.js'),'not inspected');await writeFile(join(func,'.env'),'not inspected');
 await writeFile(join(route,'route.js.nft.json'),JSON.stringify({files:['../../../../../decoder-runtime/package/worker.js','../../../../../decoder-runtime/package/missing.js']}));
 const result=await inspectVercelLayout(root);
 assert.equal(result.tracedDecoderAssets,2);assert.equal(result.tracedDecoderMissing,1);
 assert.ok(result.functionsPaths.some(x=>x.path==='api/probe.func/index.js'));
 assert.equal(JSON.stringify(result).includes('not inspected'),false);
 assert.equal(result.functionsPaths.some(x=>x.path.includes('.env')),false);
});
