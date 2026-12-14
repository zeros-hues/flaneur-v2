import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`export {captureSourcePlan} from './lib/capture/source-plan';export {decodeCommentPostUrn,postPermalinkUrn} from './lib/capture/linkedin-post-id';export {findPostUrn} from './extension/lib/urn';export {parseDocument} from './lib/parsers/dom';export {resolveCaptureSource} from './lib/capture/postgres-source';export {normalizeCapture} from './lib/retrieval/normalize';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
// Minimal structural fixtures from two independently inspected real cards.
const examples=[['7514732821760913408','EgsIgMC58Pjr2MnQAQ'],['7515039145338171392','EgsIgMDLsKmS5MrQAQ']];
const card=(encoded,content='Source text')=>`<div role="listitem" componentkey="update-card-focusfixture"><p>${content}</p><div id="${encoded}-replaceableCommentTools"></div></div>`;
const body=(index=0)=>({version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl:`https://www.linkedin.com/posts/author_topic-ugcPost-${examples[index][0]}-AbCd/`,html:card(examples[index][1]),urn:null,reasonForNoticing:'Owner reason',extensionVersion:'fixture',clientCapturedAt:'2026-10-20T00:00:00Z'});
const plan=b=>api.captureSourcePlan(b,randomUUID());

test('both affected field-2 comment identifiers agree in browser and server, without activity aliasing',()=>{
 for(let i=0;i<examples.length;i++){const b=body(i),urn=`urn:li:ugcPost:${examples[i][0]}`;assert.equal(api.decodeCommentPostUrn(examples[i][1]),urn);assert.equal(api.findPostUrn(api.parseDocument(b.html).querySelector('[role="listitem"]')),urn);assert.equal(plan(b).sourceUrl,`https://www.linkedin.com/feed/update/${urn}/`);assert.equal(plan(b).basis,'post_urn');}
 assert.notEqual(plan(body(0)).externalKey,plan(body(1)).externalKey);
});
test('separate requests, snapshots, notes and changed text reuse the same stable post source',()=>{
 const b=body(),first=plan(b);const second=plan({...b,requestId:randomUUID(),reasonForNoticing:'Different reason',html:card(examples[0][1],'Edited source with playback noise'),clientCapturedAt:'2026-10-21T00:00:00Z'});
 assert.equal(first.externalKey,second.externalKey);assert.equal(first.migrationKey,second.migrationKey);
});
test('known tracking wrappers and same-namespace URL forms converge',()=>{
 const b=body(),expected=plan(b);
 for(const sourceUrl of [b.sourceUrl+'?utm_source=share&utm_medium=member_desktop&rcm=member',b.sourceUrl+'?trk=share&trackingId=abc',`https://www.linkedin.com/feed/update/urn:li:ugcPost:${examples[0][0]}/`,`https://linkedin.com/posts/other_changed-slug-ugcPost-${examples[0][0]}-EfGh/`]){
  assert.equal(plan({...b,sourceUrl}).migrationKey,expected.migrationKey);
 }
});
test('missing URN with canonical card permalink is stable, not dependent on the page location',()=>{
 const b=body(),html=`<div role="listitem" componentkey="update-card-focusfixture"><a href="${b.sourceUrl}">Post</a></div>`;
 assert.equal(plan({...b,html}).migrationKey,plan(b).migrationKey);
 assert.equal(plan({...b,html,sourceUrl:'https://www.linkedin.com/feed/'}).migrationKey,plan(b).migrationKey);
});
test('unsupported URL-only identity fails closed rather than trusting an unrelated browser location',()=>{
 const b=body(),p=plan({...b,html:card('unknown')});assert.equal(p.basis,'unresolved');assert.equal(p.externalKey,'');
});
test('unknown queries and fragments are not normalized by the new permalink fallback',()=>{
 const b=body();for(const suffix of ['?variant=other','#different','?utm_custom=other'])assert.equal(api.postPermalinkUrn(b.sourceUrl+suffix),null);
});
test('unsupported hosts, paths and ID shapes are not accepted as canonical permalinks',()=>{
 for(const url of ['https://www.linkedin.com.evil.test/posts/a-ugcPost-123-ab/','https://www.linkedin.com:444/posts/a-ugcPost-123-ab/','http://www.linkedin.com/posts/a-ugcPost-123-ab/','https://www.linkedin.com/feed/','https://www.linkedin.com/posts/a-ugcPost-000123-ab/'])assert.equal(api.postPermalinkUrn(url),null);
});
test('missing stable identifier cannot register a random source or query the registry',async()=>{
 const b={...body(),sourceUrl:'https://www.linkedin.com/feed/',html:card('unknown')},p=plan(b);
 assert.equal(p.basis,'unresolved');assert.equal(p.externalKey,'');assert.equal(plan(b).migrationKey,p.migrationKey);
 assert.deepEqual(await api.resolveCaptureSource(()=>{throw Error('must not query');},p,new Date()),{artifactId:null,state:'unresolved',reason:'stable_source_unavailable'});
});
test('conflicting and nested card evidence fails closed',()=>{
 const b=body();for(const change of [{urn:'urn:li:activity:123'},{sourceUrl:`https://www.linkedin.com/feed/update/urn:li:activity:${examples[0][0]}/`},{html:b.html+card(examples[1][1])},{html:b.html.replace('</p>',`</p><a href="https://www.linkedin.com/feed/update/urn:li:activity:123/">Nested</a>`) }])assert.equal(plan({...b,...change}).basis,'unresolved');
});
test('binary decoder rejects unknown tags, negative, noncanonical, truncated or trailing data',()=>{
 for(const bytes of [[0x1a,2,8,2],[0x12,2,8,3],[0x12,3,8,0x82,0],[0x12,2,8,0x82],[0x12,3,8,2,0],[0x12,2,8,0]])assert.equal(api.decodeCommentPostUrn(Buffer.from(bytes).toString('base64')),null);
 assert.equal(api.decodeCommentPostUrn('not-base64'),null);
 assert.equal(api.decodeCommentPostUrn(Buffer.from([0x0a,2,8,0xf6,1]).toString('base64')),null);
 assert.equal(api.decodeCommentPostUrn(Buffer.from([0x0a,3,8,0xf6,1]).toString('base64')),'urn:li:activity:123');
});
test('existing reliable URNs retain their exact source key and distinct namespaces',()=>{
 const b={...body(),html:'<main>Source</main>',sourceUrl:'https://www.linkedin.com/feed/',urn:'urn:li:activity:123'},a=plan(b);
 assert.equal(a.identityKind,'artifact_post_urn_sha256_v1');assert.equal(a.sourceUrl,'https://www.linkedin.com/feed/update/urn:li:activity:123/');
 assert.equal(a.migrationKey,plan({...b,urn:null,sourceUrl:a.sourceUrl+'?tracking=one'}).migrationKey);
 assert.notEqual(a.externalKey,plan({...b,urn:'urn:li:ugcPost:123'}).externalKey);
});
test('profile and generic web identity behavior is unchanged, including meaningful queries',()=>{
 for(const b of [{...body(),kind:'profile_page',sourceUrl:'https://www.linkedin.com/in/person/',urn:null},{...body(),adapterId:'web',kind:'article',sourceUrl:'https://project.example/page',urn:null}]){
  const first=plan(b);assert.equal(first.migrationKey,plan(b).migrationKey);assert.notEqual(first.externalKey,plan({...b,sourceUrl:b.sourceUrl+'?section=other'}).externalKey);
 }
});
test('identity inspection leaves source HTML and normalized text unchanged',()=>{
 const b=body(),html=b.html,snapshot=randomUUID(),before=api.normalizeCapture(snapshot,'social_post',html);plan(b);
 assert.equal(b.html,html);assert.deepEqual(api.normalizeCapture(snapshot,'social_post',b.html),before);
});
