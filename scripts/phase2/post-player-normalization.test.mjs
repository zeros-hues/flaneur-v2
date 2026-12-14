import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';
const buildResult=await build({stdin:{contents:`export {normalizeCapture,locateUniqueQuote} from './lib/retrieval/normalize';export {POST_NORMALIZER_VERSION,parseFingerprint,captureNormalizerVersion} from './lib/processing/parse-input';export {capturedSourceEvidence} from './lib/retrieval/captured-source';export {extractionProcessor} from './lib/processing/extraction';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(buildResult.outputFiles[0].text).toString('base64'));
const v2=api.POST_NORMALIZER_VERSION;
const card=inside=>`<div role="listitem" componentkey="update-card-focusfixture">${inside}</div>`;
// Structural markers retained in both independent failing captured players.
const player=content=>`<div data-vjs-player="true" role="region" aria-label="Video Player">${content}</div>`;
const controlMarkup='<div dir="ltr">Video Player is loading.</div><div><span>Current Time 0:01</span><div aria-live="off">Stream Type LIVE</div><span>Remaining Time 0:19</span><span>subtitles off, selected</span></div>';
const normalize=html=>api.normalizeCapture(randomUUID(),'social_post',html,v2);

test('versioned structural exclusion removes player controls but keeps short post prose',()=>{
 const source=normalize(card('<p>Every pixel is handcrafted.</p>'+player(controlMarkup)));
 assert.equal(source.text,'Every pixel is handcrafted.');
 assert.equal(source.normalizerVersion,v2+':social_post');
});
test('actual caption display and explicit transcripts survive player exclusion',()=>{
 const source=normalize(card('<p>Source intro.</p>'+player(controlMarkup+'<div translate="yes" aria-live="off" aria-atomic="true"><span>Useful spoken content.</span></div><div itemprop="transcript">Spoken transcript.</div>')+'<figcaption>Figure caption.</figcaption>'));
 for(const content of ['Source intro.','Useful spoken content.','Spoken transcript.','Figure caption.'])assert.ok(source.text.includes(content));
 assert.equal(source.text.includes('Stream Type'),false);
});
test('adjacent accessible timer/mute overlay is excluded only with its player association',()=>{
 const overlay='<div role="button" aria-label="Video player controls"><p>0:00</p><div role="status" data-testid="volume-a11y-live-region">Muted</div></div>';
 assert.equal(normalize(card('<p>Video player controls are my topic.</p><div>'+player(controlMarkup)+overlay+'</div>')).text,'Video player controls are my topic.');
 assert.equal(normalize(card('<p>Source.</p>'+overlay)).text.includes('Muted'),true);
});
test('hidden captions and caption-settings dialogs are not treated as source transcript',()=>{
 const markup=player(controlMarkup+'<div hidden><div translate="yes" aria-live="off" aria-atomic="true">Hidden cue</div></div><div role="dialog"><figcaption>Settings description</figcaption></div>');
 assert.equal(normalize(card('<p>Visible post.</p>'+markup)).text,'Visible post.');
});
test('nested transcript/caption markers are included exactly once',()=>{
 const source=normalize(card(player('<figcaption><div itemprop="transcript">Single caption.</div></figcaption>')));
 assert.equal(source.text,'Single caption.');
});
test('real post discussion of live streams and video players remains unchanged',()=>{
 const text='I built a video player for a live stream with playback controls.';
 assert.equal(normalize(card('<p>'+text+'</p>'+player(controlMarkup))).text,text);
});
test('no text blacklist: arbitrary-language status inside the structural player is excluded',()=>{
 assert.equal(normalize(card('<p>Source.</p>'+player('<div>Temporizador 00:01 · reproducción</div>'))).text,'Source.');
});
test('unrecognized wrappers are not discarded from prose just because they have a player label',()=>{
 assert.equal(normalize(card('<div aria-label="Video Player">A review of video players.</div>')).text,'A review of video players.');
});
test('profiles and generic web retain their previous normalization',()=>{
 for(const [kind,html] of [['profile_page','<section aria-label="Primary content">Profile '+player(controlMarkup)+'</section>'],['article','<article data-flaneur-source="web">Article '+player(controlMarkup)+'</article>']]){
  const source=api.normalizeCapture(randomUUID(),kind,html);assert.ok(source.text.includes('Video Player is loading.'));
  assert.throws(()=>api.normalizeCapture(randomUUID(),kind,html,v2),/UNSUPPORTED_CAPTURE_NORMALIZER/);
 }
});
test('legacy post text and fingerprint remain immutable and new parser marker opts in',()=>{
 const id=randomUUID(),html=card('<p>Post.</p>'+player(controlMarkup));
 const old=api.normalizeCapture(id,'social_post',html),next=api.normalizeCapture(id,'social_post',html,v2);
 assert.ok(old.text.includes('Stream Type LIVE'));assert.notEqual(old.id,next.id);assert.equal(next.text,'Post.');
 const input={contentHash:'a'.repeat(64),sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:123/',kind:'social_post',adapterId:'linkedin'};
 assert.notEqual(api.parseFingerprint(input),api.parseFingerprint({...input,textNormalizerVersion:v2}));
 assert.equal(api.captureNormalizerVersion('social_post','pending-v2'),'linkedin-captured-text-v1');
 assert.equal(api.captureNormalizerVersion('social_post',v2),v2);
 assert.equal(api.captureNormalizerVersion('profile_page',v2),'linkedin-captured-text-v1');
 assert.deepEqual(api.normalizeCapture(id,'social_post',html),old);
});
test('new source evidence binds parser marker, representation and job fingerprint',()=>{
 const id=randomUUID(),source=api.normalizeCapture(id,'social_post',card('<p>Post.</p>'+player(controlMarkup)),v2);
 const row={...source,artifactId:randomUUID(),encounterId:randomUUID(),sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:123/',contentHash:'b'.repeat(64),adapterId:'linkedin',kind:'social_post',parserVersion:v2};
 row.fingerprint=api.parseFingerprint({...row,textNormalizerVersion:v2});
 assert.equal(api.capturedSourceEvidence(row,null).length,2);
 assert.equal(api.capturedSourceEvidence({...row,parserVersion:'pending-v2'},null).length,0);
 assert.equal(api.capturedSourceEvidence({...row,fingerprint:api.parseFingerprint(row)},null).length,0);
});
test('unicode source locators remain exact after structural controls are omitted',()=>{
 const source=normalize(card('<p>Before 😀.</p>'+player(controlMarkup)+'<p>Café interaction.</p>'));
 const location=api.locateUniqueQuote(source.text,'Café interaction.');
 assert.equal(Array.from(source.text).slice(location.start,location.end).join(''),'Café interaction.');
});
test('empty player-only source fails closed rather than inventing post text',()=>{
 assert.throws(()=>normalize(card(player(controlMarkup))),/EMPTY_CAPTURE_TEXT/);
});
test('extraction honors the pinned snapshot version and rejects mismatched job fingerprints',async()=>{
 const html=card('<p>Source.</p>'+player(controlMarkup)),id=randomUUID();
 const snapshot={id,contentGzip:gzipSync(html),contentHash:createHash('sha256').update(html).digest('hex'),sourceUrl:'https://www.linkedin.com/feed/update/urn:li:activity:123/',adapterId:'linkedin',kind:'social_post',subject:null,normalizerVersion:v2};
 const fingerprint=api.parseFingerprint({...snapshot,textNormalizerVersion:v2});
 const processor=api.extractionProcessor(async()=>snapshot);
 const lease={kind:'parse',snapshotId:id,inputFingerprint:fingerprint};
 const result=await processor(lease,async()=>true);assert.equal(result.result.representation.text,'Source.');
 await assert.rejects(()=>processor({...lease,inputFingerprint:api.parseFingerprint(snapshot)},async()=>true),/EXTRACTION_INPUT_MISMATCH/);
});
