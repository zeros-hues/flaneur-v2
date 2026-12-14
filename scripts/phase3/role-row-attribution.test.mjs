import assert from 'node:assert/strict';
import test from 'node:test';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const bundle=await build({stdin:{contents:`export {normalizeCapture} from './lib/retrieval/normalize';export {extractProfileFields} from './lib/retrieval/fields';export * from './lib/processing/parse-input';export {extractionProcessor} from './lib/processing/extraction';export {confirmProfileIdentity} from './lib/identity/confirmation';export {rejectProfileIdentity} from './lib/identity/rejection';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const id='11111111-1111-4111-8111-111111111111';
const person='22222222-2222-4222-8222-222222222222';
const proof='33333333-3333-4333-8333-333333333333';
const version=api.PROFILE_NORMALIZER_VERSION;
const row=(title,company='Example Studio',extra='',key='one')=>`<div componentkey="entity-collection-item-${key}"><a href="/company/example/"><div><p>${title}</p><p>${company}</p><p>Mar 2021 - Present · 5 yrs</p></div></a>${extra}</div>`;
const html=(rows,extra='')=>`<section aria-label="Primary content"><h1>Profile 😀</h1>${extra}<section componentkey="profile_ExperienceTopLevelSection">${rows}</section></section>`;
function run(markup,v=version){const source=api.normalizeCapture(id,'profile_page',markup,v);const result=api.extractProfileFields(markup,source,person,'fixture');for(const f of result.fields)assert.equal(Array.from(source.text).slice(f.start,f.end).join(''),f.value);return {source,...result};}
const roles=r=>r.fields.filter(f=>f.field==='role');
test('new profile version preserves normalized text and old capture version choice',()=>{
 const markup=html(row('Engineer'),' <p>About\r\n profile&nbsp; text</p>');
 assert.equal(run(markup).source.text,run(markup,api.TEXT_NORMALIZER_VERSION).source.text);
 assert.equal(api.captureNormalizerVersion('profile_page','pending-v2'),api.TEXT_NORMALIZER_VERSION);
 assert.equal(api.captureNormalizerVersion('profile_page',version),version);
});
test('title repeated in topcard maps to its explicit Experience row only',()=>{
 const markup=html(row('Design Engineer'),'<p>Design Engineer</p>');const result=run(markup);
 assert.deepEqual(roles(result).map(f=>f.value),['Design Engineer']);
 assert.ok(roles(result)[0].start>Array.from(result.source.text.slice(0,result.source.text.indexOf('Design Engineer'))).length);
 assert.equal(roles(run(markup,api.TEXT_NORMALIZER_VERSION)).length,0);
});
test('same title on distinct anchored rows retains two independent exact locators',()=>{
 const result=run(html(row('Engineer','First Studio','', 'first')+row('Engineer','Second Studio','','second')));
 assert.deepEqual(roles(result).map(f=>f.value),['Engineer','Engineer']);
 assert.notEqual(roles(result)[0].start,roles(result)[1].start);
 assert.notEqual(roles(result)[0].observationId,roles(result)[1].observationId);
});
test('identical whole rows cannot be disambiguated by document order',()=>{
 const result=run(html(row('Engineer')+row('Engineer')));assert.equal(roles(result).length,0);
 assert.ok(result.omitted.some(o=>o.code==='AMBIGUOUS_OR_MISSING_FIELD_QUOTE'));
});
test('repeat inside a row description stays ambiguous',()=>{
 assert.equal(roles(run(html(row('Engineer','Studio','<p>Engineer</p>')))).length,0);
});
test('title substring in another row does not supply the selected row locator',()=>{
 const result=run(html(row('Engineer','One','','one')+row('Senior Engineer','Two','','two')));
 assert.deepEqual(roles(result).map(f=>f.value),['Engineer','Senior Engineer']);
});
test('Unicode and inline whitespace preserve exact codepoint attribution',()=>{
 const title='Créative <span>😀</span>\t Engineer';
 const result=run(html(row(title),'<p>Créative 😀 Engineer</p>'));
 assert.deepEqual(roles(result).map(f=>f.value),['Créative 😀 Engineer']);
});
test('a title changed by line-break normalization cannot borrow a unique topcard quote',()=>{
 const result=run(html(row('Engineer<br>Lead'),'<p>Engineer Lead</p>'));
 assert.equal(roles(result).length,0);
 assert.ok(result.omitted.some(o=>o.code==='AMBIGUOUS_OR_MISSING_FIELD_QUOTE'));
});
test('changed source text or representation hash cannot authorize row positions',()=>{
 const markup=html(row('Engineer'),'<p>Engineer</p>');const source=run(markup).source;
 for(const changed of [{...source,text:source.text+'changed'},{...source,textHash:'bad'}])
  assert.throws(()=>api.extractProfileFields(markup,changed,person,'fixture'),/PROFILE_REPRESENTATION_MISMATCH/);
});
test('hidden rows and grouped rows remain excluded despite repeated title',()=>{
 for(const rows of [`<div hidden>${row('Engineer')}</div>`,row('Engineer','Studio','<ul><li>Grouped</li></ul>')])
  assert.equal(roles(run(html(rows,'<p>Engineer</p>'))).length,0);
});
test('new and old fingerprints diverge only through explicit profile opt-in',()=>{
 const input={contentHash:'hash',sourceUrl:'https://www.linkedin.com/in/example/',kind:'profile_page',adapterId:'linkedin'};
 assert.equal(api.parseFingerprint(input),api.parseFingerprint({...input,textNormalizerVersion:api.TEXT_NORMALIZER_VERSION}));
 assert.notEqual(api.parseFingerprint(input),api.parseFingerprint({...input,textNormalizerVersion:version}));
 assert.equal(api.fieldExtractorVersion(version),'linkedin-field-evidence-v2');
 assert.equal(api.fieldExtractorVersion(api.TEXT_NORMALIZER_VERSION),'linkedin-field-evidence-v1');
});
test('actual extraction processor uses pinned profile version for repeated titles',async()=>{
 const markup=html(row('Engineer'),'<p>Engineer</p>');
 const snapshot={id,contentGzip:gzipSync(markup),contentHash:createHash('sha256').update(markup).digest('hex'),sourceUrl:'https://www.linkedin.com/in/example/',adapterId:'linkedin',kind:'profile_page',normalizerVersion:version,subject:{personId:person,identityObservationId:proof}};
 const inputFingerprint=api.parseFingerprint({...snapshot,textNormalizerVersion:version,identityObservationId:proof});
 const outcome=await api.extractionProcessor(async()=>snapshot)({kind:'parse',snapshotId:id,inputFingerprint},async()=>true);
 assert.equal(outcome.result.state,'extracted');assert.deepEqual(outcome.result.fields.map(f=>f.value),['Engineer']);
});
test('confirmation preserves the pinned snapshot version when scheduling parse',async()=>{
 const snapshot={contentHash:'hash',sourceUrl:'https://www.linkedin.com/in/example/',adapterId:'linkedin',kind:'profile_page',textNormalizerVersion:version};
 let queued;
 const tx={confirmation:async()=>null,snapshot:async()=>snapshot,canonicalPerson:async()=>true,currentProof:async()=>null,noticedPeople:async()=>[],insertProof:async()=>{},linkPerson:async()=>{},queueParse:async f=>{queued=f;}};
 const result=await api.confirmProfileIdentity({requestId:id,snapshotId:id,personId:person},{transaction:async(_,work)=>work(tx)});
 assert.equal(queued,api.parseFingerprint({...snapshot,identityObservationId:result.proof.id}));
});
