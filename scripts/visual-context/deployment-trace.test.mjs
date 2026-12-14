import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {decoderDeploymentFiles,assertDecoderDeploymentTrace} from './deployment-trace.mjs';
const repository=resolve('synthetic-trace-root'),project=join(repository,'node_modules/.cache/fixture');
const artifact=join(project,'decoder-runtime/package'),assetPaths=['decoder-worker.mjs','node_modules/native/binding.node'];
const assets=assetPaths.map(path=>join(artifact,path));
const run=files=>decoderDeploymentFiles({repository,project,artifact,assetPaths,files});
test('deployment manifest retains exact assets, compiled server code and traced dependencies',()=>{
  const files=[...assets,join(project,'.next/server/app/api/fixture/route.js'),join(repository,'node_modules/next/server.js'),join(repository,'package.json')];
  assert.deepEqual([...run(files).selected],files);
});
test('deployment manifest excludes conservatively traced project sources and private data',()=>{
  const extras=['app/page.js','private/unrelated.txt','private/unrelated/.env','decoder-parent.mjs','next.config.mjs'].map(path=>join(project,path));
  const result=run([...assets,...extras]);assert.deepEqual([...result.selected],assets);assert.deepEqual([...result.excluded],extras);
});
test('unreviewed roots, sibling cache trees and dependency environment files fail closed',()=>{
  for(const path of [resolve(repository,'../outside.js'),join(repository,'node_modules/.cache/another/secret'),join(repository,'node_modules/package/.env'),join(repository,'owner-data.json')])
    assert.throws(()=>run([...assets,path]),/MEDIA_TRACE_UNREVIEWED_PATH/);
  assert.throws(()=>run([...assets,join(artifact,'undeclared.bin')]),/MEDIA_TRACE_UNREVIEWED_PATH/);
});
test('deployment manifest requires every asset and rejects traversal in its allowlist',()=>{
  assert.throws(()=>run(assets.slice(1)),/MEDIA_TRACE_ASSET_MISSING/);
  assert.throws(()=>decoderDeploymentFiles({repository,project,artifact,assetPaths:['../outside'],files:[]}),/MEDIA_TRACE_UNREVIEWED_PATH/);
});
test('strict final trace gate fails on any excluded source or synthetic private sentinel',()=>{
  for(const extra of ['private/unrelated.txt','private/unrelated/.env','app/page.js'])
    assert.throws(()=>assertDecoderDeploymentTrace({repository,project,artifact,assetPaths,files:[...assets,join(project,extra)]}),/MEDIA_TRACE_PRIVATE_OR_SOURCE_INCLUDED/);
});
test('strict final trace gate accepts only a complete reviewed trace',()=>{
  const files=[...assets,join(project,'.next/server/app/api/fixture/route.js'),join(repository,'node_modules/next/server.js')];
  assert.deepEqual([...assertDecoderDeploymentTrace({repository,project,artifact,assetPaths,files})],files);
  assert.throws(()=>assertDecoderDeploymentTrace({repository,project,artifact,assetPaths,files:files.slice(1)}),/MEDIA_TRACE_ASSET_MISSING/);
});
