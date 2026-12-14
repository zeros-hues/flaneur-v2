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
 await writeFile(join(func,'.vc-config.json'),JSON.stringify({runtime:'nodejs22.x',handler:'index.js',secret:'not inspected'}));
 await writeFile(join(route,'route.js.nft.json'),JSON.stringify({files:['../../../../../decoder-runtime/package/worker.js','../../../../../decoder-runtime/package/missing.js']}));
 const result=await inspectVercelLayout(root);
 assert.equal(result.tracedDecoderAssets,2);assert.equal(result.tracedDecoderMissing,1);
 assert.equal(result.packagingMode,'standalone');assert.equal(result.filePathMapCount,0);
 assert.equal(result.filePathMapDecoderAssets,0);assert.equal(result.probeRouteFound,false);
 assert.ok(result.functionsPaths.some(x=>x.path==='api/probe.func/index.js'));
 assert.equal(JSON.stringify(result).includes('not inspected'),false);
 assert.equal(result.functionsPaths.some(x=>x.path.includes('.env')),false);
 assert.deepEqual(result.probeConfig,{runtime:'nodejs22.x',handler:'index.js',launcherType:null});
});
test('inspects filePathMap references, env sentinels, escapes and vercelignore collisions',async t=>{
 const cache=resolve('node_modules/.cache/flaneur');await mkdir(cache,{recursive:true});
 const root=await mkdtemp(join(cache,'vercel-layout-test-'));
 t.after(async()=>{if(root.startsWith(join(cache,'vercel-layout-test-')))await rm(root,{recursive:true,force:true});});
 const route=join(root,'.next/server/app/api/probe'),func=join(root,'.vercel/output/functions/api/probe.func'),asset=join(root,'decoder-runtime/package');
 await mkdir(route,{recursive:true});await mkdir(func,{recursive:true});await mkdir(asset,{recursive:true});
 await writeFile(join(route,'route.js'),'synthetic');await writeFile(join(asset,'worker.js'),'synthetic');
 await writeFile(join(root,'.vercelignore'),'node_modules/\n.next/\ndecoder-runtime/\n.env*\n');
 await writeFile(join(route,'route.js.nft.json'),JSON.stringify({files:['../../../../../decoder-runtime/package/worker.js']}));
 await writeFile(join(func,'.vc-config.json'),JSON.stringify({
  runtime:'nodejs22.x',handler:'___next_launcher.cjs',launcherType:'Nodejs',
  filePathMap:{
   '.next/server/app/api/probe/route.js':'.next/server/app/api/probe/route.js',
   'decoder-runtime/package/worker.js':'decoder-runtime/package/worker.js',
   'decoder-runtime/package/missing.js':'decoder-runtime/package/missing.js',
   'private/.env':'private/.env',
   'escape.txt':'../outside.txt',
  },
 }));
 const result=await inspectVercelLayout(root);
 assert.equal(result.packagingMode,'filePathMap');
 assert.equal(result.filePathMapCount,5);
 assert.equal(result.filePathMapDecoderAssets,2);
 assert.equal(result.filePathMapDecoderMissing,1);
 assert.equal(result.filePathMapOutside,1);
 assert.equal(result.filePathMapEnvFiles,1);
 assert.equal(result.probeRouteFound,true);
 assert.equal(result.vercelIgnoreDecoderCollision,true);
 // Anchored /node_modules/ and /.next/ do not collide with nested decoder-runtime/package/node_modules/.
 await writeFile(join(root,'.vercelignore'),'/node_modules/\n/.next/\n/.git/\n.env*\n');
 await writeFile(join(func,'.vc-config.json'),JSON.stringify({
  runtime:'nodejs22.x',handler:'___next_launcher.cjs',launcherType:'Nodejs',
  filePathMap:{
   '.next/server/app/api/probe/route.js':'.next/server/app/api/probe/route.js',
   'decoder-runtime/package/node_modules/sharp/package.json':'decoder-runtime/package/node_modules/sharp/package.json',
  },
 }));
 const clean=await inspectVercelLayout(root);
 assert.equal(clean.vercelIgnoreDecoderCollision,false);
});
