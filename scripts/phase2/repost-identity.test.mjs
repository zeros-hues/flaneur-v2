import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`export {captureSourcePlan} from './lib/capture/source-plan';export {capturedPostIdentity} from './lib/capture/post-card-identity';export {findPostUrn} from './extension/lib/urn';export {parseDocument} from './lib/parsers/dom';export {normalizeCapture} from './lib/retrieval/normalize';export {POST_NORMALIZER_VERSION} from './lib/processing/parse-input';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const token='SelectedCardTokenABCDEFGHIJKLMNOPQ';
const outer='urn:li:activity:7517767556456341505',inner='urn:li:activity:7516625922838401024';
const link=(urn,label='')=>`<a href="https://www.linkedin.com/feed/update/${urn}/" ${label?'aria-label="'+label+'"':''}></a>`;
const wrap=content=>`<div role="listitem" componentkey="update-card-focus${token}FeedType_FEED_DETAIL">${content}</div>`;
const encoded='<div id="CgsIgMC0hPfctdDQAQ-replaceableCommentTools"></div>';
const card=()=>wrap(`<div componentkey="${token}"><p>Captured image post.</p>${link(inner)}${link(outer,'Send')}${link(outer)}</div>${encoded}`);
const body=()=>({version:2,requestId:randomUUID(),adapterId:'linkedin',kind:'social_post',sourceUrl:`https://www.linkedin.com/feed/update/${outer}/`,html:card(),reasonForNoticing:'Owner reason',urn:outer,extensionVersion:'fixture',clientCapturedAt:'2026-10-21T00:00:00Z'});
const plan=b=>api.captureSourcePlan(b,randomUUID());
const browser=html=>api.findPostUrn(api.parseDocument(html).querySelector('[role="listitem"]'));

test('outer owned share permalink wins over an earlier quoted link and comment activity',()=>{
 const b=body(),w=api.capturedPostIdentity(b.html),p=plan(b);
 assert.equal(browser(b.html),outer);assert.equal(w.primaryUrn,outer);assert.equal(w.ambiguous,false);
 assert.equal(p.basis,'post_urn');assert.equal(p.sourceUrl,`https://www.linkedin.com/feed/update/${outer}/`);
 assert.deepEqual(new Set(p.postIdentity.witnessUrns),new Set([outer,inner]));
 assert.equal(p.postIdentity.selectionBasis,'owned_share_permalink');
});
test('quoted content and comments are retained as evidence, never aliases for the chosen source',()=>{
 const p=plan(body()),other=plan({...body(),html:'<main>Other source</main>',sourceUrl:`https://www.linkedin.com/feed/update/${inner}/`,urn:inner});
 assert.notEqual(p.externalKey,other.externalKey);assert.notEqual(p.migrationKey,other.migrationKey);
});
test('same selected source with tracking variants, distinct notes and snapshots is deterministic',()=>{
 const b=body();assert.equal(plan(b).migrationKey,plan({...b,sourceUrl:b.sourceUrl+'?utm_source=share&rcm=member',reasonForNoticing:'Other reason',requestId:randomUUID()}).migrationKey);
 assert.equal(plan(b).migrationKey,plan({...b,sourceUrl:'https://www.linkedin.com/feed/'}).migrationKey);
});
test('explicit contradictory supplied identity remains unresolved, including older queued extraction',()=>{
 assert.equal(plan({...body(),urn:inner}).basis,'unresolved');
});
test('contradictory page permalink is not silently overridden by card scope',()=>{
 assert.equal(plan({...body(),sourceUrl:`https://www.linkedin.com/feed/update/${inner}/`}).basis,'unresolved');
});
test('two distinct owned Send identities fail closed even when one matches the supplied URN',()=>{
 const b=body();b.html=wrap(`<div componentkey="${token}">${link(outer,'Send')}${link(inner,'Send')}</div>`);
 assert.equal(api.capturedPostIdentity(b.html).ambiguous,true);assert.equal(plan(b).basis,'unresolved');
});
test('duplicate controls for the same owned activity do not create artificial ambiguity',()=>{
 const b=body();b.html=wrap(`<div componentkey="${token}">${link(outer,'Send')}${link(outer,'Send')}</div>${encoded}`);
 assert.equal(plan(b).basis,'post_urn');
});
test('a quoted Send link under another keyed owner cannot borrow the outer scope',()=>{
 const b=body();b.html=wrap(`<div componentkey="${token}"><div componentkey="DifferentQuotedOwnerABCDEFGHIJKLMNOP">${link(outer,'Send')}</div>${link(inner)}</div>`);
 assert.equal(api.capturedPostIdentity(b.html).primaryUrn,null);assert.equal(plan(b).basis,'unresolved');
});
test('UUID control wrappers may appear between the owned permalink and its keyed source container',()=>{
 const b=body();b.html=wrap(`<div componentkey="${token}"><div componentkey="${randomUUID()}">${link(outer,'Send')}</div></div>${encoded}`);
 assert.equal(plan(b).basis,'post_urn');
});
test('missing root token or matched owner prevents the exception to ambiguous witness rejection',()=>{
 for(const html of [wrap(`<div>${link(outer,'Send')}</div>${encoded}`),`<div role="listitem" componentkey="update-card-focusfixture"><div componentkey="${token}">${link(outer,'Send')}</div>${encoded}</div>`])assert.equal(plan({...body(),html}).basis,'unresolved');
});
test('text saying Send, an unrelated label and an unsupported share URL are not primary witnesses',()=>{
 for(const anchor of [link(outer),link(outer,'Send later'),'<a aria-label="Send" href="https://example.test/post">Send</a>']){
  const html=wrap(`<div componentkey="${token}">${anchor}${link(outer)}</div>${encoded}`);assert.equal(api.capturedPostIdentity(html).primaryUrn,null);assert.equal(plan({...body(),html}).basis,'unresolved');
 }
});
test('multiple selected cards fail closed even if each has its own well-scoped controls',()=>{
 assert.equal(plan({...body(),html:card()+card()}).basis,'unresolved');
});
test('activity and ugcPost identifiers are kept distinct when the owned share identifies the activity',()=>{
 const b=body();b.html=wrap(`<div componentkey="${token}">${link(outer,'Send')}</div><div id="EgsIgMDLsKmS5MrQAQ-replaceableCommentTools"></div>`);
 const p=plan(b);assert.equal(p.sourceUrl,`https://www.linkedin.com/feed/update/${outer}/`);assert.ok(p.postIdentity.witnessUrns.includes('urn:li:ugcPost:7515039145338171392'));
});
test('source bytes, note and v2 normalized text are not modified by identity selection',()=>{
 const b=body(),html=b.html,id=randomUUID(),source=api.normalizeCapture(id,'social_post',html,api.POST_NORMALIZER_VERSION);
 plan(b);browser(b.html);assert.equal(b.html,html);assert.equal(b.reasonForNoticing,'Owner reason');
 assert.deepEqual(api.normalizeCapture(id,'social_post',b.html,api.POST_NORMALIZER_VERSION),source);
});
test('existing canonical outer activity key is reused without a source identity version bump',()=>{
 const scoped=plan(body()),ordinary=plan({...body(),html:'<main>Source</main>'});assert.equal(scoped.externalKey,ordinary.externalKey);assert.equal(scoped.migrationKey,ordinary.migrationKey);
});
