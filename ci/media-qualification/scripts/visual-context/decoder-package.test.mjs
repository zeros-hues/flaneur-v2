import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rename,readFile,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {stageDecoderPackage} from './package-decoder.mjs';
import {api} from './media-fixture.mjs';
const base=await mkdtemp(join(tmpdir(),'flaneur-decoder-package-test-'));
after(async()=>{
  const target=resolve(base),parent=resolve(tmpdir());
  if(dirname(target)===parent&&target.startsWith(join(parent,'flaneur-decoder-package-test-')))await rm(target,{recursive:true,force:true,maxRetries:5});
});
const staged=await stageDecoderPackage(join(base,'staged'));
const root=join(base,'relocated');await rename(staged.directory,root);
const url=pathToFileURL(root),manifestFile=join(root,'decoder-manifest.json');
const manifestBytes=await readFile(manifestFile),manifest=JSON.parse(manifestBytes);
const image=sharp({create:{width:32,height:24,channels:3,background:'#446677'}});
const png=await image.png().toBuffer(),jpeg=await image.jpeg({progressive:true}).toBuffer();

test('relocated standalone package decodes PNG/JPEG through actual isolated native child',async()=>{
  assert.equal(root.startsWith(resolve('.')),false);
  const decode=await api.createPackagedMediaDecoder(url,staged.manifestHash);
  for(const [bytes,mime] of [[png,'image/png'],[jpeg,'image/jpeg']]){
    const result=await decode(bytes,mime);assert.equal(result.decoded.byteHash,api.hashBytes(bytes));
    assert.equal(result.decoded.width,32);assert.equal(result.decoded.height,24);
    assert.match(result.decoded.validation,/static-image-v1/);
  }
});
test('package includes exact pinned dependency closure and native binary, excludes app/config',async()=>{
  assert.equal(manifest.sharpVersion,'0.35.4');assert.equal(manifest.platform,process.platform);
  assert.ok(manifest.files.some(f=>f.path.endsWith('.node')));
  assert.ok(manifest.files.some(f=>/license|copying/i.test(f.path)));
  assert.ok(manifest.packages.some(p=>p.name===`@img/sharp-${process.platform}${manifest.libc==='musl'?'musl':''}-${process.arch}`));
  assert.equal(manifest.packages.some(p=>['next','postgres','zod'].includes(p.name)),false);
  assert.deepEqual((await readdir(root)).sort(),['decoder-bytes.mjs','decoder-manifest.json','decoder-worker.mjs','node_modules','package.json'].sort());
});
test('wrong manifest hash rejects package before loading or spawning a worker',async()=>{
  await assert.rejects(api.createPackagedMediaDecoder(url,'0'.repeat(64)),/MEDIA_PACKAGE_INVALID/);
});
test('modified or missing worker/native assets fail closed without repository fallback',async()=>{
  for(const path of ['decoder-worker.mjs','decoder-bytes.mjs',manifest.files.find(f=>f.path.endsWith('.node')).path]){
    const file=join(root,path),bytes=await readFile(file);
    try{await writeFile(file,Buffer.from('changed synthetic bytes'));await assert.rejects(api.createPackagedMediaDecoder(url,staged.manifestHash),/MEDIA_PACKAGE_INVALID/);}
    finally{await writeFile(file,bytes);}
    const held=join(base,'held-asset');await rename(file,held);
    try{await assert.rejects(api.createPackagedMediaDecoder(url,staged.manifestHash));}
    finally{await rename(held,file);}
  }
});
test('unexpected package file fails complete inventory verification',async()=>{
  const extra=join(root,'unexpected-module.mjs');await writeFile(extra,'throw Error("never execute");');
  try{await assert.rejects(api.createPackagedMediaDecoder(url,staged.manifestHash),/MEDIA_PACKAGE_INVALID/);}
  finally{await rm(extra);}
});
test('target-platform mismatch and traversal manifest entries are rejected',async()=>{
  for(const patch of [{platform:'not-this-platform'},{nodeAbi:'0'},
    {files:[{path:'../outside.mjs',bytes:0,sha256:'0'.repeat(64)},...manifest.files]}]){
    const bytes=Buffer.from(JSON.stringify({...manifest,...patch}));await writeFile(manifestFile,bytes);
    try{await assert.rejects(api.createPackagedMediaDecoder(url,api.hashBytes(bytes)),/MEDIA_PACKAGE_INVALID/);}
    finally{await writeFile(manifestFile,manifestBytes);}
  }
});
test('package builder never overwrites an existing artifact directory',async()=>{
  await assert.rejects(stageDecoderPackage(root),/EEXIST/);
  assert.equal(api.hashBytes(await readFile(manifestFile)),staged.manifestHash);
});
test('packaged child enforces MIME/container checks and sampled memory limit',async()=>{
  const decode=await api.createPackagedMediaDecoder(url,staged.manifestHash);
  await assert.rejects(decode(png,'image/jpeg'),/media_decode_rejected/);
  await assert.rejects(decode(Buffer.from('<svg/>'),'image/png'),/media_decode_rejected/);
  const low=await api.createPackagedMediaDecoder(url,staged.manifestHash,{rssLimitBytes:1024*1024});
  await assert.rejects(low(png,'image/png'),/media_decoder_memory_limit/);
  await decode(png,'image/png');
});
test('relocated native package validates the maximum supported synthetic pixel count',async()=>{
  const bytes=await sharp({create:{width:4000,height:4000,channels:3,background:'#446677'}}).png().toBuffer();
  const result=await (await api.createPackagedMediaDecoder(url,staged.manifestHash))(bytes,'image/png');
  assert.equal(result.decoded.width*result.decoded.height,16_000_000);
  assert.equal(result.decoded.byteHash,api.hashBytes(bytes));
  console.log(JSON.stringify({stage:'relocated-native-package',platform:process.platform,arch:process.arch,
    files:staged.fileCount,artifactBytes:staged.totalBytes,manifestHash:staged.manifestHash,
    encodedBytes:bytes.length,peakRssBytes:result.metrics.peakRssBytes,elapsedMs:result.metrics.elapsedMs}));
});
