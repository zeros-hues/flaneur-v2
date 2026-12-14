import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {api} from './media-fixture.mjs';
import {inspectCandidate} from '../../lib/media/decoder-bytes.mjs';
const worker=new URL('../../lib/media/decoder-worker.mjs',import.meta.url);
const image=()=>sharp({create:{width:64,height:48,channels:3,background:'#e27644'}});
const png=await image().png().toBuffer(),jpeg=await image().jpeg({progressive:true}).toBuffer();
test('isolated PNG and progressive JPEG decode with bounded protocol and original hash',async()=>{
  const decode=api.createMediaProcessDecoder(worker);
  for(const [bytes,mime] of [[png,'image/png'],[jpeg,'image/jpeg']]){
    const report=await decode(bytes,mime);assert.equal(report.decoded.byteHash,api.hashBytes(bytes));
    assert.equal(report.decoded.width,64);assert.ok(report.metrics.peakRssBytes>0&&report.metrics.peakRssBytes<=384*1024*1024);
    assert.match(report.decoded.validation,/static-image-v1/);
  }
});
test('module-wide single-flight guard rejects concurrent factory instances without queueing bytes',async()=>{
  const a=api.createMediaProcessDecoder(worker),b=api.createMediaProcessDecoder(worker);
  const pending=a(png,'image/png');await assert.rejects(b(png,'image/png'),/media_decoder_busy/);await pending;
});
test('actual hanging process is killed at deadline and slot is reusable only after close',async()=>{
  const hang=api.createMediaProcessDecoder(new URL('./fixtures/hanging-decoder.mjs',import.meta.url),{timeoutMs:150});
  const start=performance.now();await assert.rejects(hang(png,'image/png'),/media_decoder_timeout/);
  assert.ok(performance.now()-start<3000);await api.createMediaProcessDecoder(worker)(png,'image/png');
});
test('actual worker exits when sampled memory exceeds a deliberately tiny budget',async()=>{
  const decode=api.createMediaProcessDecoder(worker,{rssLimitBytes:1024*1024});
  await assert.rejects(decode(png,'image/png'),/media_decoder_memory_limit/);
  await api.createMediaProcessDecoder(worker)(png,'image/png');
});
test('application credentials and NODE_OPTIONS are absent from child environment',async()=>{
  const key='FLANEUR_DECODER_TEST_SECRET',old=process.env[key];process.env[key]='synthetic-secret-only';
  try{const decode=api.createMediaProcessDecoder(new URL('./fixtures/environment-decoder.mjs',import.meta.url));await decode(png,'image/png');}
  finally{if(old===undefined)delete process.env[key];else process.env[key]=old;}
});
test('unsupported bytes, forged MIME and parent size limit fail without a successful decode',async()=>{
  const decode=api.createMediaProcessDecoder(worker);
  await assert.rejects(decode(Buffer.from('<svg/>'),'image/png'),/media_decode_rejected/);
  await assert.rejects(decode(png,'image/jpeg'),/media_decode_rejected/);
  await assert.rejects(decode(Buffer.alloc(2_000_001),'image/png'),/media_body_limit/);
});
test('JPEG truncation, appended second image and MPF container are rejected',async()=>{
  for(const bytes of [jpeg.subarray(0,-2),Buffer.concat([jpeg,jpeg]),Buffer.concat([jpeg,Buffer.from('junk')])])
    await assert.rejects(inspectCandidate(bytes,'image/jpeg'),/MEDIA_CONTAINER_INVALID/);
  const mpf=Buffer.from([255,226,0,6,77,80,70,0]);
  await assert.rejects(inspectCandidate(Buffer.concat([jpeg.subarray(0,2),mpf,jpeg.subarray(2)]),'image/jpeg'),/MEDIA_ANIMATION_UNSUPPORTED/);
});
test('PNG bad checksum is rejected before native decoding',async()=>{
  const broken=Buffer.from(png);broken[broken.length-1]^=1;
  await assert.rejects(inspectCandidate(broken,'image/png'),/MEDIA_CONTAINER_INVALID/);
});
test('sixteen-million-pixel generated PNG decodes within candidate wall/RSS budgets',async()=>{
  const bytes=await sharp({create:{width:4000,height:4000,channels:3,background:'#446677'}}).png().toBuffer();
  assert.ok(bytes.length<2_000_000);
  const report=await api.createMediaProcessDecoder(worker)(bytes,'image/png');
  assert.equal(report.decoded.width*report.decoded.height,16_000_000);
  console.log(JSON.stringify({syntheticPixels:16_000_000,encodedBytes:bytes.length,peakRssBytes:report.metrics.peakRssBytes,elapsedMs:report.metrics.elapsedMs}));
});
